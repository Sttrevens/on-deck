import { EPS } from './transport.js';
export function createRhythm(config,priorLane=Math.floor((config.laneCount-1)/2)) {
  return {config,lane:Math.max(0,Math.min(config.laneCount-1,priorLane)),hits:0,misses:0,score:0,combo:0,resolved:new Set()};
}
export function advanceRhythm(state,span,laneEdges=[],suppressed=()=>false) {
  const {config:c}=state, events=[];
  const edges=laneEdges.filter(e=>e.atSec>=span.fromSectionSec-EPS&&e.atSec<=span.toSectionSec+EPS).sort((a,b)=>a.atSec-b.atSec);
  function judge(from,to,inclusive=true) {
    const found=[];
    for(const note of c.notes) {
      const key=`${span.iteration}:${note.id}`;if(state.resolved.has(key)) continue;
      // A repeated traversal never owns notes in the one-time head.
      if(span.iteration>0&&note.hitSec<(span.loopStartSec??0)-EPS) continue;
      // Positioning may happen early; contact and feedback belong to the audible beat.
      const late=note.hitSec+c.lateSec,at=Math.max(from,note.hitSec);
      if(suppressed(note) && to>=note.hitSec-EPS){state.resolved.add(key);continue;}
      if(note.lane===state.lane&&at<=late+EPS&&(inclusive?at<=to+EPS:at<to-EPS)) found.push({type:'noteHit',atSec:at,noteId:note.id,key});
      else if(to>late+EPS) found.push({type:'noteMiss',atSec:late,noteId:note.id,key});
    }
    found.sort((a,b)=>a.atSec-b.atSec);
    for(const e of found) {
      state.resolved.add(e.key);
      if(e.type==='noteHit') {state.hits++;state.score+=100;state.combo++;}
      else {state.misses++;state.combo=0;}
      events.push(e);
    }
  }
  let from=span.fromSectionSec;
  for(let i=0;i<edges.length;) {
    const at=edges[i].atSec; judge(from,at,false);
    let sum=0;while(i<edges.length&&Math.abs(edges[i].atSec-at)<EPS) sum+=edges[i++].direction;
    state.lane=Math.max(0,Math.min(c.laneCount-1,state.lane+sum));from=at;
  }
  judge(from,span.toSectionSec,span.includeEnd!==false);return events;
}

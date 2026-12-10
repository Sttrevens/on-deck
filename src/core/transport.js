export const EPS=1e-9;
const previewLead=(s,from=0)=>{
  const note=s?.rhythm.notes.find(n=>n.hitSec>=from);
  return note?Math.max(0,s.rhythm.spawnLeadSec-(note.hitSec-from)):0;
};
export function createTransport(content,clock) {
  let status, previousStatus, index, local, run, iteration, clockAt, startClock, boundary, committed, effects, voice, serial, initialEntry;
  function reset() {status='idle';index=0;local=0;run=0;iteration=0;clockAt=clock.nowSec();startClock=clockAt;boundary=Infinity;committed=false;effects=[];voice=null;serial=0;initialEntry=false;}
  reset();
  const section=()=>content.sections[index];
  const lead=()=>Math.max(content.commitLeadSec,previewLead(section(),section().loop.startSec),previewLead(content.sections[index+1]));
  function sourceStart(s,when,at=0) {
    const id=`voice-${++serial}`;
    if(s.audio) effects.push({type:'audioStart',voiceId:id,atClockSec:when,sourceId:s.audio.sourceId,offsetSec:s.audio.offsetSec+at,loopStartSec:s.audio.offsetSec+s.loop.startSec,loopEndSec:s.audio.offsetSec+s.durationSec});
    return id;
  }
  function start() {
    if(status!=='idle') return;
    startClock=clock.nowSec()+Math.max(content.commitLeadSec,previewLead(section()));
    clockAt=startClock; boundary=startClock+section().durationSec;status='preroll';initialEntry=true;voice=sourceStart(section(),startClock);
  }
  function position() {
    const preview=committed?{kind:index+1<content.sections.length?'next':'end',sectionIndex:index+1,atClockSec:boundary}:
      clockAt>=boundary-lead()-EPS?{kind:'loop',sectionIndex:index,atClockSec:boundary}:null;
    return {status,sectionIndex:index,sectionId:section().id,sectionSec:local,runSec:run,iteration,clockSec:clockAt,startClockSec:startClock,nextBoundaryClockSec:boundary,decisionLeadSec:lead(),committed,preview};
  }
  function requestExit(ready) {
    if(!ready||!['playing','preroll'].includes(status)) return false;
    if(committed) return true;
    if(clockAt>boundary-lead()+EPS) return false;
    committed=true;
    if(section().audio) effects.push({type:'audioStop',voiceId:voice,atClockSec:boundary});
    if(content.sections[index+1]) sourceStart(content.sections[index+1],boundary);
    return true;
  }
  function advance(now=clock.nowSec()) {
    const items=[];
    if(status==='idle'||status==='paused'||status==='ended'||now<startClock-EPS) return items;
    if(status==='preroll') status='playing';
    if(initialEntry) {items.push({type:'sceneEntered',sectionIndex:index,runSec:run,clockSec:clockAt});initialEntry=false;}
    while(now>clockAt+EPS) {
      const until=Math.min(now,boundary), delta=until-clockAt;
      if(delta>EPS) {
        items.push({type:'span',sectionIndex:index,sectionId:section().id,iteration,fromSectionSec:local,toSectionSec:local+delta,fromRunSec:run,toRunSec:run+delta,fromClockSec:clockAt,toClockSec:until});
        local+=delta;run+=delta;clockAt=until;
      }
      if(clockAt>=boundary-EPS) {
        if(committed) {
          if(index===content.sections.length-1) {status='ended';items.push({type:'ended',runSec:run,clockSec:clockAt});break;}
          index++; local=0;iteration=0;committed=false;voice=`voice-${serial}`;
          boundary=clockAt+section().durationSec;
          items.push({type:'sceneEntered',sectionIndex:index,runSec:run,clockSec:clockAt});
        } else {
          local=section().loop.startSec;iteration++;boundary=clockAt+section().durationSec-local;
          items.push({type:'loop',sectionIndex:index,iteration,sectionSec:local,runSec:run,clockSec:clockAt});
        }
      }
    }
    return items;
  }
  function pause() {if(['playing','preroll'].includes(status)) {previousStatus=status;status='paused';effects=[];}}
  function resume() {
    if(status!=='paused') return;
    const next=clock.nowSec()+Math.max(content.commitLeadSec,previewLead(section(),local));
    boundary+=next-clockAt; startClock=next;clockAt=next;status='preroll';
    voice=sourceStart(section(),next,local);
    if(committed) {
      if(section().audio) effects.push({type:'audioStop',voiceId:voice,atClockSec:boundary});
      if(content.sections[index+1]) sourceStart(content.sections[index+1],boundary);
    }
  }
  return {start,advance,requestExit,position,pause,resume,reset,drainEffects(){const out=effects;effects=[];return out;}};
}

import { EPS } from './transport.js';
export function selectPattern(seed,key,candidates) {
  let hash=(2166136261^seed)>>>0;
  for(const c of String(key)){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619)>>>0;}
  return structuredClone(candidates[hash%candidates.length]);
}
export function openPrompt(spec,{seed,key}) {
  const pattern=selectPattern(seed,key,spec.candidates);
  const targetPads=pattern.kind==='repeat'?Array(pattern.count).fill(pattern.pad):[...pattern.pads];
  return {id:spec.id,pattern,targetPads,progress:0,openSec:spec.atSec,closeSec:spec.atSec+spec.windowSec,status:'active',lastWrong:false};
}
export function advancePrompt(p,now) {
  if(p?.status==='active'&&now>p.closeSec+EPS){p.status='expired';p.progress=0;}return p;
}
export function applyPad(p,edge) {
  if(!p||edge.phase!=='press'||edge.repeat)return p;
  advancePrompt(p,edge.atSec);
  if(p.status!=='active'||edge.atSec<p.openSec-EPS)return p;
  if(edge.pad===p.targetPads[p.progress]) {p.progress++;p.lastWrong=false;if(p.progress===p.targetPads.length)p.status='complete';}
  else {p.progress=0;p.lastWrong=true;}
  return p;
}

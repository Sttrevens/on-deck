import { readFileSync } from 'node:fs';
export function manualClock(initial = 0) {
  return { time: initial, nowSec() { return this.time; }, set(time) { this.time = time; } };
}
export const fixture = (name = 'placeholder') => JSON.parse(readFileSync(new URL(`../public/content/${name}.performance.json`, import.meta.url)));
export const clone = value => structuredClone(value);
export const near = (a, b, epsilon = 1e-7) => Math.abs(a - b) < epsilon;
export function mixVersion(raw) {
  const content = clone(raw); let offset = 0;
  content.sources = { mix: { url: '/audio/test-mix.wav' } };
  for (const s of content.sections) {
    if (s.audio) s.audio = { sourceId: 'mix', offsetSec: offset };
    offset += s.durationSec;
  }
  return content;
}
export function sectionFixture(kind) {
  const c=fixture(); c.sections=[c.sections.find(s=>s.scene.kind===kind)]; return c;
}
export function queueTap(session,code,clockSec) {
  session.enqueueInput({code,phase:'press',clockSec});session.enqueueInput({code,phase:'release',clockSec:clockSec+.001});
}
export function queueCatchTrace(session,section,startClockSec,fromSec=0,runOffset=0,priorLane=Math.floor((section.rhythm.laneCount-1)/2)) {
  let lane=priorLane;
  for(const n of section.rhythm.notes.filter(n=>n.hitSec>=fromSec)) {
    let t=startClockSec+runOffset+n.hitSec-fromSec-.25;
    while(lane!==n.lane) {const d=Math.sign(n.lane-lane);queueTap(session,d<0?'ArrowLeft':'ArrowRight',t);t+=.003;lane+=d;}
  }
  return lane;
}
export function runUntil(session,clock,target,rate=120) {
  while(clock.time<target-1e-9) {clock.set(Math.min(target,clock.time+1/rate));session.update();}
}

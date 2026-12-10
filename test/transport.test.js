import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePerformance } from '../src/core/content.js';
import { createTransport } from '../src/core/transport.js';
import { fixture, manualClock, near, mixVersion } from './helpers.js';
function drive(raw){const clock=manualClock(),t=createTransport(normalizePerformance(raw),clock),entries=[];t.start();const start=t.position().startClockSec;
  for(let i=0;i<20000&&t.position().status!=='ended';i++){clock.set(start+i/120);for(const item of t.advance())if(item.type==='sceneEntered')entries.push([item.sectionIndex,item.runSec]);t.requestExit(true);}
  return {t,entries,start,commands:t.drainEffects()};
}
test('replacement drives actual boundaries at 64,12.5,13.5 seconds',()=>{
  for(const [name,duration] of [['placeholder',64],['synthetic',12.5]]){const {t}=drive(fixture(name));assert.equal(t.position().status,'ended');assert.ok(near(t.position().runSec,duration));}
  const v=fixture('synthetic');v.id='renamed';v.sections.forEach((s,i)=>s.id=`new-${i}`);v.sections[1].durationSec=v.sections[1].loop.endSec=8.5;assert.ok(near(drive(v).t.position().runSec,13.5));
});
test('clip and one mix use identical traversal; scheduled source offsets differ only by data',()=>{
  const a=drive(fixture()),b=drive(mixVersion(fixture()));assert.deepEqual(a.entries,b.entries);
  assert.deepEqual(b.commands.filter(e=>e.type==='audioStart').map(e=>e.offsetSec),[0,4,8,20,32,44]);assert.deepEqual(a.commands.filter(e=>e.type==='audioStart').map(e=>e.offsetSec),[0,4,0,0,0,0]);
  assert.ok(near(b.commands.filter(e=>e.type==='audioStart')[2].atClockSec-b.start,8));
});
test('unmet gate loops only last phrase, then late success waits for next safe boundary',()=>{
  const c=fixture('synthetic');c.sections=[c.sections[1]];const clock=manualClock(),t=createTransport(normalizePerformance(c),clock);t.start();const start=t.position().startClockSec;
  clock.set(start+6.4);t.advance();assert.equal(t.requestExit(true),false);clock.set(start+7.5);const items=t.advance();assert.ok(items.some(e=>e.type==='loop'));assert.equal(t.position().sectionSec,5);assert.equal(t.position().iteration,1);assert.equal(t.requestExit(true),true);
  clock.set(start+10);t.advance();assert.equal(t.position().status,'ended');assert.ok(near(t.position().runSec,10));
});
test('preview choice freezes at cutoff, not input; successor notes have full lead',()=>{
  const clock=manualClock(),t=createTransport(normalizePerformance(fixture('synthetic')),clock);t.start();const start=t.position().startClockSec;clock.set(start+3.5);t.advance();assert.equal(t.position().preview,null);assert.equal(t.requestExit(true),true);assert.equal(t.position().preview.kind,'next');
  assert.ok(t.drainEffects().some(e=>e.type==='audioStart'&&near(e.atClockSec,start+5)&&e.offsetSec===5));clock.set(start+5);const items=t.advance();assert.equal(t.position().sectionIndex,1);assert.equal(t.position().sectionSec,0);assert.equal(items.at(-1).type,'sceneEntered');
});
test('pause reanchors playhead and reset removes old scheduled effects',()=>{
  const clock=manualClock(),t=createTransport(normalizePerformance(fixture('synthetic')),clock);t.start();clock.set(t.position().startClockSec+2);t.advance();t.pause();clock.set(100);t.advance();assert.equal(t.position().runSec,2);t.resume();assert.equal(t.position().runSec,2);t.reset();assert.equal(t.position().runSec,0);assert.deepEqual(t.drainEffects(),[]);
});

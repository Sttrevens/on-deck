import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, isGateReady } from '../src/core/session.js';
import { normalizePerformance } from '../src/core/content.js';
import { manualClock, sectionFixture, queueTap, queueCatchTrace, runUntil, fixture, mixVersion } from './helpers.js';
import { selectPattern } from '../src/core/prompts.js';
import { PAD_CODES } from '../src/core/input.js';
function setupClass(){const raw=sectionFixture('classroom'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock,seed:29});s.start();return {s,clock,section:raw.sections[0],start:s.snapshot().position.startClockSec};}
function sequence(s,start,offset=0){for(const [t,key] of [[4.7,'KeyW'],[4.9,'KeyQ'],[8.2,'KeyE'],[8.4,'KeyA']])queueTap(s,key,start+offset+t);}
test('classroom exit requires actual cycle and hits; neither alone can advance',()=>{
  for(const mode of ['hits','cycle','both']) {
    const {s,clock,section,start}=setupClass();if(mode!=='cycle')queueCatchTrace(s,section,start);if(mode!=='hits')sequence(s,start);
    runUntil(s,clock,start+12.1);
    assert.equal(s.snapshot().position.status==='ended',mode==='both');
    if(mode==='both')assert.ok(s.snapshot().score>=600);
  }
});
test('failed class gate repeats last phrase then successful retry exits at 20s',()=>{
  const {s,clock,section,start}=setupClass();queueCatchTrace(s,section,start);queueTap(s,'KeyQ',start+4.7);
  runUntil(s,clock,start+12.1);assert.equal(s.snapshot().position.iteration,1);assert.equal(s.snapshot().sceneState.headphonesOn,true);
  sequence(s,start,8);runUntil(s,clock,start+20.1);
  assert.equal(s.snapshot().position.status,'ended');assert.ok(Math.abs(s.snapshot().position.runSec-20)<1e-6);
});
test('restoration is a gate fact and audio feedback changes do not alter chart time',()=>{
  const {s,clock,section,start}=setupClass();queueTap(s,'KeyW',start+1);runUntil(s,clock,start+1.1);
  const snap=s.snapshot();assert.equal(snap.feedback.noteOpacity,.25);assert.ok(Math.abs(snap.position.runSec-1.1)<.01);
  assert.equal(isGateReady(section,{hits:6,completedCycles:1,restored:false}),false);
  assert.equal(isGateReady(section,{hits:6,completedCycles:1,restored:true}),true);
});
test('composer cannot exit on time alone; physical jump/crouch retry clears real gate',()=>{
  const raw=sectionFixture('composer'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  runUntil(s,clock,start+12.1);assert.equal(s.snapshot().position.iteration,1);
  queueTap(s,'KeyE',start+13.15);
  s.enqueueInput({code:'KeyA',phase:'press',clockSec:start+16.75});s.enqueueInput({code:'KeyA',phase:'release',clockSec:start+17.25});
  runUntil(s,clock,start+20.1);assert.equal(s.snapshot().position.status,'ended');assert.deepEqual(s.snapshot().sceneState.clearedIds,['low','high']);
});
test('crowd E repeat and G,I,F sequence gate path; missed opening retries next phrase',()=>{
  const raw=sectionFixture('crowd');raw.sections[0].prompts[0].candidates=[{kind:'repeat',pad:'E',count:3}];raw.sections[0].prompts[1].candidates=[{kind:'sequence',pads:['G','I','F']}];
  const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  runUntil(s,clock,start+12.1);assert.equal(s.snapshot().sceneState.progress,.35);assert.equal(s.snapshot().position.iteration,1);
  for(const t of [12.6,12.8,13])queueTap(s,'KeyS',start+t);
  for(const [i,key] of ['KeyZ','KeyC','KeyD'].entries())queueTap(s,key,start+16.6+i*.15);
  runUntil(s,clock,start+20.1);assert.equal(s.snapshot().position.status,'ended');assert.equal(s.snapshot().sceneState.progress,1);assert.deepEqual(s.snapshot().completedPromptIds,['squeeze','climb']);
});
function fullTrace(s,raw,start){
  let offset=0,lane=Math.floor((raw.sections[0].rhythm.laneCount-1)/2);
  for(const sec of raw.sections){
    lane=queueCatchTrace(s,sec,start,0,offset,lane);
    if(sec.scene.kind==='backstage')queueTap(s,'KeyE',start+offset+1);
    if(sec.scene.kind==='classroom')sequence(s,start+offset);
    if(sec.scene.kind==='composer'){
      queueTap(s,'KeyE',start+offset+5.15);s.enqueueInput({code:'KeyA',phase:'press',clockSec:start+offset+8.75});s.enqueueInput({code:'KeyA',phase:'release',clockSec:start+offset+9.25});
    }
    for(const q of sec.prompts){const p=selectPattern(raw.seed,`${sec.id}/${q.id}/0`,q.candidates),pads=p.kind==='repeat'?Array(p.count).fill(p.pad):p.pads;
      pads.forEach((pad,i)=>queueTap(s,PAD_CODES[pad],start+offset+q.atSec+.1+i*.15));}
    offset+=sec.durationSec;
  }
}
function play(raw,rate=120){const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;fullTrace(s,raw,start);runUntil(s,clock,start+raw.sections.reduce((v,x)=>v+x.durationSec,0)+.1,rate);return {s,clock,start,log:s.drainEffects()};}
test('all scenes reach duet, applause, turn and empty space in order; clip vs mix equivalent',()=>{
  const raw=fixture(),a=play(raw),b=play(mixVersion(raw));
  for(const {s,log} of [a,b]){
    assert.equal(s.snapshot().position.status,'ended');assert.ok(Math.abs(s.snapshot().position.runSec-64)<1e-6);
    assert.deepEqual(log.filter(e=>e.type==='sceneEntered').map(e=>e.sceneKind),['backstage','stage','classroom','composer','crowd','finale','ending']);
    assert.equal(log.filter(e=>e.type==='applause').length,1);assert.equal(log.filter(e=>e.type==='ended').length,1);assert.equal(s.snapshot().companionVisible,false);assert.deepEqual(s.snapshot().cameraCue,{pose:'fade',durationSec:1,atSec:7});
    assert.equal(log.filter(e=>e.type==='promptResult').length,4);assert.ok(log.some(e=>e.type==='noteHit'&&e.sectionId==='finale'));
  }
  assert.equal(a.s.snapshot().score,b.s.snapshot().score);
});
test('synthetic, renamed and duration replacement run actual session gates',()=>{
  for(const variant of ['original','renamed','long']){
    const raw=fixture('synthetic');if(variant==='renamed'){raw.id='new-performance';raw.title='New title';raw.sections.forEach((s,i)=>s.id=`replacement-${i}`);}
    if(variant==='long')raw.sections[1].durationSec=raw.sections[1].loop.endSec=8.5;
    const {s}=play(raw,60);assert.equal(s.snapshot().position.status,'ended');assert.ok(Math.abs(s.snapshot().position.runSec-(variant==='long'?13.5:12.5))<1e-6);
  }
});
test('late successful left input remains live after preview cutoff and waits next phrase',()=>{
  const raw=fixture('synthetic');raw.sections=[raw.sections[1]];const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  for(const [i,key] of ['KeyZ','KeyC','KeyD'].entries())queueTap(s,key,start+6.4+i*.1);
  runUntil(s,clock,start+6.8);assert.deepEqual(s.snapshot().completedPromptIds,['syn-seq']);assert.equal(s.snapshot().position.committed,false);
  runUntil(s,clock,start+7.6);assert.equal(s.snapshot().position.iteration,1);assert.equal(s.snapshot().position.status,'playing');
  runUntil(s,clock,start+10.1);assert.equal(s.snapshot().position.status,'ended');
});
test('finale gate holds before applause; rhythm input remains live through section boundary',()=>{
  const raw=fixture();raw.sections=raw.sections.slice(5);const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  queueCatchTrace(s,raw.sections[0],start);runUntil(s,clock,start+12.1);assert.equal(s.snapshot().section.scene.kind,'finale');assert.equal(s.snapshot().applause,false);assert.equal(s.drainEffects().some(e=>e.type==='applause'),false);
  const c=fixture('synthetic'),cl=manualClock(),v=createSession(normalizePerformance(c),{clock:cl});v.start();const t=v.snapshot().position.startClockSec;
  queueTap(v,'ArrowRight',t+4.99);queueTap(v,'ArrowLeft',t+5);runUntil(v,cl,t+5.1);assert.equal(v.snapshot().position.sectionIndex,1);assert.equal(v.snapshot().lane,0);
});
test('restart replays same physical trace, score and choices without stale effects',()=>{
  const raw=fixture(),{s,clock,start:firstStart,log:firstLog}=play(raw);const before=s.snapshot();s.restart();const start=s.snapshot().position.startClockSec;
  assert.equal(s.snapshot().score,0);assert.equal(s.snapshot().misses,0);assert.equal(s.snapshot().held.length,0);assert.deepEqual(s.snapshot().completedPromptIds,[]);
  fullTrace(s,raw,start);runUntil(s,clock,start+64.1,144);const after=s.snapshot(),log=s.drainEffects();
  assert.equal(after.position.status,'ended');assert.equal(after.score,before.score);assert.equal(after.misses,before.misses);assert.equal(after.companionVisible,false);assert.ok(after.generation>before.generation);assert.ok(log.every(e=>e.generation===after.generation));
  function normalize(value,anchor,key=''){
    if(typeof value==='number')return Math.round((/clockSec|ClockSec/.test(key)?value-anchor:value)*1e6)/1e6;
    if(Array.isArray(value))return value.filter(e=>e?.type!=='audioReset').map(e=>normalize(e,anchor));
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k])=>k!=='generation').map(([k,v])=>[k,normalize(v,anchor,k)]));
    return value;
  }
  assert.deepEqual(normalize(after,start),normalize(before,firstStart));
  assert.deepEqual(normalize(log,start),normalize(firstLog,firstStart));
});
test('pause freezes playhead and releases crouch; resume keeps earned progress',()=>{
  const raw=sectionFixture('composer'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  s.enqueueInput({code:'KeyA',phase:'press',clockSec:start+.5});runUntil(s,clock,start+1);assert.equal(s.snapshot().sceneState.crouched,true);
  s.pause();const p=s.snapshot();clock.set(100);s.update();assert.equal(s.snapshot().position.runSec,p.position.runSec);assert.deepEqual(s.snapshot().held,[]);assert.equal(s.snapshot().sceneState.crouched,false);
  s.resume();const resumed=s.snapshot();runUntil(s,clock,resumed.position.startClockSec+.5);assert.ok(Math.abs(s.snapshot().position.runSec-1.5)<.01);assert.ok(s.drainEffects().every(e=>e.generation===s.snapshot().generation));
});
test('initial and successor note preview use audio time and full authored lead',()=>{
  const raw=fixture('synthetic'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  assert.ok(Math.abs(s.snapshot().visibleNotes[0].untilHit-1.5)<1e-6);assert.equal(s.snapshot().score,0);
  runUntil(s,clock,start+4);const n=s.snapshot().visibleNotes.find(n=>n.sectionId==='s-beta');assert.ok(n);assert.ok(Math.abs(n.untilHit-1.5)<1e-6);
});
test('pausing during applause resumes the remaining cue in the new generation only',()=>{
  const raw=sectionFixture('ending'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
  runUntil(s,clock,start+1);s.drainEffects();s.pause();clock.set(20);s.resume();
  const commands=s.drainEffects(),cue=commands.find(e=>e.type==='applause');
  assert.ok(cue);assert.ok(Math.abs(cue.offsetSec-1)<.01);assert.equal(cue.durationSec,4);assert.equal(cue.generation,s.snapshot().generation);
  assert.equal(commands.filter(e=>e.type==='applause').length,1);assert.equal(cue.atClockSec,s.snapshot().position.startClockSec);
});

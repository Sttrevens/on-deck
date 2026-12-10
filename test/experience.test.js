import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../src/core/session.js';
import {normalizePerformance,validatePerformance,validateAudioBounds} from '../src/core/content.js';
import {createComposer,stepComposer,jumpLeadWindow} from '../src/core/composer.js';
import {fixture,manualClock,queueTap,queueCatchTrace,runUntil,sectionFixture} from './helpers.js';
import {selectPattern} from '../src/core/prompts.js';
import {PAD_CODES} from '../src/core/input.js';

test('full performance has valid musical boundaries and a complete four minute arc',()=>{
 const raw=fixture('experience'),c=normalizePerformance(raw);
 assert.deepEqual(validatePerformance(raw),[]);assert.equal(c.nominalDurationSec,236);assert.deepEqual(validateAudioBounds(c,{journey:224}),[]);
 for(const sec of c.sections.filter(s=>s.scene.kind==='composer'))for(const o of sec.obstacles)assert.ok(sec.rhythm.notes.every(n=>Math.abs(n.hitSec-o.crossSec)>1.6),'new motor actions leave time for the left hand');
});
test('inexperienced player reaches the ending without fabricated challenge success or endless retries',()=>{
 const raw=fixture('experience'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;
 queueTap(s,'KeyE',start+1);runUntil(s,clock,start+236.1,30);const end=s.snapshot(),events=s.drainEffects();
 assert.equal(end.position.status,'ended');assert.equal(end.position.runSec,236);assert.equal(end.companionVisible,false);assert.equal(events.filter(e=>e.type==='sceneEntered').length,7);
 assert.equal(events.filter(e=>e.type==='promptResult').length,0);assert.ok(end.assistedSections.length>=3);assert.equal(events.filter(e=>e.type==='loop').length,0);
});
test('full score and authored actions are achievable, including classroom calls after an early success',()=>{
 const raw=fixture('experience'),clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();const start=s.snapshot().position.startClockSec;let offset=0,lane=1;
 for(const sec of raw.sections){
  lane=queueCatchTrace(s,sec,start,0,offset,lane);
  if(sec.gate.requireAdvance)queueTap(s,'KeyE',start+offset+1);
  for(const e of sec.events){if(e.kind==='teacherCall'){queueTap(s,'KeyW',start+offset+e.atSec+.3);queueTap(s,'KeyQ',start+offset+e.atSec+.6);}if(e.kind==='teacherLeave'){queueTap(s,'KeyE',start+offset+e.atSec+.3);queueTap(s,'KeyA',start+offset+e.atSec+.6);}}
  for(const o of sec.obstacles){if(o.minY===0)queueTap(s,'KeyE',start+offset+o.crossSec-.48);else{s.enqueueInput({code:'KeyA',phase:'press',clockSec:start+offset+o.crossSec-.5});s.enqueueInput({code:'KeyA',phase:'release',clockSec:start+offset+o.crossSec+.5});}}
  for(const q of sec.prompts){const p=selectPattern(raw.seed,`${sec.id}/${q.id}/0`,q.candidates),pads=p.kind==='repeat'?Array(p.count).fill(p.pad):p.pads;pads.forEach((pad,i)=>queueTap(s,PAD_CODES[pad],start+offset+q.atSec+.3+i*.3));}
  offset+=sec.durationSec;
 }
 runUntil(s,clock,start+236.1,60);const end=s.snapshot(),events=s.drainEffects();assert.equal(end.position.status,'ended');assert.equal(end.misses,0);assert.deepEqual(end.assistedSections,[]);assert.equal(events.filter(e=>e.type==='promptResult').length,6);assert.equal(events.filter(e=>e.type==='collision').length,0);
});
test('assistance is policy driven for classroom and independent two-lane prompt content',()=>{
 for(const raw of [sectionFixture('classroom'),fixture('synthetic')]){
  raw.sections=[raw.sections.at(-1)];raw.sections[0].id='unrelated-content';raw.sections[0].recovery={maxRepeats:0,assistLeadSec:2};
  const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();runUntil(s,clock,s.snapshot().position.startClockSec+raw.sections[0].durationSec+.1);
  assert.equal(s.snapshot().position.status,'ended');assert.equal(s.snapshot().gateReady,false);assert.deepEqual(s.snapshot().assistedSections,['unrelated-content']);
 }
});
test('missing a crowd call releases its physical blocker without awarding completion',()=>{
 const raw=fixture('experience');raw.sections=raw.sections.filter(s=>s.scene.kind==='crowd');const clock=manualClock(),s=createSession(normalizePerformance(raw),{clock});s.start();runUntil(s,clock,s.snapshot().position.startClockSec+45);
 assert.equal(s.snapshot().sceneState.progress,1);assert.deepEqual(s.snapshot().completedPromptIds,[]);assert.deepEqual(s.snapshot().bypassedPromptIds,['squeeze','climb']);
});
test('authored low-wave timing tolerates at least 450 ms of launch variation',()=>{
 const sec=fixture('experience').sections.find(s=>s.scene.kind==='composer'),o=sec.obstacles[0];let successes=0;
 for(let lead=.2;lead<=.85;lead+=.01){const state=createComposer(sec.scene.payload);stepComposer(state,o.crossSec+1,{fromSectionSec:0,toSectionSec:o.crossSec+1},[{action:'jump',phase:'press',atSec:o.crossSec-lead}],[o]);if(state.clearedIds.includes(o.id))successes++;}
 assert.ok(successes>=45,`only ${successes*10} ms of successful launches`);
});

test('the jump-now cue is inside actual collision-free windows for different body and jump settings',()=>{
 const sec=fixture('experience').sections.find(s=>s.scene.kind==='composer'),o=sec.obstacles[0];
 for(const config of [sec.scene.payload,{...sec.scene.payload,jumpSpeed:7.2,gravity:13,bodyWidth:.7}]){
  const w=jumpLeadWindow(config,o);assert.ok(w);
  for(const lead of [w.min+.04,(w.min+w.max)/2,w.max-.04]){const state=createComposer(config);stepComposer(state,o.crossSec+1,{fromSectionSec:0,toSectionSec:o.crossSec+1},[{action:'jump',phase:'press',atSec:o.crossSec-lead}],[o]);assert.deepEqual(state.clearedIds,[o.id]);}
 }
});

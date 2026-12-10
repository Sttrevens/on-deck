import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePerformance, normalizePerformance, validateAudioBounds } from '../src/core/content.js';
import { fixture, clone, mixVersion } from './helpers.js';
test('frozen content: seven sections 64s and two sections 5/7.5s at 96/144 BPM', () => {
  const a=normalizePerformance(fixture()),b=normalizePerformance(fixture('synthetic'));
  assert.equal(a.nominalDurationSec,64);assert.equal(a.sections.length,7);assert.equal(b.nominalDurationSec,12.5);
  assert.deepEqual(b.sections.map(s=>[s.durationSec,s.bpm,s.rhythm.laneCount]),[[5,96,2],[7.5,144,2]]);
  assert.deepEqual(b.sections[0].rhythm.notes.map(n=>n.hitSec),[.5,1.125,2.75,4.25]);
  assert.deepEqual(b.sections[1].rhythm.notes.map(n=>n.hitSec),[.5,.875,2.083333,3.75,5.25,6.6]);assert.ok(Object.isFrozen(a.sections[0]));
});
test('renamed fixture and 8.5s duration variant validate without name knowledge', () => {
  const b=fixture('synthetic');b.id='different';b.title='Another night';b.sections.forEach((s,i)=>s.id=`other-${i}`);
  b.sections[1].durationSec=b.sections[1].loop.endSec=8.5;
  assert.equal(normalizePerformance(b).nominalDurationSec,13.5);assert.deepEqual(validateAudioBounds(b,{synthetic:13.5}),[]);
});
test('audio bounds and single mix offsets are validated', () => {
  assert.deepEqual(validateAudioBounds(fixture(),{slot1:12,slot2:12,slot3:12,slot4:12}),[]);
  const m=mixVersion(fixture());assert.deepEqual(m.sections.filter(s=>s.audio).map(s=>s.audio.offsetSec),[0,4,8,20,32,44]);
  assert.deepEqual(validatePerformance(m),[]);assert.deepEqual(validateAudioBounds(m,{mix:64}),[]);assert.ok(validateAudioBounds(m,{mix:50}).length);
});
test('invalid lanes, timestamps, sources and unreachable retry targets reject with field paths', () => {
  for(const mutate of [c=>c.sections[0].rhythm.notes[0].lane=2,c=>c.sections[0].rhythm.notes[0].hitSec=NaN,c=>c.sections[0].audio.sourceId='absent',c=>c.sections[1].prompts[0].atSec=2,c=>c.sections[1].prompts[0].candidates=[],c=>c.sections[1].gate.requiredPromptIds=['absent']]){
    const c=clone(fixture('synthetic'));mutate(c);assert.ok(validatePerformance(c).some(e=>e.startsWith('sections[')));
  }
});

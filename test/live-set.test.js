import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePerformance, validateAudioBounds } from '../src/core/content.js';
import { createSession } from '../src/core/session.js';
import { attachGameControls } from '../src/browser/keyboard.js';
import { PAD_CODES } from '../src/core/input.js';
import { selectPattern } from '../src/core/prompts.js';
import { fixture, manualClock, queueTap, queueCatchTrace, runUntil } from './helpers.js';

test('recorded set runs in order, with the full track, two-hand calls and an achievable ending',()=>{
  const raw=fixture('zimo'), content=normalizePerformance(raw),clock=manualClock(),session=createSession(content,{clock});
  assert.deepEqual(validateAudioBounds(content,{set:400.29}),[]);
  session.start();const start=session.snapshot().position.startClockSec;
  let previousLane=1, sourceEnd=0;
  for(const section of content.sections){
    const origin=start+section.nominalStartSec;
    previousLane=queueCatchTrace(session,section,start,0,section.nominalStartSec,previousLane);
    if(section.scene.payload.navigation)queueTap(session,'KeyE',origin+.2);
    else if(section.audio){assert.ok(Math.abs(section.audio.offsetSec-sourceEnd)<.001);sourceEnd+=section.durationSec;}
    for(const e of section.events){
      const t=origin+e.atSec;
      if(e.kind==='teacherCall'){queueTap(session,'KeyW',t+.2);queueTap(session,'KeyQ',t+.4);}
      if(e.kind==='teacherLeave'){queueTap(session,'KeyE',t+.2);queueTap(session,'KeyA',t+.4);}
    }
    for(const o of section.obstacles){
      if(o.minY===0)queueTap(session,'KeyE',origin+o.crossSec-.48);
      else for(const [phase,delta] of [['press',-.5],['release',.5]])session.enqueueInput({code:'KeyA',phase,clockSec:origin+o.crossSec+delta});
    }
    for(const q of section.prompts){
      const p=selectPattern(raw.seed,`${section.id}/${q.id}/0`,q.candidates);
      const pads=p.kind==='repeat'?Array(p.count).fill(p.pad):p.pads;
      pads.forEach((pad,i)=>queueTap(session,PAD_CODES[pad],origin+q.atSec+.15+i*.3));
      if(section.scene.kind==='finale')assert.ok(section.rhythm.notes.some(n=>n.hitSec>q.atSec&&n.hitSec<q.atSec+q.windowSec));
    }
  }
  runUntil(session,clock,start+content.nominalDurationSec+.02,20);
  const end=session.snapshot();
  assert.ok(Math.abs(sourceEnd-400.285)<.001);
  assert.equal(end.position.status,'ended');assert.deepEqual(end.assistedSections,[]);assert.equal(end.misses,0);
  assert.equal(end.score,content.sections.reduce((sum,s)=>sum+s.rhythm.notes.length*100,0));
  assert.equal(end.companionVisible,false);
});

test('caught notes disappear, award no score and resume on the next available phrase',()=>{
  const raw=fixture('zimo');raw.sections=raw.sections.filter(s=>s.scene.kind==='classroom');
  const sec=raw.sections[0], clock=manualClock(), session=createSession(normalizePerformance(raw),{clock});
  session.start();const start=session.snapshot().position.startClockSec;queueCatchTrace(session,sec,start);
  const call=sec.events[0].atSec;queueTap(session,'KeyQ',start+call+.1);
  runUntil(session,clock,start+call+.2);const caught=session.snapshot();
  assert.ok(caught.sceneState.mutedUntil>call+3);
  const absent=sec.rhythm.notes.filter(n=>n.hitSec>=caught.sceneState.mutedFrom&&n.hitSec<caught.sceneState.mutedUntil);
  assert.ok(absent.length>0);assert.ok(caught.visibleNotes.every(n=>!absent.some(a=>a.id===n.id)));
  runUntil(session,clock,start+call+6);const hits=session.drainEffects().filter(e=>e.type==='noteHit');
  assert.ok(hits.every(e=>!absent.some(a=>a.id===e.noteId)));
  assert.ok(hits.some(e=>e.atSec>=caught.sceneState.mutedUntil));
});

test('USB sends the same nine physical pad edges and continuous relative platter movement',()=>{
  const raw=fixture('zimo');raw.sections=[raw.sections[1]];
  const clock=manualClock(),session=createSession(normalizePerformance(raw),{clock});session.start();
  const start=session.snapshot().position.startClockSec;runUntil(session,clock,start+.05);
  const target=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();canvas.ownerDocument=doc;
  const controls=attachGameControls({target,canvas,session,clock,onBlur:()=>{}});controls.setUsb(true);
  const key=(code,type)=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));
  try{
    for(let i=1;i<=9;i++){key('Digit'+i,'keydown');key('Digit'+i,'keyup');runUntil(session,clock,clock.time+.025);assert.equal(session.snapshot().lastPadInput.pad,'ABCDEFGHI'[i-1]);}
    const turn=dx=>{doc.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:dx}));runUntil(session,clock,clock.time+.025);};
    turn(12);assert.equal(session.snapshot().lane,1);assert.ok(session.snapshot().platterAngle>0);
    turn(13);assert.equal(session.snapshot().lane,2);turn(-50);assert.equal(session.snapshot().lane,0);
    assert.deepEqual(session.snapshot().held,[]);
  }finally{controls.dispose();}
});

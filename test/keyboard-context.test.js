import test from 'node:test';
import assert from 'node:assert/strict';
import { attachGameControls } from '../src/browser/keyboard.js';
import { createSession } from '../src/core/session.js';
import { normalizePerformance } from '../src/core/content.js';
import { fixture,manualClock } from './helpers.js';
function setup(near=false){
  const raw=fixture();raw.sections=[raw.sections[0],raw.sections[2]];
  if(near)raw.sections[0].scene.payload.navigation.spawn={x:0,z:-3.5,yaw:0};
  const clock=manualClock(),session=createSession(normalizePerformance(raw),{clock});session.start();clock.set(session.snapshot().position.startClockSec+.02);session.update();
  const target=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();canvas.ownerDocument=doc;
  const controls=attachGameControls({target,canvas,session,clock,onBlur:()=>session.pause()});
  const key=(code,phase='keydown',repeat=false)=>{const e=new Event(phase,{cancelable:true});Object.assign(e,{code,repeat});target.dispatchEvent(e);};
  const tick=dt=>{clock.set(clock.time+dt);session.update();controls.update();};return {session,clock,key,tick,controls,canvas,doc};
}
test('real keyboard edge boundary rejects far E, walks to deck, then admits E',()=>{
  const {session,key,tick,controls}=setup();
  try{
    for(let i=0;i<165;i++)tick(.05);assert.equal(session.snapshot().position.sectionIndex,0);assert.ok(session.snapshot().position.iteration>=2);
    key('KeyE');tick(.03);assert.equal(session.snapshot().gateReady,false);
    key('KeyW');for(let i=0;i<70;i++)tick(.05);key('KeyW','keyup');assert.equal(controls.presentation().near,true);
    key('KeyE','keydown',true);tick(.02);assert.equal(session.snapshot().gateReady,false);
    key('KeyE','keyup');key('KeyE');key('KeyE','keyup');tick(.03);assert.equal(session.snapshot().gateReady,true);
  }finally{controls.dispose();}
});
test('held walking input survives a slow render frame and still respects the deck collider',()=>{
  const {key,tick,controls}=setup();
  try{key('KeyW');tick(3.5);key('KeyW','keyup');assert.equal(controls.presentation().near,true);key('KeyW');tick(4);key('KeyW','keyup');assert.ok(controls.presentation().z<-1.2);}
  finally{controls.dispose();}
});
test('pointer lock loss releases movement, keeps session intact and drag look still works',()=>{
  const {session,key,tick,controls,canvas,doc}=setup();
  try{
    key('KeyW');tick(.1);doc.pointerLockElement=canvas;doc.dispatchEvent(new Event('pointerlockchange'));assert.equal(controls.presentation().moving,true);
    doc.pointerLockElement=null;doc.dispatchEvent(new Event('pointerlockchange'));tick(.02);
    assert.equal(controls.presentation().moving,false);assert.equal(session.snapshot().position.status,'playing');assert.equal(session.snapshot().gateReady,false);
    const event=(type,fields)=>{const e=new Event(type);Object.assign(e,fields);return e;},before=controls.presentation().yaw;
    canvas.dispatchEvent(event('pointerdown',{button:0,clientX:100,clientY:100}));doc.dispatchEvent(event('pointermove',{clientX:140,clientY:110}));doc.dispatchEvent(new Event('pointerup'));
    assert.ok(controls.presentation().yaw>before);assert.ok(controls.presentation().pitch<0);
  }finally{controls.dispose();}
});
test('held walking keys cannot become classroom pads until released and pressed again',()=>{
  const {session,clock,key,tick,controls}=setup(true);
  try{
    key('KeyW');key('KeyE');key('KeyE','keyup');tick(.03);
    const end=session.snapshot().position.nextBoundaryClockSec;
    while(clock.time<end+.03)tick(Math.min(.05,end+.03-clock.time));
    assert.equal(session.snapshot().section.scene.kind,'classroom');
    key('KeyW');tick(.02);assert.equal(session.snapshot().sceneState.headphonesOn,true);
    key('KeyW','keyup');key('KeyW');tick(.02);assert.equal(session.snapshot().sceneState.headphonesOn,false);
    session.pause();controls.update();assert.equal(controls.presentation().moving,false);
  }finally{controls.dispose();}
});

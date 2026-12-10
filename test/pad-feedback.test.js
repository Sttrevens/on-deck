import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {attachGameControls} from '../src/browser/keyboard.js';
import {createSession} from '../src/core/session.js';
import {normalizePerformance} from '../src/core/content.js';
import {handTargets} from '../src/view/performer.js';
import {fixture,manualClock} from './helpers.js';

function setup(kind='stage'){
 const raw=fixture('experience');raw.sections=[raw.sections.find(s=>s.scene.kind===kind)];
 raw.sections[0].rhythm.notes=[];raw.sections[0].gate={};
 const clock=manualClock(),session=createSession(normalizePerformance(raw),{clock});session.start();clock.set(session.snapshot().position.startClockSec+.02);session.update();
 const target=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();canvas.ownerDocument=doc;
 const controls=attachGameControls({target,canvas,session,clock,onBlur:()=>session.pause()});
 const key=(code,phase='keydown',extra={})=>{const event=new Event(phase,{cancelable:true});Object.assign(event,{code,repeat:false,...extra});target.dispatchEvent(event);};
 const tick=dt=>{clock.set(clock.time+dt);session.update();controls.update();};
 const tap=code=>{key(code);key(code,'keyup');tick(.16);};
 return {session,controls,key,tick,tap};
}

test('all nine unbound keyboard inputs move the left hand in matching screen rows and columns',()=>{
 const {session,controls,tap}=setup();
 try{
  assert.deepEqual(session.snapshot().section.bindings,{});
  const before=session.snapshot(),right=handTargets(before).right,points=[],pads=new Set();
  const deck=new THREE.Object3D();deck.rotation.y=Math.PI;deck.position.y=.95;deck.updateMatrixWorld();
  const camera=new THREE.PerspectiveCamera(62,16/9,.1,100);camera.position.set(0,2.63,-1.22);camera.lookAt(0,.38,8.78);camera.updateMatrixWorld();
  for(const code of ['KeyQ','KeyW','KeyE','KeyA','KeyS','KeyD','KeyZ','KeyX','KeyC']){
   tap(code);const snapshot=session.snapshot(),pose=handTargets(snapshot);
   assert.ok(pose.activePad);assert.ok(pose.padPress>.9);pads.add(pose.activePad);
   assert.deepEqual(pose.right,right,'left input must not move the right hand');
   assert.equal(snapshot.lastAction,null,'unbound input is feedback, not a fabricated game action');
   points.push(deck.localToWorld(new THREE.Vector3(...pose.left)).project(camera));
  }
  assert.equal(pads.size,9);assert.equal(new Set(points.map(p=>`${p.x},${p.y}`)).size,9);
  for(let row=0;row<3;row++)assert.ok(points[row*3].x<points[row*3+1].x&&points[row*3+1].x<points[row*3+2].x);
  for(let col=0;col<3;col++)assert.ok(points[col].y>points[col+3].y&&points[col+3].y>points[col+6].y);
  const after=session.snapshot();assert.equal(after.score,before.score);assert.deepEqual(after.sceneState,before.sceneState);assert.deepEqual(after.completedPromptIds,[]);
 }finally{controls.dispose();}
});

test('an unbound key after a bound classroom action targets its own pad without repeating that action',()=>{
 const {session,controls,tap,tick}=setup('classroom');
 try{
  tap('KeyW');const bound=session.snapshot();assert.equal(bound.sceneState.headphonesOn,false);
  const boundPose=handTargets(bound);tap('KeyC');const unbound=session.snapshot(),freePose=handTargets(unbound);
  assert.notEqual(freePose.activePad,boundPose.activePad);assert.notDeepEqual(freePose.left,boundPose.left);
  assert.deepEqual(unbound.lastAction,bound.lastAction);assert.deepEqual(unbound.sceneState,bound.sceneState);
  tick(.7);assert.equal(handTargets(session.snapshot()).activePad,null);assert.ok(Math.abs(handTargets(session.snapshot()).padPress)<1e-9);
 }finally{controls.dispose();}
});

test('free pad feedback accepts fresh presses while filtering repeat, modifiers, pause and restart',()=>{
 const {session,controls,key,tick}=setup();
 try{
  key('KeyQ');tick(.04);const first=session.snapshot().lastPadInput;
  key('KeyQ','keydown',{repeat:true});key('KeyQ');tick(.06);assert.deepEqual(session.snapshot().lastPadInput,first);
  key('KeyQ','keyup');key('KeyQ');tick(.04);assert.ok(session.snapshot().lastPadInput.runSec>first.runSec);
  key('KeyQ','keyup');const fresh=session.snapshot().lastPadInput;key('KeyC','keydown',{ctrlKey:true});tick(.04);assert.deepEqual(session.snapshot().lastPadInput,fresh);
  session.pause();controls.pause();controls.update();key('KeyC');tick(.5);assert.deepEqual(session.snapshot().lastPadInput,fresh);
  session.restart();controls.reset();tick(.1);assert.equal(session.snapshot().lastPadInput,null);
 }finally{controls.dispose();}
});

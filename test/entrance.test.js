import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {attachGameControls} from '../src/browser/keyboard.js';
import {createSession} from '../src/core/session.js';
import {normalizePerformance} from '../src/core/content.js';
import {createEntrance,standFromSeat,takeDecks,advanceEntrance,entrancePose} from '../src/core/entrance.js';
import {createFirstPerson} from '../src/core/first-person.js';
import {handTargets,handReach,DECK_LAYOUT} from '../src/view/performer.js';
import {fixture,manualClock,queueTap,runUntil} from './helpers.js';

function setup(){
 const raw=fixture('experience'),clock=manualClock(),session=createSession(normalizePerformance(raw),{clock});
 session.start();clock.set(session.snapshot().position.startClockSec+.02);session.update();
 const target=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget(),cues=[];canvas.ownerDocument=doc;
 const controls=attachGameControls({target,canvas,session,clock,onBlur:()=>session.pause(),onCue:cue=>cues.push(cue)});
 const key=(code,phase='keydown',repeat=false)=>{const event=new Event(phase,{cancelable:true});Object.assign(event,{code,repeat});target.dispatchEvent(event);};
 const tap=code=>{key(code);key(code,'keyup');};
 const tick=dt=>{const end=clock.time+dt;while(clock.time<end-1e-9){clock.set(Math.min(end,clock.time+1/60));session.update();controls.update();}};
 return {raw,clock,session,controls,key,tap,tick,cues};
}

test('authored entrance requires standing, walking and two hand contacts before advancing',()=>{
 const {session,controls,key,tap,tick,cues}=setup();
 try{
  const origin=controls.presentation();assert.equal(origin.entrance.phase,'seated');
  key('KeyW');tick(2);assert.equal(controls.presentation().z,origin.z);key('KeyW','keyup');
  tap('KeyE');tick(.5);assert.equal(controls.presentation().entrance.phase,'rising');
  key('KeyW');tick(.3);key('KeyW','keyup');assert.equal(controls.presentation().z,origin.z);
  tick(1.2);assert.equal(controls.presentation().entrance.phase,'walking');
  tap('KeyE');tick(.1);assert.equal(controls.presentation().interacting,false,'far interaction is rejected');
  key('KeyW');tick(4.2);key('KeyW','keyup');assert.equal(controls.presentation().near,true);
  assert.equal(controls.presentation().entrance.soundOpen,1);
  tap('KeyE');tick(1.6);assert.equal(session.snapshot().gateReady,false);
  assert.equal(cues.filter(c=>c==='deckContact').length,1);assert.equal(controls.presentation().entrance.leftContact,1);
  assert.ok(controls.presentation().entrance.rightContact<1);
  tick(.65);assert.equal(cues.filter(c=>c==='deckContact').length,2);assert.equal(session.snapshot().gateReady,false);
  tick(.5);assert.equal(session.snapshot().gateReady,true);
  assert.equal(cues.filter(c=>c==='standUp').length,1);assert.equal(cues.filter(c=>c==='curtain').length,1);assert.equal(cues.filter(c=>c==='crowdWelcome').length,1);
  tick(3);assert.equal(session.snapshot().section.scene.kind,'stage');
 }finally{controls.dispose();}
});

test('pause freezes the rise and restart restores a seated body without held walking keys',()=>{
 const {session,controls,key,tap,tick}=setup();
 try{
  tap('KeyE');tick(.6);session.pause();controls.pause();controls.update();const pose=controls.presentation().entrance;
  tick(10);assert.deepEqual(controls.presentation().entrance,pose);
  session.resume();tick(.3);assert.equal(controls.presentation().entrance.phase,'rising');
  tick(1.2);assert.equal(controls.presentation().entrance.phase,'walking');key('KeyW');tick(.3);
  session.restart();controls.reset();tick(.3);const restarted=controls.presentation();
  assert.equal(restarted.entrance.phase,'seated');assert.equal(restarted.z,restarted.config.spawn.z);assert.equal(restarted.moving,false);
 }finally{controls.dispose();}
});

test('curtain and room sound follow physical approach in differently positioned rooms',()=>{
 for(const offset of [0,23]){
  const nav=structuredClone(fixture('experience').sections[0].scene.payload.navigation);nav.spawn.z+=offset;nav.entrance.curtain.z+=offset;
  const player=createFirstPerson(nav),state=createEntrance(nav.entrance);
  advanceEntrance(state,nav.entrance,player,10);assert.equal(entrancePose(state,nav.entrance,player).soundOpen,0);
  standFromSeat(state);advanceEntrance(state,nav.entrance,player,2);
  player.z=nav.entrance.curtain.z-1.2;advanceEntrance(state,nav.entrance,player,1);
  const partial=entrancePose(state,nav.entrance,player);assert.ok(partial.curtainOpen>0&&partial.curtainOpen<1);assert.ok(partial.soundOpen>0&&partial.soundOpen<1);
  player.z=nav.entrance.curtain.z+2;advanceEntrance(state,nav.entrance,player,2);
  assert.equal(entrancePose(state,nav.entrance,player).soundOpen,1);
  takeDecks(state);advanceEntrance(state,nav.entrance,player,3);assert.equal(state.phase,'ready');
 }
});

test('right input moves the screen-right hand across deck orientations and lane counts',()=>{
 for(const laneCount of [2,3]){
  const raw=fixture('experience');raw.sections=[raw.sections.find(s=>s.scene.kind==='classroom')];raw.sections[0].rhythm.laneCount=laneCount;raw.sections[0].rhythm.notes.forEach(note=>note.lane%=laneCount);
  const clock=manualClock(),session=createSession(normalizePerformance(raw),{clock});session.start();const start=session.snapshot().position.startClockSec;
  runUntil(session,clock,start+.1);const idle=handTargets(session.snapshot());
  queueTap(session,'ArrowRight',start+.2);runUntil(session,clock,start+.35);const right=handTargets(session.snapshot());
  assert.deepEqual(right.left,idle.left);assert.notDeepEqual(right.right,idle.right);
  for(const yaw of [Math.PI,Math.PI/2]){
   const deck=new THREE.Object3D();deck.rotation.y=yaw;deck.updateMatrixWorld();
   const camera=new THREE.PerspectiveCamera(62,16/9,.1,100);camera.position.copy(deck.localToWorld(new THREE.Vector3(0,1.68,1.22)));camera.lookAt(deck.localToWorld(new THREE.Vector3(0,1,-2)));camera.updateMatrixWorld();
   const projection=point=>deck.localToWorld(new THREE.Vector3(...point)).project(camera).x;
   assert.ok(projection(right.right)>0);assert.ok(projection(right.left)<0);
   assert.ok(projection(right.right)>projection(idle.right),'right input produces screen-right motion');
  }
  runUntil(session,clock,start+1);const beforePad=handTargets(session.snapshot());queueTap(session,'KeyW',start+1.1);runUntil(session,clock,start+1.25);
  const pad=handTargets(session.snapshot());assert.notDeepEqual(pad.left,beforePad.left);assert.deepEqual(pad.right,beforePad.right);
 }
});

test('landing reaches exact targets and clears the front edge rather than passing through the desk',()=>{
 const from=new THREE.Vector3(.34,.84,1.09);
 for(const name of ['left','right']){
  const to=new THREE.Vector3(...handTargets({position:{runSec:0}})[name]);
  assert.deepEqual(handReach(from,to,0).toArray(),from.toArray());
  assert.ok(handReach(from,to,1).distanceTo(to)<1e-9);
  const crossing=(from.z-.6)/(from.z-to.z),atEdge=handReach(from,to,crossing);
  assert.ok(atEdge.y>DECK_LAYOUT.height+.04,`${name} hand clips the desk edge`);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirstPerson, stepFirstPerson, lookFirstPerson, canInteract, routeOpeningInput } from '../src/core/first-person.js';

const config=()=>({spawn:{x:0,z:-8,yaw:0},bounds:{minX:-5,maxX:5,minZ:-10,maxZ:2},radius:.3,speed:3,eyeHeight:1.7,groundY:1,lookSensitivity:.002,pitchLimit:1.2,bobAmplitude:.025,colliders:[{minX:-1,maxX:1,minZ:-2,maxZ:0}],interaction:{x:0,z:-3.2,radius:1.1,code:'KeyE'}});
test('forward/strafe follows yaw and diagonal speed stays normalized',()=>{
  const a=createFirstPerson(config()),b=createFirstPerson(config());stepFirstPerson(a,{forward:1,right:0},.5);stepFirstPerson(b,{forward:1,right:1},.5);
  assert.ok(Math.abs(a.z+6.5)<1e-8);assert.ok(Math.abs(Math.hypot(b.x,b.z+8)-1.5)<1e-8);
  lookFirstPerson(a,Math.PI/2/.002,0);stepFirstPerson(a,{forward:1,right:0},.25);assert.ok(Math.abs(a.x+.75)<1e-8);
});
test('body bounds and solid boxes block tunnelling while allowing sliding',()=>{
  const s=createFirstPerson(config());stepFirstPerson(s,{forward:1,right:0},5);assert.ok(s.z<=-2.3+1e-8);assert.ok(s.z>-2.33);
  stepFirstPerson(s,{forward:1,right:1},1);assert.ok(s.x< -1.3);assert.ok(s.z<1.7);
  stepFirstPerson(s,{forward:0,right:1},10);assert.ok(s.x>=-4.7-1e-8);
});
test('proximity reads authored position/radius for the deck and a shifted zone',()=>{
  for(const zone of [{x:0,z:-3.2,radius:1.1},{x:3,z:-7,radius:.5}]){
    const s=createFirstPerson(config());assert.equal(canInteract(s,zone),false);s.x=zone.x+zone.radius;s.z=zone.z;assert.equal(canInteract(s,zone),true);s.x+=.001;assert.equal(canInteract(s,zone),false);
  }
});
test('only a fresh E press in range can cross the opening input boundary',()=>{
  const c=config(),s=createFirstPerson(c),raw={code:'KeyE',phase:'press',clockSec:12,repeat:false};
  assert.equal(routeOpeningInput(raw,s,c),null);s.z=-3.2;assert.deepEqual(routeOpeningInput(raw,s,c),raw);
  for(const code of ['KeyW','KeyA','KeyS','KeyD','KeyQ','ArrowRight'])assert.equal(routeOpeningInput({...raw,code},s,c),null);
  assert.equal(routeOpeningInput({...raw,repeat:true},s,c),null);assert.equal(routeOpeningInput({...raw,phase:'release'},s,c),null);
});
test('look clamps pitch, walking bob is bounded and a fresh state resets pose',()=>{
  const c=config(),s=createFirstPerson(c);lookFirstPerson(s,50,10000);assert.equal(s.pitch,-c.pitchLimit);
  stepFirstPerson(s,{forward:1,right:0},.4);assert.ok(Math.abs(s.bob)<=c.bobAmplitude);stepFirstPerson(s,{forward:0,right:0},1);assert.ok(Math.abs(s.bob)<.001);
  assert.deepEqual(createFirstPerson(c),createFirstPerson(c));
});

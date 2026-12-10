import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposer, stepComposer, resetComposerLoop } from '../src/core/composer.js';
import { sectionFixture } from './helpers.js';
const sec=sectionFixture('composer').sections[0];
const good=[{action:'jump',phase:'press',atSec:5.15},{action:'crouch',phase:'press',atSec:8.75},{action:'crouch',phase:'release',atSec:9.25}];
function run(actions=[],rate=120,state=createComposer(sec.scene.payload),from=0,to=12){
  let t=from,first=true;while(t<to-1e-9){const end=Math.min(to,t+1/rate);stepComposer(state,end-t,{fromSectionSec:t,toSectionSec:end},first?actions:[],sec.obstacles);first=false;t=end;}return state;
}
test('jump clears lower and held crouch clears upper obstacle',()=>{
  const s=run(good);assert.deepEqual(s.clearedIds,['low','high']);assert.equal(s.collisionCount,0);assert.equal(s.crouched,false);
});
test('wrong posture collides once per encounter; no extra jump in air',()=>{
  const bad=run();assert.equal(bad.collisionCount,2);assert.deepEqual(bad.clearedIds,[]);
  const s=run([...good,{action:'jump',phase:'press',atSec:5.2}].sort((a,b)=>a.atSec-b.atSec));assert.deepEqual(s.clearedIds,['low','high']);assert.equal(s.jumpCount,1);
});
test('fixed step partitions at 30/60/144Hz have identical results',()=>{
  const states=[30,60,144].map(rate=>run(good,rate));
  for(const s of states.slice(1)){assert.deepEqual(s.clearedIds,states[0].clearedIds);assert.deepEqual(s.encounters,states[0].encounters);assert.equal(s.y,states[0].y);}
});
test('failed encounters reappear after tail reset and can be cleared',()=>{
  const s=run();resetComposerLoop(s,4);run(good,60,s,4,12);assert.deepEqual(s.clearedIds,['low','high']);assert.equal(s.collisionCount,2);
});

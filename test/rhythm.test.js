import test from 'node:test';
import assert from 'node:assert/strict';
import { createRhythm, advanceRhythm } from '../src/core/rhythm.js';
import { fixture } from './helpers.js';
const span=(from,to,iteration=0)=>({fromSectionSec:from,toSectionSec:to,iteration});
const cfg=(lane=1)=>({laneCount:2,spawnLeadSec:1.5,earlySec:.12,lateSec:.16,notes:[{id:'n',hitSec:1,lane}]});
test('two and three lanes use authored timestamps and same catcher logic',()=>{
  for(const name of ['placeholder','synthetic']){
    const c=fixture(name).sections.find(s=>s.rhythm.notes.length).rhythm,r=createRhythm(c);let from=0;
    for(const n of c.notes){const edges=[];let lane=r.lane;while(lane!==n.lane){const d=Math.sign(n.lane-lane);edges.push({atSec:n.hitSec-.2,direction:d});lane+=d;}advanceRhythm(r,span(from,n.hitSec),edges);from=n.hitSec;}
    assert.equal(r.hits,c.notes.length);assert.equal(r.score,c.notes.length*100);
  }
});
test('catch inclusive early/late edges; outside window and wrong lane miss',()=>{
  for(const at of [.88,1.16]){const r=createRhythm(cfg(),0);advanceRhythm(r,span(0,1.3),[{atSec:at,direction:1}]);assert.equal(r.hits,1);assert.equal(r.misses,0);}
  const early=createRhythm(cfg(),0);advanceRhythm(early,span(0,1.3),[{atSec:.5,direction:1},{atSec:.879,direction:-1}]);assert.equal(early.hits,0);assert.equal(early.misses,1);
  for(const edges of [[],[{atSec:1.161,direction:1}]]){const r=createRhythm(cfg(),0);advanceRhythm(r,span(0,2),edges);assert.equal(r.hits,0);assert.equal(r.misses,1);}
});
test('parked catcher hits without key and large frame gap cannot skip the window',()=>{
  const r=createRhythm(cfg(0),0),events=advanceRhythm(r,span(0,2));assert.equal(events[0].type,'noteHit');assert.equal(events[0].atSec,1);assert.equal(r.hits,1);advanceRhythm(r,span(2,3));assert.equal(r.hits,1);
});
test('loop note scores once per occurrence and misses reset combo',()=>{
  const r=createRhythm(cfg(0),0);advanceRhythm(r,span(0,2,0));advanceRhythm(r,span(0,2,1));advanceRhythm(r,span(0,2,1));assert.equal(r.hits,2);
  advanceRhythm(r,span(0,2,2),[{atSec:0,direction:1}]);assert.equal(r.combo,0);assert.equal(r.misses,1);
});
test('lane clamp and simultaneous opposite arrows cancel',()=>{
  const r=createRhythm(cfg(),0);advanceRhythm(r,span(0,.2),[{atSec:.1,direction:-1},{atSec:.1,direction:1}]);assert.equal(r.lane,0);
  advanceRhythm(r,span(.2,.4),[{atSec:.3,direction:-1}]);assert.equal(r.lane,0);advanceRhythm(r,span(.4,.6),[{atSec:.5,direction:1},{atSec:.5,direction:1}]);assert.equal(r.lane,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryReveal,memorySettings } from '../src/core/memory-reveal.js';
test('memory gradually emerges from zero using the authored reveal duration',()=>{
  for(const durationSec of [1.8,2.4]){
    const c={durationSec,maxOpacity:.88};assert.equal(memoryReveal(0,c).opacity,0);const half=memoryReveal(durationSec/2,c);assert.ok(half.opacity>0&&half.opacity<.88);assert.equal(memoryReveal(durationSec,c).opacity,.88);
    let previous=0;for(let t=0;t<=durationSec;t+=.05){const v=memoryReveal(t,c);assert.ok(v.opacity>=previous);previous=v.opacity;}
  }
});
test('fully revealed memories stay spatially anchored and support an opaque scene',()=>{
  const c={durationSec:2,maxOpacity:1};const a=memoryReveal(3,c),b=memoryReveal(8,c);assert.deepEqual(a,b);assert.equal(b.offsetY,0);assert.equal(b.tilt,0);assert.equal(b.opacity,1);assert.equal(b.scale,1);
  assert.equal(memoryReveal(10,null).opacity,0);assert.equal(memoryReveal(-1,c).opacity,0);
});
test('replacement scene payloads inherit reveal defaults and can override timing',()=>{
  assert.equal(memorySettings({scene:{kind:'classroom',payload:{}}}).durationSec,2);
  assert.equal(memorySettings({scene:{kind:'finale',payload:{}}}),null);
  const authored={durationSec:2.4,maxOpacity:.8};assert.deepEqual(memorySettings({scene:{kind:'composer',payload:{memoryReveal:authored}}}),authored);
});

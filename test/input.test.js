import test from 'node:test';
import assert from 'node:assert/strict';
import { mapCode, resolveBinding, createInput } from '../src/core/input.js';
test('physical grid maps all nine pads',()=>{
  assert.deepEqual(['KeyQ','KeyW','KeyE','KeyA','KeyS','KeyD','KeyZ','KeyX','KeyC'].map(c=>mapCode(c).pad),[...'ABCDEFGHI']);
  assert.equal(mapCode('Space'),null); assert.equal(mapCode('ArrowLeft').direction,-1);
});
test('same pad resolves classroom and crowd actions from supplied bindings',()=>{
  const i={...mapCode('KeyW'),phase:'press',clockSec:2};
  assert.equal(resolveBinding(i,{B:{action:'headphonesOff',trigger:'press'}}).action,'headphonesOff');
  assert.deepEqual(resolveBinding(i,{B:{action:'promptPad',trigger:'press'}}),{action:'promptPad',pad:'B',phase:'press',clockSec:2});
  assert.equal(resolveBinding(i,{}),null);
});
test('fresh edge filtering rejects OS repeat, duplicate down and shortcuts; release works',()=>{
  const i=createInput();assert.ok(i.accept({code:'KeyS',phase:'press',clockSec:1}));
  assert.equal(i.accept({code:'KeyS',phase:'press',clockSec:1.1,repeat:true}),null);
  assert.equal(i.accept({code:'KeyS',phase:'press',clockSec:1.2}),null);
  assert.ok(i.accept({code:'KeyS',phase:'release',clockSec:1.3}));assert.ok(i.accept({code:'KeyS',phase:'press',clockSec:1.4}));
  assert.equal(i.accept({code:'KeyQ',phase:'press',clockSec:2,ctrlKey:true}),null);i.clear();assert.equal(i.held.size,0);
});
test('hold binding releases, press binding does not repeat on release',()=>{
  const edge={...mapCode('KeyA'),phase:'release',clockSec:2};
  assert.equal(resolveBinding(edge,{D:{action:'headphonesOn',trigger:'press'}}),null);
  assert.equal(resolveBinding(edge,{D:{action:'crouch',trigger:'hold'}}).phase,'release');
});

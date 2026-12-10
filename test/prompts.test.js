import test from 'node:test';
import assert from 'node:assert/strict';
import { selectPattern, openPrompt, applyPad, advancePrompt } from '../src/core/prompts.js';
import { createInput, resolveBinding } from '../src/core/input.js';
const bindings=Object.fromEntries([...'ABCDEFGHI'].map(p=>[p,{action:'promptPad',trigger:'press'}]));
const spec=pattern=>({id:'p',atSec:1,windowSec:2,repeat:'phrase',candidates:[pattern]});
function press(p,input,code,t,repeat=false){const e=input.accept({code,phase:'press',clockSec:t,repeat});if(e){const a=resolveBinding(e,bindings);if(a)applyPad(p,{...a,atSec:t});}}
const release=(i,code,t)=>i.accept({code,phase:'release',clockSec:t});
test('repeat E requires three fresh physical S presses through shared mapping',()=>{
  const p=openPrompt(spec({kind:'repeat',pad:'E',count:3}),{seed:29,key:'crowd/0'}),input=createInput();
  press(p,input,'KeyS',1.1);press(p,input,'KeyS',1.2,true);press(p,input,'KeyS',1.3);assert.equal(p.progress,1);
  release(input,'KeyS',1.4);press(p,input,'KeyS',1.5);release(input,'KeyS',1.6);press(p,input,'KeyS',1.7);assert.equal(p.status,'complete');
});
test('sequence G,I,F uses Z,C,D; wrong order resets and timeout can retry',()=>{
  const q=spec({kind:'sequence',pads:['G','I','F']}),p=openPrompt(q,{seed:29,key:'crowd/0'}),input=createInput();
  press(p,input,'KeyZ',1.1);release(input,'KeyZ',1.11);press(p,input,'KeyD',1.2);assert.equal(p.progress,0);
  advancePrompt(p,3.01);assert.equal(p.status,'expired');assert.equal(p.progress,0);
  const retry=openPrompt(q,{seed:29,key:'crowd/1'});input.clear();
  for(const [j,key] of ['KeyZ','KeyC','KeyD'].entries()){press(retry,input,key,1.2+j*.2);release(input,key,1.21+j*.2);}assert.equal(retry.status,'complete');
});
test('pattern selection is deterministic and unrelated prompts do not consume a shared RNG',()=>{
  const candidates=[...'ABCDEFGHI'].map(p=>({kind:'repeat',pad:p,count:3}));
  const a=selectPattern(29,'crowd/squeeze/2',candidates);selectPattern(29,'other/9',candidates);
  assert.deepEqual(selectPattern(29,'crowd/squeeze/2',candidates),a);
  assert.ok(new Set(Array.from({length:24},(_,i)=>selectPattern(29,`crowd/${i}`,candidates).pad)).size>3);
});

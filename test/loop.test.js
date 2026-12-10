import test from 'node:test';
import assert from 'node:assert/strict';
import { startLoop } from '../src/browser/loop.js';

test('a long foreground render frame catches up instead of auto-pausing',()=>{
  const saved={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
  let frame,updates=0,pauses=0,now=0;
  const clock={nowSec:()=>now};
  globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
  globalThis.requestAnimationFrame=callback=>{frame=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
  const session={snapshot:()=>({position:{status:'playing'}}),update(){updates++;},pause(){pauses++;},drainEffects:()=>[]};
  try{
    const loop=startLoop(session,{apply(){}},{render(){}},clock);now=5;frame();loop.dispose();
    assert.equal(updates,1);assert.equal(pauses,0);
  }finally{
    if(saved.document===undefined)delete globalThis.document;else globalThis.document=saved.document;
    if(saved.requestAnimationFrame===undefined)delete globalThis.requestAnimationFrame;else globalThis.requestAnimationFrame=saved.requestAnimationFrame;
    if(saved.cancelAnimationFrame===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=saved.cancelAnimationFrame;
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd, stepCrowd, canOpenCrowdPrompt } from '../src/core/crowd.js';
import { sectionFixture } from './helpers.js';
const sec=sectionFixture('crowd').sections[0];
test('crowd stops at first unresolved blocker; clarity follows actual progress',()=>{
  const s=createCrowd(sec.scene.payload);stepCrowd(s,20,[]);assert.equal(s.progress,.35);
  const clarity=s.clarity;stepCrowd(s,30,[]);assert.equal(s.clarity,clarity);
  assert.equal(canOpenCrowdPrompt(s,sec.prompts[0],[]),true);assert.equal(canOpenCrowdPrompt(s,sec.prompts[1],[]),false);
  stepCrowd(s,20,['squeeze']);assert.equal(s.progress,.7);assert.ok(s.clarity>clarity);
  stepCrowd(s,20,['squeeze','climb']);assert.equal(s.progress,1);assert.equal(s.clarity,1);assert.equal(s.gain,1);
});

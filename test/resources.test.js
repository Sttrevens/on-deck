import test from 'node:test';
import assert from 'node:assert/strict';
import { readJSON, readAudio } from '../src/browser/resources.js';
test('embedded content is selected by URL and cloned without file fetches',async()=>{
  const embedded={json:{'/content/renamed.json':{sections:[{durationSec:8.5}]}}};
  const a=await readJSON('/content/renamed.json',embedded);a.sections[0].durationSec=99;
  assert.equal((await readJSON('/content/renamed.json',embedded)).sections[0].durationSec,8.5);
  await assert.rejects(readJSON('/missing.json',embedded),/not embedded/);
});
test('embedded WAV data is decoded to original bytes without network access',async()=>{
  const bytes=await readAudio('data:audio/wav;base64,UklGRg==');assert.deepEqual([...new Uint8Array(bytes)],[82,73,70,70]);
});

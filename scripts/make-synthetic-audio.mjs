import { readFileSync,writeFileSync } from 'node:fs';
const content=JSON.parse(readFileSync(new URL('../public/content/synthetic.performance.json',import.meta.url))),rate=22050;
const duration=Math.max(...content.sections.map(s=>s.audio.offsetSec+s.durationSec)),count=Math.round(rate*duration),bytes=Buffer.alloc(44+count*2);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(count*2,40);
const pulses=content.sections.flatMap(s=>s.rhythm.notes.map(n=>({time:s.audio.offsetSec+n.hitSec,hz:440+n.lane*220})));
for(let i=0;i<count;i++){
  const t=i/rate;let value=0;
  for(const p of pulses){const age=t-p.time;if(age>=0&&age<.08)value+=.22*Math.exp(-age*65)*Math.sin(2*Math.PI*p.hz*age);}
  bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,value))*32767),44+i*2);
}
writeFileSync(new URL('../public/audio/synthetic.wav',import.meta.url),bytes);
console.log(`synthetic.wav: ${duration}s, ${rate}Hz, mono PCM16, ${bytes.length} bytes`);

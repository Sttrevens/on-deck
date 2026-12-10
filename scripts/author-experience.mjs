import {readFileSync,writeFileSync} from 'node:fs';
// All gameplay timing is authored on the same 120 BPM grid as the score.
const c=JSON.parse(readFileSync(new URL('../public/content/placeholder.performance.json',import.meta.url)));
c.id='dream-of-a-dj-full';c.sources={journey:{url:'/audio/journey.wav'}};
const durations=[8,24,48,48,48,48,12];let offset=0;
for(const [i,s] of c.sections.entries()){
 s.durationSec=durations[i];s.loop={startSec:i===0||i===6?0:Math.max(0,durations[i]-12),endSec:durations[i]};
 s.audio=i===6?null:{sourceId:'journey',offsetSec:offset};offset+=durations[i];
 s.rhythm={laneCount:3,spawnLeadSec:2,earlySec:.12,lateSec:.2,notes:[]};
 if(i>0&&i<6)s.recovery={maxRepeats:0,assistLeadSec:2.5};
 if(s.scene.payload.memoryReveal)s.scene.payload.memoryReveal={durationSec:1.2,maxOpacity:1};
}
const [back,opening,school,composer,crowd,finale,ending]=c.sections;
Object.assign(back.scene.payload.navigation,{
 spawn:{x:0,z:-11.4,yaw:0},bounds:{minX:-3.2,maxX:3.2,minZ:-13.2,maxZ:1.4},speed:2.3,eyeHeight:1.68,bobAmplitude:.018,
 interaction:{x:0,z:-1.22,radius:1,code:'KeyE'},transitionSec:2.7,
 colliders:[{minX:-1.16,maxX:1.16,minZ:-.59,maxZ:.6,render:false,height:1.16},{minX:-2.7,maxX:-1.55,minZ:-11,maxZ:-9,render:false,height:1.4},{minX:1.55,maxX:2.7,minZ:-11,maxZ:-9,render:false,height:1.4}],
 entrance:{seated:true,seatedEyeHeight:1.12,seatedPitch:-.6,riseSec:1.85,takeSec:2.7,curtain:{z:-6.4,approachDistance:2.4,openSec:1.5}},
});
back.scene.payload.musicGain=1;back.scene.payload.cutoffHz=20000;back.loop.startSec=6;
const chart=(s,times,pattern)=>s.rhythm.notes=times.map((t,i)=>({id:`beat-${i}`,hitSec:t,lane:pattern[i%pattern.length]}));
const range=(a,b,step=1)=>Array.from({length:Math.max(0,Math.ceil((b-a)/step))},(_,i)=>a+i*step);
chart(opening,[4,6,8,10,12,14,16,18,20,21,22],[1,1,0,0,1,2,2,1,0,1,2]);
opening.scene.payload.caption='Move with ← →. Park beneath a note; catch it when it reaches the gold line.';
opening.scene.payload.fogDensity=.018;
school.events=[];
for(const [i,start] of [12,28,40].entries())for(const [j,kind] of ['teacherCall','teacherAnswerDeadline','teacherLeave','teacherReturnDeadline'].entries())school.events.push({id:`teacher-${i}-${j}`,atSec:start+[0,2.8,3.5,5.2][j],kind,payload:{},repeat:i===2?'phrase':'once'});
school.gate={minSectionHits:8,minCompletedCycles:3,requireRestored:true};
chart(school,[...range(3,11,1),...range(20,27,1),...range(36,39,1)],[1,0,1,2,2,1,0,1]);
school.scene.payload.off.noteOpacity=.65;
school.scene.payload.caption='A song hidden under the desk. W off → Q stand. E down → A headphones on.';
Object.assign(composer.scene.payload,{gravity:14,jumpSpeed:6.8,scrollSpeed:3,workstationDurationSec:4});
composer.loop.startSec=6;
composer.obstacles=[10,16,23,29,36,42].map((crossSec,i)=>({id:`wave-${i}`,crossSec,width:.36,minY:i%2?1.05:0,maxY:i%2?2.8:.5,repeat:'phrase'}));
composer.gate={requiredObstacleIds:composer.obstacles.map(o=>o.id)};
chart(composer,range(5,46,1).filter(t=>composer.obstacles.every(o=>Math.abs(o.crossSec-t)>1.6)),[1,2,1,0,1,0,1,2]);
composer.scene.payload.caption='E jumps the low cyan waves. Hold A beneath the high coral waves. Keep your rhythm.';
crowd.loop.startSec=6;crowd.scene.payload.speed=.035;crowd.scene.payload.continueAfterMiss=true;
crowd.scene.payload.blockers=[{id:'first',atProgress:.23,promptId:'squeeze'},{id:'second',atProgress:.6,promptId:'climb'}];
crowd.prompts[0].atSec=8;crowd.prompts[0].windowSec=5;
crowd.prompts[0].candidates=[{kind:'repeat',pad:'B',count:3},{kind:'repeat',pad:'E',count:3},{kind:'repeat',pad:'H',count:3}];
crowd.prompts[1].atSec=26;crowd.prompts[1].windowSec=5;
chart(crowd,range(3,46,1).filter(t=>!(t>=7&&t<=14)&&!(t>=25&&t<=32)),[1,0,1,2,1,2,1,0]);
crowd.scene.payload.caption='Make your way to the light. The next call opens a path.';
finale.loop.startSec=3.75;finale.prompts=[];
for(const [i,atSec] of [6,16,26,36].entries())finale.prompts.push({id:`duet-${i}`,atSec,windowSec:3.5,repeat:'phrase',candidates:i%2?[{kind:'sequence',pads:['A','B','C']},{kind:'sequence',pads:['G','H','I']}]:[{kind:'repeat',pad:'E',count:3}]});
finale.gate={requiredPromptIds:finale.prompts.map(q=>q.id),minSectionHits:12};
chart(finale,range(2,47,.5).filter(t=>!finale.prompts.some(q=>t>=q.atSec-.5&&t<=q.atSec+q.windowSec)),[1,1,0,1,2,2,1,0]);
finale.scene.payload.caption='The rhythm you kept. The person you became. Play together.';
ending.events.find(e=>e.kind==='companionCue').atSec=4;
ending.events.find(e=>e.id==='turn').atSec=5;ending.events.find(e=>e.id==='turn').payload.durationSec=3;
ending.events.find(e=>e.id==='fade').atSec=10;ending.events.find(e=>e.id==='fade').payload.durationSec=2;
ending.events.find(e=>e.kind==='applauseCue').payload.durationSec=6;
for(const s of c.sections)if(s.loop.startSec>0&&!s.scene.payload.navigation)s.loop.startSec-=.5;
writeFileSync(new URL('../public/content/experience.performance.json',import.meta.url),JSON.stringify(c,null,2)+'\n');

// A deterministic, original temporary score. Replacing the score keeps gameplay data separate.
const rate=22050,seconds=224,samples=rate*seconds,out=Buffer.alloc(44+samples*2);
out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(samples*2,40);
const tau=Math.PI*2,roots=[45,41,48,43],melody=[0,7,12,10,7,3,5,7];let rng=29,peak=0;
for(let i=0;i<samples;i++){
 const t=i/rate,beat=Math.floor(t*2),b=t%.5,eighth=t%.25,bar=Math.floor(t/2),root=roots[Math.floor(t/8)%4],hz=440*2**((root-69)/12);
 const section=t<8?0:t<32?1:t<80?2:t<128?3:t<176?4:5;
 const kick=Math.sin(tau*(48*b+9*(1-Math.exp(-b*35))))*Math.exp(-b*18)*.38;
 rng=(Math.imul(rng,1664525)+1013904223)>>>0;const noise=rng/2147483648-1;
 const hat=noise*Math.exp(-eighth*110)*(.032+(beat%4===3?.015:0));
 const snare=(beat%2?noise*Math.exp(-b*28)*.12:0);
 const bass=(Math.sin(tau*hz*t)+.2*Math.sin(tau*hz*2*t))*Math.exp(-b*5)*.14;
 const chord=[0,3,7].reduce((v,n)=>v+Math.sin(tau*hz*2**((n+12)/12)*t),0)*.025*(.7+.3*Math.cos(tau*t/8));
 const note=root+24+melody[Math.floor(t*2)%8],leadHz=440*2**((note-69)/12);
 const lead=Math.sin(tau*leadHz*b)*Math.exp(-b*7)*.075;
 const arrangement=section===0?kick*.75+bass*.85+chord*.4:section===1?kick+bass+hat:section===2?kick*.65+bass+hat*.6+chord+lead*.7:section===3?kick+bass+hat+snare+lead:section===4?kick+bass+hat+chord: kick+bass+hat+snare+chord+lead;
 const phrase=t%8,breath=phrase>7.5?.65:1,fade=Math.min(1,t/2,(seconds-t)/1.8);
 const value=Math.tanh(arrangement*breath*fade*1.2);peak=Math.max(peak,Math.abs(value));out.writeInt16LE(Math.round(value*32767),44+i*2);
}
writeFileSync(new URL('../public/audio/journey.wav',import.meta.url),out);console.log(`Authored ${offset}s journey, ${seconds}s score; peak ${peak.toFixed(3)}`);

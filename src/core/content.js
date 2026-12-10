const kinds = new Set(['backstage','stage','classroom','composer','crowd','finale','ending']);
const actions = new Set(['advance','stand','crouch','headphonesOff','headphonesOn','jump','promptPad']);
const eventKinds = new Set(['teacherCall','teacherAnswerDeadline','teacherLeave','teacherReturnDeadline','cameraCue','companionCue','applauseCue','endCue']);
const pads = new Set('ABCDEFGHI');
const finite = Number.isFinite;
export function validatePerformance(c) {
  const errors=[]; const check=(ok,path,why)=>{if(!ok) errors.push(`${path}: ${why}`);};
  if(!c || !Array.isArray(c.sections) || !c.sections.length) return ['sections: nonempty array required'];
  check(c.schemaVersion===1,'schemaVersion','expected 1');
  check(typeof c.id==='string'&&c.id.length,'id','required');
  check(Number.isInteger(c.seed),'seed','integer required');
  check(finite(c.commitLeadSec)&&c.commitLeadSec>0,'commitLeadSec','positive seconds required');
  check(c.sources&&Object.keys(c.sources).length,'sources','audio source required');
  for(const [id,s] of Object.entries(c.sources??{})) check(typeof s.url==='string'&&s.url.length,`sources.${id}.url`,'URL required');
  const sectionIds=new Set();
  c.sections.forEach((s,i)=>{
    const p=`sections[${i}]`; check(typeof s.id==='string'&&!sectionIds.has(s.id),`${p}.id`,'unique ID required'); sectionIds.add(s.id);
    check(finite(s.durationSec)&&s.durationSec>0,`${p}.durationSec`,'positive seconds required');
    check(finite(s.bpm)&&s.bpm>0,`${p}.bpm`,'positive BPM required');
    check(kinds.has(s.scene?.kind),`${p}.scene.kind`,'unsupported behavior');
    const lo=s.loop?.startSec, end=s.durationSec;
    check(finite(lo)&&lo>=0&&lo<end&&s.loop?.endSec===end,`${p}.loop`,'last phrase must end at duration');
    if(s.audio) check(c.sources?.[s.audio.sourceId]&&finite(s.audio.offsetSec)&&s.audio.offsetSec>=0,`${p}.audio`,'valid source and offset required');
    const r=s.rhythm;
    check(r&&Number.isInteger(r.laneCount)&&r.laneCount>=2,`${p}.rhythm.laneCount`,'at least two lanes required');
    for(const key of ['earlySec','lateSec','spawnLeadSec']) check(finite(r?.[key])&&r[key]>=0,`${p}.rhythm.${key}`,'nonnegative seconds required');
    const arrays=['events','prompts','obstacles'];
    for(const key of arrays) check(Array.isArray(s[key]),`${p}.${key}`,'array required');
    check(Array.isArray(r?.notes),`${p}.rhythm.notes`,'array required');
    const unique=(list,path)=>{const ids=new Set(); for(const x of list??[]) {check(typeof x.id==='string'&&!ids.has(x.id),path,'unique IDs required'); ids.add(x.id);} };
    unique(r?.notes,`${p}.rhythm.notes`); arrays.forEach(k=>unique(s[k],`${p}.${k}`));
    const sorted=(list,key,path)=>check((list??[]).every((x,j)=>j===0||x[key]>=(list[j-1][key])),path,'timestamps must be sorted');
    sorted(r?.notes,'hitSec',`${p}.rhythm.notes`);
    for(const n of r?.notes??[]) {
      check(Number.isInteger(n.lane)&&n.lane>=0&&n.lane<r.laneCount,`${p}.rhythm.notes.${n.id}.lane`,'outside lanes');
      check(finite(n.hitSec)&&n.hitSec-r.earlySec>=0&&n.hitSec+r.lateSec<end,`${p}.rhythm.notes.${n.id}.hitSec`,'window outside section');
      check(!(n.hitSec-r.earlySec<lo&&n.hitSec+r.lateSec>=lo),`${p}.rhythm.notes.${n.id}`,'window crosses phrase start');
    }
    for(const [pad,b] of Object.entries(s.bindings??{})) check(pads.has(pad)&&actions.has(b.action)&&['press','hold'].includes(b.trigger),`${p}.bindings.${pad}`,'unsupported binding');
    sorted(s.events,'atSec',`${p}.events`); sorted(s.prompts,'atSec',`${p}.prompts`); sorted(s.obstacles,'crossSec',`${p}.obstacles`);
    for(const e of s.events??[]) {
      check(eventKinds.has(e.kind),`${p}.events.${e.id}.kind`,'unsupported event');
      check(['once','phrase'].includes(e.repeat)&&finite(e.atSec)&&e.atSec>=0&&e.atSec<end&&(e.repeat!=='phrase'||e.atSec>=lo),`${p}.events.${e.id}`,'event outside traversal');
    }
    for(const q of s.prompts??[]) {
      check(finite(q.atSec)&&finite(q.windowSec)&&q.windowSec>0&&q.atSec>=0&&q.atSec+q.windowSec<end&&['once','phrase'].includes(q.repeat)&&(q.repeat!=='phrase'||q.atSec>=lo),`${p}.prompts.${q.id}`,'window outside traversal');
      check(Array.isArray(q.candidates)&&q.candidates.length>0,`${p}.prompts.${q.id}.candidates`,'nonempty candidates required');
      for(const pattern of q.candidates??[]) check(pattern.kind==='repeat'?pads.has(pattern.pad)&&Number.isInteger(pattern.count)&&pattern.count>0:pattern.kind==='sequence'&&Array.isArray(pattern.pads)&&pattern.pads.length>=2&&pattern.pads.length<=4&&pattern.pads.every(x=>pads.has(x)),`${p}.prompts.${q.id}.candidates`,'invalid pattern');
    }
    for(const o of s.obstacles??[]) {
      const cfg=s.scene.payload, half=(o.width+cfg.bodyWidth)/(2*cfg.scrollSpeed);
      check([o.crossSec,o.width,o.minY,o.maxY,half].every(finite)&&o.width>0&&o.maxY>o.minY&&o.crossSec-half>=lo&&o.crossSec+half<end&&o.repeat==='phrase',`${p}.obstacles.${o.id}`,'invalid repeatable collision interval');
    }
    const g=s.gate??{};
    if(s.recovery)check(Number.isInteger(s.recovery.maxRepeats)&&s.recovery.maxRepeats>=0&&finite(s.recovery.assistLeadSec)&&s.recovery.assistLeadSec>c.commitLeadSec&&s.recovery.assistLeadSec<s.durationSec&&!g.requireAdvance,`${p}.recovery`,'bounded assistance requires an authored lead and cannot bypass deliberate entry');
    for(const [field,list] of [['requiredPromptIds',s.prompts],['requiredObstacleIds',s.obstacles]]) for(const id of g[field]??[]) check(list?.some(x=>x.id===id&&x.repeat==='phrase'),`${p}.gate.${field}`,'target needs repeat opportunity');
    if(g.minSectionHits) check(r?.notes?.some(n=>n.hitSec>=lo),`${p}.gate.minSectionHits`,'repeatable notes required');
    if(g.minCompletedCycles) {
      const order=['teacherCall','teacherAnswerDeadline','teacherLeave','teacherReturnDeadline'];
      const events=(s.events??[]).filter(e=>order.includes(e.kind)&&e.repeat==='phrase');
      check(events.length===4&&events.every((e,j)=>e.kind===order[j])&&s.scene.payload?.answerPads?.length&&s.scene.payload?.returnPads?.length,`${p}.gate.minCompletedCycles`,'complete retry cycle required');
    }
    if(g.requireAdvance) check(Object.values(s.bindings??{}).some(b=>b.action==='advance'),`${p}.gate.requireAdvance`,'advance binding required');
    if(g.requirePathEnd) check(s.scene.payload?.speed>0&&s.scene.payload?.blockers?.every(b=>(s.prompts??[]).some(q=>q.id===b.promptId&&q.blockerId===b.id)),`${p}.gate.requirePathEnd`,'reachable path required');
  });
  return errors;
}
function freeze(value) { if(value&&typeof value==='object') {Object.values(value).forEach(freeze); Object.freeze(value);} return value; }
export function normalizePerformance(raw) {
  const errors=validatePerformance(raw); if(errors.length) throw new Error(errors.join('\n'));
  const c=structuredClone(raw); let t=0;
  for(const s of c.sections) {s.nominalStartSec=t; t+=s.durationSec;}
  c.nominalDurationSec=t; return freeze(c);
}
export function validateAudioBounds(c,durations) {
  return c.sections.flatMap((s,i)=>s.audio&&(!finite(durations[s.audio.sourceId])||s.audio.offsetSec+s.durationSec>durations[s.audio.sourceId]+1e-6)?[`sections[${i}].audio: slice exceeds decoded source`]:[]);
}

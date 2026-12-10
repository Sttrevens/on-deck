import { createTransport, EPS } from './transport.js';
import { createInput, resolveBinding } from './input.js';
import { createRhythm, advanceRhythm } from './rhythm.js';
import { createClassroom, reduceClassroom, resetClassroomLoop, classroomFeedback } from './classroom.js';
import { createComposer, stepComposer, resetComposerLoop } from './composer.js';
import { openPrompt, applyPad, advancePrompt } from './prompts.js';
import { createCrowd, stepCrowd, canOpenCrowdPrompt } from './crowd.js';

export function isGateReady(section,facts) {
  const g=section.gate;
  return (!g.requireAdvance||facts.advanceRequested===true)&&
    (facts.hits??0)>=(g.minSectionHits??0)&&
    (facts.completedCycles??0)>=(g.minCompletedCycles??0)&&
    (!g.requireRestored||facts.restored===true)&&
    (g.requiredObstacleIds??[]).every(id=>facts.clearedIds?.includes(id))&&
    (g.requiredPromptIds??[]).every(id=>facts.completedPromptIds?.includes(id))&&
    (!g.requirePathEnd||facts.progress>=1-EPS);
}
export function createSession(content,{clock,seed=content.seed}) {
  const simClock={time:clock.nowSec(),nowSec(){return this.time;}};
  const transport=createTransport(content,simClock), input=createInput();
  let generation=1,section=content.sections[0],sceneState={},rhythm=createRhythm(section.rhythm),queue=[],effects=[],score=0,combo=0,misses=0;
  let platterAngle=0, jogRemainder=0;
  let nextTick=0,tickOrigin=0,tickIndex=0,fired=new Set(),completedPromptIds=[],lastFeedback='',capture=0;
  let cameraCue=null,companionVisible=false,applause=false,activePrompt=null;
  let assisted=false,lastAction=null,lastHit=null,lastRhythmInput=null,lastPadInput=null,assistedSections=[],bypassedPromptIds=[];
  function makeScene() {
    switch(section.scene.kind) {
      case 'classroom':return createClassroom(section.scene.payload);
      case 'composer':return createComposer(section.scene.payload);
      case 'crowd':return createCrowd(section.scene.payload);
      default:return {advanceRequested:false};
    }
  }
  function emit(e) {effects.push({...e,generation});}
  function feedback() {
    if(section.scene.kind==='classroom') return classroomFeedback(sceneState);
    if(section.scene.kind==='crowd')return {gain:sceneState.gain,cutoffHz:20000,noteOpacity:1,rampSec:.08};
    return {gain:section.scene.payload.musicGain??1,cutoffHz:section.scene.payload.cutoffHz??20000,noteOpacity:1,rampSec:.08};
  }
  function syncFeedback() {const f=feedback(),key=JSON.stringify(f);if(key!==lastFeedback){lastFeedback=key;emit({type:'musicParams',...f,atClockSec:simClock.time});}}
  function enter(index) {
    section=content.sections[index];fired=new Set();completedPromptIds=[];bypassedPromptIds=[];activePrompt=null;assisted=false;lastAction=null;lastHit=null;lastRhythmInput=null;lastPadInput=null;
    rhythm=createRhythm(section.rhythm,rhythm.lane);
    sceneState=makeScene();
    cameraCue={pose:section.scene.payload.camera??'deck',atSec:0,durationSec:0};companionVisible=!!section.scene.payload.companionVisible;applause=false;
    emit({type:'sceneEntered',sectionId:section.id,sceneKind:section.scene.kind,runSec:transport.position().runSec});
    if(section.scene.payload.arrivalCheer)emit({type:'sceneSound',cue:'crowdWelcome',atClockSec:simClock.time});
    fireAt(0,0);syncFeedback();
  }
  function classroomEvent(event,time) {
    const failed=sceneState.cycleFailed;
    reduceClassroom(sceneState,event);
    if(!failed && sceneState.cycleFailed && sceneState.config.caughtSilenceSec) {
      sceneState.mutedFrom=time;sceneState.mutedUntil=time+sceneState.config.caughtSilenceSec;
      combo=0;
    }
  }
  const suppressed = note => note.hitSec>=sceneState.mutedFrom && note.hitSec<sceneState.mutedUntil;
  function fireAt(t,iteration) {
    for(const e of section.events) {
      const key=`${e.repeat==='once'?0:iteration}:${e.id}`;
      if(e.atSec>t+EPS||fired.has(key)||(iteration>0&&(e.repeat==='once'||e.atSec<section.loop.startSec)))continue;
      fired.add(key);
      switch(e.kind) {
        case 'teacherCall':case 'teacherAnswerDeadline':case 'teacherLeave':case 'teacherReturnDeadline':
          classroomEvent(e,e.atSec);emit({type:'sceneSound',cue:e.kind,atClockSec:simClock.time});break;
        case 'cameraCue':cameraCue={...e.payload,atSec:e.atSec};break;
        case 'companionCue':companionVisible=e.payload.visible;break;
        case 'applauseCue':applause=true;emit({type:'applause',...e.payload,atClockSec:simClock.time});break;
      }
    }
    advancePrompt(activePrompt,t);
    if(section.scene.payload.continueAfterMiss&&activePrompt?.status==='expired'&&!bypassedPromptIds.includes(activePrompt.id))bypassedPromptIds.push(activePrompt.id);
    for(const q of section.prompts) {
      const key=`prompt:${q.repeat==='once'?0:iteration}:${q.id}`;
      if(q.atSec>t+EPS||fired.has(key)||(iteration>0&&(q.repeat==='once'||q.atSec<section.loop.startSec)))continue;
      fired.add(key);
      if(completedPromptIds.includes(q.id)||activePrompt?.status==='active')continue;
      if(q.blockerId&&!canOpenCrowdPrompt(sceneState,q,[...completedPromptIds,...bypassedPromptIds]))continue;
      activePrompt=openPrompt(q,{seed,key:`${section.id}/${q.id}/${iteration}`});
    }
  }
  function judgments(span,edges=[]) {
    for(const e of advanceRhythm(rhythm,{...span,loopStartSec:section.loop.startSec},edges,suppressed)) {
      if(e.type==='noteHit'){score+=100;combo++;}else{combo=0;misses++;}
      lastHit={...e,runSec:transport.position().runSec};
      emit({...e,sectionId:section.id,iteration:span.iteration});
    }
  }
  function processSpan(span,pendingInput) {
    let from=span.fromSectionSec;
    const checkpoints=[...[...section.events,...section.prompts].filter(e=>e.atSec>from+EPS&&e.atSec<span.toSectionSec-EPS).map(e=>e.atSec),span.toSectionSec].sort((a,b)=>a-b);
    for(const t of checkpoints) {
      if(section.scene.kind==='composer') for(const e of stepComposer(sceneState,t-from,{fromSectionSec:from,toSectionSec:t},[],section.obstacles))emit(e);
      if(section.scene.kind==='crowd')stepCrowd(sceneState,t-from,[...completedPromptIds,...bypassedPromptIds]);
      judgments({...span,fromSectionSec:from,toSectionSec:t,includeEnd:!(pendingInput&&Math.abs(t-span.toSectionSec)<EPS)});
      fireAt(t,span.iteration);from=t;
    }
  }
  function facts() {
    const initial=section.scene.payload.initial;
    return {...sceneState,hits:rhythm.hits,completedPromptIds,restored:!!initial&&sceneState.posture===initial.posture&&sceneState.headphonesOn===initial.headphonesOn};
  }
  function applyInputs(raws) {
    const jog=raws.filter(r=>r.kind==='jog' && Number.isFinite(r.delta)).reduce((sum,r)=>sum+r.delta,0);
    platterAngle=(platterAngle+jog*2*Math.PI/512)%(2*Math.PI);
    jogRemainder+=jog;
    const laneSteps=Math.trunc(jogRemainder/25);jogRemainder-=laneSteps*25;
    const edges=raws.map(r=>input.accept(r)).filter(Boolean),pos=transport.position();
    const arrows=edges.filter(e=>e.kind==='arrow'&&e.phase==='press').map(e=>({atSec:pos.sectionSec,direction:e.direction}));
    if(laneSteps)arrows.push({atSec:pos.sectionSec,direction:laneSteps});
    if(arrows.length)lastRhythmInput={direction:arrows.reduce((v,e)=>v+e.direction,0),runSec:pos.runSec};
    judgments({fromSectionSec:pos.sectionSec,toSectionSec:pos.sectionSec,iteration:pos.iteration},arrows);
    for(const e of edges.filter(e=>e.kind==='pad')) {
      if(e.phase==='press'){
        lastPadInput={pad:e.pad,runSec:pos.runSec};
        if(section.scene.payload.freePads)emit({type:'padSound',pad:e.pad,atClockSec:simClock.time});
      }
      const a=resolveBinding(e,section.bindings);if(!a)continue;
      if(a.phase==='press'){lastAction={action:a.action,pad:a.pad,runSec:pos.runSec};emit({type:'sceneSound',cue:a.action,atClockSec:simClock.time});}
      if(a.action==='advance')sceneState.advanceRequested=true;
      if(a.action==='promptPad'&&activePrompt) {
        applyPad(activePrompt,{...a,atSec:pos.sectionSec});
        if(activePrompt.status==='complete'&&!completedPromptIds.includes(activePrompt.id)){completedPromptIds.push(activePrompt.id);emit({type:'promptResult',promptId:activePrompt.id,result:'complete',runSec:pos.runSec});}
      }
      if(section.scene.kind==='classroom')classroomEvent(a,pos.sectionSec);
      if(section.scene.kind==='composer')sceneState.pendingActions.push({...a,atSec:pos.sectionSec});
    }
  }
  function processTo(time,raws=[]) {
    simClock.time=time;
    for(const item of transport.advance(time)) {
      switch(item.type) {
        case 'span':processSpan(item,raws.length>0&&Math.abs(item.toClockSec-time)<EPS);break;
        case 'sceneEntered':enter(item.sectionIndex);break;
        case 'loop':
          if(section.scene.kind==='classroom')resetClassroomLoop(sceneState);
          if(section.scene.kind==='composer')resetComposerLoop(sceneState,item.sectionSec);
          activePrompt=null;
          input.clear();emit({...item,sectionId:section.id});fireAt(item.sectionSec,item.iteration);break;
        case 'ended':emit(item);break;
      }
    }
    if(transport.position().status==='playing') {
      if(raws.length)applyInputs(raws);
      const pos=transport.position(),policy=section.recovery;
      if(policy&&pos.iteration>=policy.maxRepeats&&pos.sectionSec>=section.durationSec-Math.max(policy.assistLeadSec,pos.decisionLeadSec+.1)&&!isGateReady(section,facts())){
        if(!assisted){assisted=true;assistedSections.push(section.id);emit({type:'assisted',sectionId:section.id,atClockSec:simClock.time});}
      }
      // Assistance advances the story; it never fabricates successful hits or challenges.
      transport.requestExit(isGateReady(section,facts())||assisted);
    }
    syncFeedback();for(const e of transport.drainEffects())emit(e);
  }
  function start() {
    if(transport.position().status!=='idle')return;
    simClock.time=clock.nowSec();transport.start();tickOrigin=transport.position().startClockSec;tickIndex=0;nextTick=tickOrigin;
    // Initial view is available during the audio pre-roll; no score/input advances.
    sceneState=makeScene();
    for(const e of transport.drainEffects())emit(e);
  }
  function enqueueInput(raw) {
    const p=transport.position();if(!['playing','preroll'].includes(p.status)||raw.clockSec<p.startClockSec-EPS)return;
    queue.push({...raw,captureOrder:raw.captureOrder??capture++});queue.sort((a,b)=>a.clockSec-b.clockSec||a.captureOrder-b.captureOrder);
  }
  function update() {
    const now=clock.nowSec();if(!['playing','preroll'].includes(transport.position().status))return;
    while(nextTick<=now+EPS&&transport.position().status!=='ended') {
      while(queue.length&&queue[0].clockSec<=nextTick+EPS) {
        const time=Math.max(transport.position().clockSec,queue[0].clockSec),raws=[];
        while(queue.length&&queue[0].clockSec<=time+EPS)raws.push(queue.shift());
        processTo(time,raws);
      }
      processTo(nextTick);nextTick=tickOrigin+(++tickIndex)/120;
    }
  }
  function pause() {
    if(!['playing','preroll'].includes(transport.position().status))return;
    transport.pause();jogRemainder=0;input.clear();queue=[];effects=[];generation++;
    if(section.scene.kind==='composer'){sceneState.heldCrouch=false;sceneState.crouched=false;sceneState.pendingActions=[];}
    emit({type:'audioReset'});
  }
  function resume() {
    if(transport.position().status!=='paused')return;
    simClock.time=clock.nowSec();transport.resume();tickOrigin=transport.position().startClockSec;tickIndex=0;nextTick=tickOrigin;
    lastFeedback='';syncFeedback();for(const e of transport.drainEffects())emit(e);
    const pos=transport.position(),cue=section.events.find(e=>e.kind==='applauseCue'&&pos.sectionSec>=e.atSec&&pos.sectionSec<e.atSec+e.payload.durationSec);
    if(applause&&cue)emit({type:'applause',...cue.payload,offsetSec:pos.sectionSec-cue.atSec,atClockSec:pos.startClockSec});
  }
  function restart() {
    generation++;platterAngle=0;jogRemainder=0;effects=[];queue=[];input.clear();capture=0;score=0;combo=0;misses=0;bypassedPromptIds=[];
    simClock.time=clock.nowSec();transport.reset();section=content.sections[0];sceneState=makeScene();rhythm=createRhythm(section.rhythm);
    fired=new Set();completedPromptIds=[];activePrompt=null;lastFeedback='';cameraCue=null;companionVisible=false;applause=false;assisted=false;assistedSections=[];lastAction=null;lastHit=null;lastRhythmInput=null;lastPadInput=null;
    emit({type:'audioReset'});start();
  }
  function visibleNotes(pos) {
    if(['idle','ended'].includes(pos.status))return [];
    const preRoll=pos.status==='preroll'?Math.max(0,pos.startClockSec-clock.nowSec()):0;
    const time=pos.sectionSec-preRoll,out=[];
    function add(s,iteration,from,relativeTime,future) {
      for(const n of s.rhythm.notes) {
        if((!future&&suppressed(n))||n.hitSec<from-EPS||(!future&&rhythm.resolved.has(`${iteration}:${n.id}`)))continue;
        const untilHit=n.hitSec-relativeTime;
        if(untilHit<=s.rhythm.spawnLeadSec+EPS&&untilHit>=-s.rhythm.lateSec-EPS)out.push({...n,sectionId:s.id,iteration,laneCount:s.rhythm.laneCount,untilHit,leadSec:s.rhythm.spawnLeadSec,future});
      }
    }
    add(section,pos.iteration,pos.iteration?section.loop.startSec:0,time,false);
    const next=pos.preview;
    if(next&&next.kind!=='end') {
      const s=content.sections[next.sectionIndex],from=next.kind==='loop'?s.loop.startSec:0;
      const remaining=pos.nextBoundaryClockSec-pos.clockSec+preRoll;
      add(s,next.kind==='loop'?pos.iteration+1:0,from,from-remaining,true);
    }
    return out;
  }
  function snapshot() {
    const pos=transport.position();
    return {section,...structuredClone({generation,seed,performanceDurationSec:content.nominalDurationSec,position:pos,platterAngle,score,combo,misses,assisted,assistedSections,lastAction,lastHit,lastRhythmInput,lastPadInput,sectionHits:rhythm.hits,lane:rhythm.lane,feedback:sceneState.config||section.scene.kind==='backstage'?feedback():{gain:1,cutoffHz:20000,noteOpacity:1},completedPromptIds,bypassedPromptIds,activePrompt,cameraCue,companionVisible,applause,held:[...input.held],resolvedNotes:[...rhythm.resolved],visibleNotes:visibleNotes(pos),gateReady:isGateReady(section,facts())}),sceneState:{...structuredClone(Object.fromEntries(Object.entries(sceneState).filter(([key])=>key!=='config'))),config:sceneState.config}};
  }
  return {start,enqueueInput,update,snapshot,pause,resume,restart,drainEffects(){const out=effects;effects=[];return out;}};
}

import './styles.css';
import { normalizePerformance, validateAudioBounds } from './core/content.js';
import { createSession } from './core/session.js';
import { createAudioDriver } from './browser/audio.js';
import { attachGameControls } from './browser/keyboard.js';
import { readJSON } from './browser/resources.js';
import { startLoop } from './browser/loop.js';
import { createWorld } from './view/world.js';
import { createHud } from './view/hud.js';
import { createFilmingController } from './browser/filming.js';

const root=document.querySelector('#game'),hud=createHud(root),primary=document.querySelector('#primary');
let context=null,audio=null,session=null,world=null,loop=null,controls=null,filming=null,busy=false,disposed=false;
const clock={nowSec:()=>context?.currentTime??0};
const selected=new URLSearchParams(location.search).get('content')||document.documentElement.dataset.content;
const usb=document.querySelector('#usb');
usb.addEventListener('change',()=>{
  controls?.setUsb(usb.checked);
  document.querySelector('#start-help').innerHTML=usb.checked
    ? '<p><kbd>3</kbd> Stand / Take deck · <kbd>2 4 5 6</kbd> Walk</p><small>Platter + Pads 1–9 · 6:40 mix by Zimo</small>'
    : keyboardHelp;
});
const keyboardHelp=document.querySelector('#start-help').innerHTML;
const volume=document.querySelector('#volume'),motion=document.querySelector('#reduce-motion');
motion.checked=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
motion.addEventListener('change',()=>world?.setReducedMotion(motion.checked));
volume.addEventListener('input',()=>audio?.setVolume(Number(volume.value)/100));
let content;
async function prepare(){
  const [raw,visuals]=await Promise.all([readJSON(selected),readJSON('/content/visuals.json')]);
  content=normalizePerformance(raw);world=await createWorld(document.querySelector('#world'),visuals,content);
  world.setReducedMotion(motion.checked);
  if(disposed){world.dispose();return;}
  session=createSession(content,{clock});
  controls=attachGameControls({target:window,canvas:document.querySelector('#world'),session,clock,onBlur:()=>pause(),onCue:cue=>audio?.apply([{type:'sceneSound',cue,generation:session.snapshot().generation}])});
  const view={render(s){if(filming?.isActive())return;controls.update(s);const opening=controls.presentation();audio?.setEntrance(opening?.enabled?opening.entrance?.soundOpen??.2:1);world.render(s,opening);hud.render(s,opening);}};
  loop=startLoop(session,{apply:effects=>{if(!filming?.isActive())audio?.apply(effects);}},view,clock);
  filming=createFilmingController({
    getContent:()=>content,
    getWorld:()=>world,
    getHud:()=>hud,
    getVolume:()=>Number(volume.value)/100,
    async ensureAudio(){
      if(!context){
        context=new AudioContext();
        audio=createAudioDriver(context);
        audio.setVolume(Number(volume.value)/100);
      }
      await context.resume();
      await audio.load(content.sources);
      return audio;
    },
    onStart(){
      controls?.pause();
      if(session && ['playing','preroll'].includes(session.snapshot().position.status)) loop?.pause();
    },
    onExit(){
      hud.overlay('start',{copy:'Right hand holds the set. Left hand plays the memories.',button:'Start Set',kicker:'TWO HANDS · ONE SET'});
    },
  });
  if(import.meta.env.DEV){
    globalThis.__dreamDJ={
      get session(){return session;},
      get content(){return content;},
      get filming(){return filming;},
      begin,
      renderAt(sectionIndex,sectionSec=3,extra={}){
        loop?.dispose();
        const sec=content.sections[Math.max(0,Math.min(content.sections.length-1,sectionIndex))];
        const s=session.snapshot();
        s.section=sec;
        s.position={...s.position,status:'playing',sectionIndex,sectionSec,runSec:sec.nominalStartSec+sectionSec};
        if(sec.scene.kind==='crowd')s.sceneState={progress:extra.progress??0.28,clarity:0.55,gain:0.75};
        else if(sec.scene.kind==='classroom')s.sceneState={posture:extra.posture??'crouched',headphonesOn:extra.headphonesOn??true,teacherPhase:extra.teacherPhase??'idle',answerIndex:0,returnIndex:0,cycleFailed:false,completedCycles:0,config:sec.scene.payload};
        else if(sec.scene.kind==='composer')s.sceneState={y:extra.y??0,vy:0,crouched:false,heldCrouch:false,clearedIds:[],collisionCount:0,jumpCount:0,flashUntilSec:0,config:sec.scene.payload};
        else s.sceneState={advanceRequested:false};
        s.combo=extra.combo??10;s.score=extra.score??1400;
        if(extra.hit)s.lastHit={type:'noteHit',atSec:sectionSec,runSec:s.position.runSec};
        if(extra.pad)s.lastPadInput={pad:extra.pad,runSec:s.position.runSec};
        if(extra.companion)s.companionVisible=true;
        s.visibleNotes=(sec.rhythm?.notes??[]).filter(n=>n.hitSec-sectionSec<=sec.rhythm.spawnLeadSec&&n.hitSec-sectionSec>=-0.1).slice(0,5).map(n=>({...n,laneCount:sec.rhythm.laneCount,untilHit:n.hitSec-sectionSec,leadSec:sec.rhythm.spawnLeadSec,future:false}));
        const op=sec.scene.payload.navigation?controls.presentation():{enabled:false,usb:usb.checked};
        document.querySelector('#overlay').hidden=true;
        world.render(s,op);hud.render(s,op);
      }
    };
  }
  hud.ready();
  if(new URLSearchParams(location.search).get('film')==='1') filming?.start();
}
function pause(){if(filming?.isActive())return;if(!session)return;controls.pause();loop.pause();if(context?.state==='running')context.suspend().catch(console.error);}
async function begin(){
  if(busy||disposed)return;busy=true;hud.busy(true);
  try{
    if(!session){location.reload();return;}
    controls.setUsb(usb.checked);
    if(usb.checked)controls.requestLook();
    if(!context){
      context=new AudioContext();audio=createAudioDriver(context);
      audio.setVolume(Number(volume.value)/100);
      context.addEventListener('statechange',()=>{if(['suspended','interrupted'].includes(context.state)&&session&&['playing','preroll'].includes(session.snapshot().position.status))loop.pause();});
    }
    // resume is called inside the button gesture, before loading or decoding.
    await context.resume();
    const durations=await audio.load(content.sources);const errors=validateAudioBounds(content,durations);
    if(errors.length)throw new Error(errors.join('\n'));
    if(disposed)return;
    const status=session.snapshot().position.status;
    if(status==='paused')session.resume();else if(status==='ended'){session.restart();controls.reset();}else if(status==='idle')session.start();
    loop.flush();primary.blur();
  }catch(error){console.error(error);hud.error();}
  finally{busy=false;if(!disposed)hud.busy(false);}
}
primary.addEventListener('click',begin);document.querySelector('#pause').addEventListener('click',pause);
document.querySelector('.wordmark').addEventListener('click',e=>e.preventDefault());
async function dispose(){
  if(disposed)return;disposed=true;filming?.dispose();loop?.dispose();controls?.dispose();world?.dispose();await audio?.dispose();
}
window.addEventListener('pagehide',dispose,{once:true});
prepare().catch(error=>{console.error(error);hud.error();});

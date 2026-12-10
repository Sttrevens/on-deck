import { mapCode, PAD_CODES } from '../core/input.js';
import { createFirstPerson,stepFirstPerson,lookFirstPerson,canInteract,routeOpeningInput } from '../core/first-person.js';
import { createEntrance,standFromSeat,takeDecks,advanceEntrance,entrancePose } from '../core/entrance.js';

const walkingCodes=new Set(['KeyW','KeyA','KeyS','KeyD']);
export function attachGameControls({target,canvas,session,clock,onBlur,onCue=()=>{}}){
  const doc=canvas.ownerDocument,pressed=new Set(),movement=new Set(),forwarded=new Set();
  let player=null,navigation=null,entrance=null,context='',captureOrder=0,lastTime=clock.nowSec(),active=false,interacting=false,interactionAgeSec=0,dragging=false,lastX=0,lastY=0;
  let usb=false;
  const controllerCode=code=>usb && /^Digit[1-9]$/.test(code)?Object.values(PAD_CODES)[Number(code.slice(5))-1]:code;
  const locked=()=>doc.pointerLockElement===canvas;
  const releaseLook=()=>{dragging=false;if(locked())doc.exitPointerLock?.();};
  function update(s=session.snapshot()){
    const next=s.section.scene.payload.navigation??null,playing=['playing','preroll'].includes(s.position.status);
    const nextContext=next?s.section.id:'performance',now=clock.nowSec(),dt=now-lastTime;lastTime=now;
    if(nextContext!==context){context=nextContext;movement.clear();if(next){player=createFirstPerson(next);entrance=next.entrance?createEntrance(next.entrance):null;interacting=false;interactionAgeSec=0;}else if(!usb)releaseLook();}
    navigation=next;active=playing;
    if(!active){movement.clear();pressed.clear();forwarded.clear();if(!usb)releaseLook();}
    if(navigation&&player){
      interacting=interacting||s.gateReady;
      if(active&&interacting&&dt>=0)interactionAgeSec+=dt;
      const forward=(movement.has('KeyW')?1:0)-(movement.has('KeyS')?1:0),right=(movement.has('KeyD')?1:0)-(movement.has('KeyA')?1:0);
      if(active&&!interacting&&(!entrance||entrance.phase==='walking')&&dt>=0)stepFirstPerson(player,{forward,right},dt);
      if(active&&entrance&&dt>=0){
        for(const cue of advanceEntrance(entrance,navigation.entrance,player,dt))onCue(cue);
        if(entrance.phase==='ready'&&!entrance.advanceSent){
          entrance.advanceSent=true;
          emit({code:navigation.interaction.code,phase:'press',clockSec:now});
          emit({code:navigation.interaction.code,phase:'release',clockSec:now+.001});
        }
      }
    }
  }
  function emit(raw){session.enqueueInput({...raw,captureOrder:captureOrder++});}
  const handler=phase=>event=>{
    update();const code=controllerCode(event.code);const raw={code,phase,repeat:event.repeat,clockSec:clock.nowSec()};
    if(phase==='release'){
      pressed.delete(code);movement.delete(code);
      if(forwarded.delete(code)){event.preventDefault();if(active)emit(raw);}return;
    }
    if(!active||event.metaKey||event.ctrlKey||event.altKey||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if(!mapCode(code))return;
    event.preventDefault();if(event.repeat||pressed.has(code))return;pressed.add(code);
    if(navigation){
      if(entrance&&code===navigation.interaction.code&&standFromSeat(entrance)){movement.clear();onCue('standUp');return;}
      if(entrance&&entrance.phase!=='walking')return;
      if(walkingCodes.has(code)&&!interacting)movement.add(code);
      if(!interacting&&session.snapshot().position.status==='playing'&&routeOpeningInput(raw,player,navigation)){
        if(entrance)takeDecks(entrance);else{emit(raw);forwarded.add(code);}
        interacting=true;interactionAgeSec=0;movement.clear();if(!usb)releaseLook();
      }
    }else{emit(raw);forwarded.add(code);}
  };
  function requestLook(){
    if(!usb && (!navigation||!active||interacting||entrance?.phase==='rising'))return;
    try{canvas.requestPointerLock?.()?.catch?.(()=>{});}catch{/* Drag look remains available. */}
  }
  function pointerDown(e){if(usb&&active&&e.button===0){requestLook();return;}if(e.button!==0||!navigation||!active||interacting)return;dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture?.(e.pointerId);requestLook();}
  function pointerMove(e){if(!locked()&&dragging&&navigation&&active&&!interacting){lookFirstPerson(player,e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY;}}
  function mouseMove(e){
    if(usb){
      if(active && !navigation && Number.isFinite(e.movementX) && e.movementX!==0)
        emit({kind:'jog',delta:e.movementX,clockSec:clock.nowSec()});
      return;
    }
    if(locked()&&navigation&&active&&!interacting)lookFirstPerson(player,e.movementX,e.movementY);}
  function pointerUp(){dragging=false;}
  function lockChanged(){if(!locked())movement.clear();dragging=false;}
  function pause(){movement.clear();pressed.clear();forwarded.clear();releaseLook();lastTime=clock.nowSec();}
  function blur(){pause();onBlur();}
  const down=handler('press'),up=handler('release');
  target.addEventListener('keydown',down);target.addEventListener('keyup',up);target.addEventListener('blur',blur);
  canvas.addEventListener('pointerdown',pointerDown);doc.addEventListener('pointermove',pointerMove);doc.addEventListener('pointerup',pointerUp);doc.addEventListener('mousemove',mouseMove);doc.addEventListener('pointerlockchange',lockChanged);
  update();
  return {update,pause,requestLook,setUsb(value){usb=!!value;},reset(){pause();context='';interacting=false;interactionAgeSec=0;player=null;entrance=null;update();},presentation(){return player?{...player,usb,navigation,enabled:!!navigation,near:!!navigation&&canInteract(player,navigation.interaction),interacting,interactionAgeSec,entrance:entrance&&navigation?.entrance?entrancePose(entrance,navigation.entrance,player):null,locked:locked(),moving:active&&movement.size>0&&!interacting&&(!entrance||entrance.phase==='walking')}:null;},dispose(){pause();target.removeEventListener('keydown',down);target.removeEventListener('keyup',up);target.removeEventListener('blur',blur);canvas.removeEventListener('pointerdown',pointerDown);doc.removeEventListener('pointermove',pointerMove);doc.removeEventListener('pointerup',pointerUp);doc.removeEventListener('mousemove',mouseMove);doc.removeEventListener('pointerlockchange',lockChanged);}};
}

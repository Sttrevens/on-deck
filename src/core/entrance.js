const clamp=x=>Math.max(0,Math.min(1,x));
export const ease=x=>{x=clamp(x);return x*x*(3-2*x);};

export function createEntrance(config){
  return {phase:config?.seated?'seated':'walking',age:0,curtain:0,announced:false,welcomeAge:null,landedLeft:false,landedRight:false,advanceSent:false,footstep:0};
}
export function standFromSeat(state){if(state.phase!=='seated')return false;state.phase='rising';state.age=0;return true;}
export function takeDecks(state){if(state.phase!=='walking')return false;state.phase='taking';state.age=0;return true;}

// One clock owns body posture, the stage reveal and the handover to gameplay.
export function advanceEntrance(state,config,player,dt){
  const cues=[];state.age+=Math.max(0,dt);
  if(state.welcomeAge!==null)state.welcomeAge+=Math.max(0,dt);
  if(state.phase==='rising'&&state.age>=config.riseSec){state.phase='walking';state.age=0;}
  const door=config.curtain,proximity=door?clamp((player.z-(door.z-door.approachDistance))/door.approachDistance):1;
  const desired=['walking','taking','ready'].includes(state.phase)?proximity:0;
  const before=state.curtain;
  state.curtain=Math.max(state.curtain,Math.min(desired,state.curtain+Math.max(0,dt)/(door?.openSec??1)));
  if(before===0&&state.curtain>0)cues.push('curtain');
  if(!config.welcomeAtDeck&&!state.announced&&door&&player.z>door.z+.3){state.announced=true;state.welcomeAge=0;cues.push('crowdWelcome');}
  if(state.phase==='taking'){
    if(!state.landedLeft&&state.age>=config.takeSec*.57){state.landedLeft=true;cues.push('deckContact');}
    if(!state.landedRight&&state.age>=config.takeSec*.8){state.landedRight=true;cues.push('deckContact');}
    if(state.age>=config.takeSec)state.phase='ready';
  }
  const step=Math.floor(player.distance/.72);
  if(step>state.footstep&&state.phase==='walking')cues.push('footstep');
  state.footstep=step;
  return cues;
}

export function entrancePose(state,config,player){
  const rise=state.phase==='seated'?0:state.phase==='rising'?ease(state.age/config.riseSec):1;
  const take=['taking','ready'].includes(state.phase)?clamp(state.age/config.takeSec):0;
  const door=config.curtain,positionOpen=door?ease((player.z-(door.z-1.8))/3.6):1;
  return {
    phase:state.phase,rise,take,curtainOpen:ease(state.curtain),
    eyeHeight:config.seatedEyeHeight+(player.config.eyeHeight-config.seatedEyeHeight)*rise,
    pitchOffset:(config.seatedPitch??-.5)*(1-rise),
    leanForward:Math.sin(rise*Math.PI)*.12,
    soundOpen:positionOpen*ease(state.curtain),
    welcome:state.welcomeAge===null?0:Math.sin(clamp(state.welcomeAge/3)*Math.PI),
    leftContact:ease((take-.31)/.26),rightContact:ease((take-.52)/.28),
    atDeck:state.phase==='ready',
  };
}

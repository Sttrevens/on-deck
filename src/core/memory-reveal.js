const clamp=n=>Math.max(0,Math.min(1,n));
// Defaults belong to the existing visual behaviors; authored payloads override them.
const defaults={classroom:{durationSec:2,maxOpacity:.9},composer:{durationSec:1.8,maxOpacity:.9},crowd:{durationSec:2.3,maxOpacity:.9}};
export function memorySettings(section){return section.scene.payload.memoryReveal??defaults[section.scene.kind]??null;}
export function memoryReveal(ageSec,config){
  if(!config)return {progress:0,opacity:0,offsetX:0,offsetY:0,tilt:0,scale:1};
  const p=clamp(ageSec/Math.max(.001,config.durationSec)),ease=p*p*(3-2*p);
  return {progress:p,opacity:ease*Math.min(1,config.maxOpacity??.9),offsetX:0,offsetY:0,tilt:0,scale:1};
}

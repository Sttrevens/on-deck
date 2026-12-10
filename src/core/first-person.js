const EPS=1e-9,STEP=1/120;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createFirstPerson(config){
  return {config,x:config.spawn.x,z:config.spawn.z,yaw:config.spawn.yaw??0,pitch:0,distance:0,bob:0};
}
export function lookFirstPerson(s,dx,dy){
  s.yaw+=dx*s.config.lookSensitivity;
  s.pitch=clamp(s.pitch-dy*s.config.lookSensitivity,-s.config.pitchLimit,s.config.pitchLimit);
}
function blocked(s,x,z){
  const r=s.config.radius;
  return s.config.colliders.some(b=>x>b.minX-r+EPS&&x<b.maxX+r-EPS&&z>b.minZ-r+EPS&&z<b.maxZ+r-EPS);
}
export function stepFirstPerson(s,{forward=0,right=0},dt){
  const c=s.config,n=Math.max(1,Math.hypot(forward,right));forward/=n;right/=n;
  const vx=(-Math.sin(s.yaw)*forward-Math.cos(s.yaw)*right)*c.speed,vz=(Math.cos(s.yaw)*forward-Math.sin(s.yaw)*right)*c.speed;
  let remaining=Math.max(0,dt),travel=0;
  while(remaining>EPS){
    const step=Math.min(STEP,remaining),x=clamp(s.x+vx*step,c.bounds.minX+c.radius,c.bounds.maxX-c.radius),z=clamp(s.z+vz*step,c.bounds.minZ+c.radius,c.bounds.maxZ-c.radius),oldX=s.x,oldZ=s.z;
    if(!blocked(s,x,s.z))s.x=x;if(!blocked(s,s.x,z))s.z=z;
    travel+=Math.hypot(s.x-oldX,s.z-oldZ);remaining-=step;
  }
  s.distance+=travel;const target=travel>EPS?Math.sin(s.distance*7)*c.bobAmplitude:0;
  s.bob+=(target-s.bob)*(1-Math.exp(-dt*12));return s;
}
export function canInteract(s,zone){return Math.hypot(s.x-zone.x,s.z-zone.z)<=zone.radius+EPS;}
export function routeOpeningInput(raw,player,config){
  return raw.phase==='press'&&!raw.repeat&&!raw.metaKey&&!raw.ctrlKey&&!raw.altKey&&raw.code===config.interaction.code&&canInteract(player,config.interaction)?raw:null;
}

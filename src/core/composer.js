import { EPS } from './transport.js';
const STEP=1/120;
// Grounded low obstacles need clearance over their entire horizontal overlap.
export function jumpLeadWindow(config,obstacle){
  const d=config.jumpSpeed**2-2*config.gravity*obstacle.maxY;
  if(obstacle.minY!==0||d<0)return null;
  const half=(obstacle.width+config.bodyWidth)/(2*config.scrollSpeed),root=Math.sqrt(d);
  const min=(config.jumpSpeed-root)/config.gravity+half,max=(config.jumpSpeed+root)/config.gravity-half;
  return max>min?{min,max}:null;
}
export function createComposer(config) {
  return {config,y:0,vy:0,crouched:false,heldCrouch:false,time:0,remainder:0,pendingActions:[],encounters:{},clearedIds:[],collisionCount:0,jumpCount:0,flashUntilSec:0};
}
export function resetComposerLoop(s,startSec) {
  const keep={clearedIds:s.clearedIds,collisionCount:s.collisionCount,jumpCount:s.jumpCount};
  Object.assign(s,createComposer(s.config),keep,{time:startSec});return s;
}
function action(s,a) {
  if(a.action==='jump'&&a.phase==='press'&&s.y<=EPS&&s.vy===0&&!s.crouched){s.vy=s.config.jumpSpeed;s.jumpCount++;}
  if(a.action==='crouch'){s.heldCrouch=a.phase==='press';if(s.y<=EPS)s.crouched=s.heldCrouch;}
}
function integrate(s,to,obstacles,events) {
  const from=s.time,dt=to-from;if(dt<=EPS)return;
  const {gravity:g}=s.config, y0=s.y,v0=s.vy,airborne=y0>EPS||v0>0;
  const yAt=t=>Math.max(0,y0+v0*(t-from)-(airborne?g*(t-from)**2/2:0));
  const height=s.crouched?s.config.crouchedHeight:s.config.standingHeight;
  for(const o of obstacles) {
    const half=(o.width+s.config.bodyWidth)/(2*s.config.scrollSpeed),begin=o.crossSec-half,end=o.crossSec+half;
    const a=Math.max(from,begin),b=Math.min(to,end);
    const encounter=s.encounters[o.id]??={collision:false,done:false};
    if(!encounter.done&&b>a+EPS) {
      const ys=[yAt(a),yAt(b)];const apex=from+v0/g;if(apex>a&&apex<b)ys.push(yAt(apex));
      if(Math.min(...ys)<o.maxY-EPS&&Math.max(...ys)+height>o.minY+EPS&&!encounter.collision) {
        encounter.collision=true;s.collisionCount++;s.flashUntilSec=to+.3;events.push({type:'collision',obstacleId:o.id,atSec:to});
      }
    }
    if(!encounter.done&&to>=end-EPS) {
      encounter.done=true;
      if(!encounter.collision){if(!s.clearedIds.includes(o.id))s.clearedIds.push(o.id);events.push({type:'obstacleClear',obstacleId:o.id,atSec:to});}
    }
  }
  s.y=yAt(to);s.vy=airborne?v0-g*dt:0;
  if(s.y<=EPS&&s.vy<=0){s.y=0;s.vy=0;s.crouched=s.heldCrouch;}
  s.time=to;
}
export function stepComposer(s,dt,span,actions,obstacles) {
  s.pendingActions.push(...actions);s.pendingActions.sort((a,b)=>a.atSec-b.atSec);s.remainder+=dt;
  const events=[];
  while(s.remainder>=STEP-EPS) {
    const end=s.time+STEP;
    while(s.pendingActions.length&&s.pendingActions[0].atSec<=end+EPS) {
      const a=s.pendingActions.shift();integrate(s,Math.max(s.time,a.atSec),obstacles,events);action(s,a);
    }
    integrate(s,end,obstacles,events);s.remainder=Math.max(0,s.remainder-STEP);
  }
  return events;
}

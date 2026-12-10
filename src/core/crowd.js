import { EPS } from './transport.js';
export function createCrowd(config) {return {config,progress:0,clarity:config.clarity[0],gain:config.gain[0]};}
export function stepCrowd(s,dt,completedPromptIds) {
  const blocker=s.config.blockers.find(b=>!completedPromptIds.includes(b.promptId));
  const limit=blocker?.atProgress??1;
  s.progress=Math.min(limit,s.progress+s.config.speed*dt);
  if(s.progress>=limit-EPS)s.progress=limit;
  s.clarity=s.config.clarity[0]+s.progress*(s.config.clarity[1]-s.config.clarity[0]);
  s.gain=s.config.gain[0]+s.progress*(s.config.gain[1]-s.config.gain[0]);return s;
}
export function canOpenCrowdPrompt(s,spec,completedPromptIds) {
  const first=s.config.blockers.find(b=>!completedPromptIds.includes(b.promptId));
  return first?.id===spec.blockerId&&s.progress>=first.atProgress-EPS;
}

export function createClassroom(config) {
  return {config,...config.initial,teacherPhase:'idle',answerIndex:0,returnIndex:0,cycleFailed:false,completedCycles:0};
}
export function resetClassroomLoop(state) {
  Object.assign(state,createClassroom(state.config),{completedCycles:state.completedCycles});return state;
}
export function reduceClassroom(s,e) {
  if(e.kind) {
    switch(e.kind) {
      case 'teacherCall': s.teacherPhase='called';s.answerIndex=0;s.returnIndex=0;s.cycleFailed=false;break;
      case 'teacherAnswerDeadline': if(s.answerIndex!==s.config.answerPads.length)s.cycleFailed=true;break;
      case 'teacherLeave': if(s.answerIndex!==s.config.answerPads.length)s.cycleFailed=true;s.teacherPhase='return';s.returnIndex=0;break;
      case 'teacherReturnDeadline':
        if(s.returnIndex!==s.config.returnPads.length)s.cycleFailed=true;
        if(!s.cycleFailed)s.completedCycles++;
        s.teacherPhase='complete';break;
    }
    return s;
  }
  if(e.phase!=='press')return s;
  switch(e.action) {
    case 'stand':s.posture='standing';break;
    case 'crouch':s.posture='crouched';break;
    case 'headphonesOff':s.headphonesOn=false;break;
    case 'headphonesOn':s.headphonesOn=true;if(s.posture==='standing')s.cycleFailed=true;break;
    default:return s;
  }
  if(s.teacherPhase==='called') {
    if(e.pad===s.config.answerPads[s.answerIndex])s.answerIndex++;else s.cycleFailed=true;
    if(s.answerIndex===s.config.answerPads.length)s.teacherPhase='answered';
  } else if(s.teacherPhase==='answered') s.cycleFailed=true;
  else if(s.teacherPhase==='return') {
    if(e.pad===s.config.returnPads[s.returnIndex])s.returnIndex++;else s.cycleFailed=true;
  }
  return s;
}
export function classroomFeedback(s) {return {...(s.headphonesOn?s.config.on:s.config.off),rampSec:s.config.rampSec};}

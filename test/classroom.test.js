import test from 'node:test';
import assert from 'node:assert/strict';
import { createClassroom, reduceClassroom, classroomFeedback, resetClassroomLoop } from '../src/core/classroom.js';
import { mapCode, resolveBinding } from '../src/core/input.js';
import { sectionFixture } from './helpers.js';
const section=sectionFixture('classroom').sections[0];
const press=(s,code)=>reduceClassroom(s,resolveBinding({...mapCode(code),phase:'press',clockSec:0},section.bindings));
const event=(s,kind)=>reduceClassroom(s,{kind});
test('classroom B,A then C,D uses the physical mapping and complete teacher cycle',()=>{
  const s=createClassroom(section.scene.payload);assert.equal(s.posture,'crouched');assert.equal(s.headphonesOn,true);
  event(s,'teacherCall');press(s,'KeyW');press(s,'KeyQ');event(s,'teacherAnswerDeadline');
  assert.equal(s.teacherPhase,'answered');assert.equal(s.headphonesOn,false);assert.equal(s.posture,'standing');
  event(s,'teacherLeave');press(s,'KeyE');press(s,'KeyA');event(s,'teacherReturnDeadline');assert.equal(s.completedCycles,1);assert.equal(s.headphonesOn,true);assert.equal(s.posture,'crouched');
});
test('headphones change sound and visibility with restoration',()=>{
  const s=createClassroom(section.scene.payload);press(s,'KeyW');assert.deepEqual(classroomFeedback(s),{gain:.25,cutoffHz:1000,noteOpacity:.25,rampSec:.08});
  press(s,'KeyA');assert.deepEqual(classroomFeedback(s),{gain:1,cutoffHz:20000,noteOpacity:1,rampSec:.08});
});
test('wrong order, early return and missed deadlines fail without trapping teacher',()=>{
  for(const wrong of ['KeyQ','KeyE','KeyA',null]){const s=createClassroom(section.scene.payload);event(s,'teacherCall');if(wrong)press(s,wrong);event(s,'teacherAnswerDeadline');event(s,'teacherLeave');press(s,'KeyE');press(s,'KeyA');event(s,'teacherReturnDeadline');assert.equal(s.completedCycles,0);assert.equal(s.cycleFailed,true);assert.equal(s.teacherPhase,'complete');}
});
test('tail reset restores physical state and allows retry, retaining earned cycles',()=>{
  const s=createClassroom(section.scene.payload);event(s,'teacherCall');press(s,'KeyQ');resetClassroomLoop(s);assert.equal(s.posture,'crouched');assert.equal(s.headphonesOn,true);assert.equal(s.cycleFailed,false);
  event(s,'teacherCall');press(s,'KeyW');press(s,'KeyQ');event(s,'teacherLeave');press(s,'KeyE');press(s,'KeyA');event(s,'teacherReturnDeadline');resetClassroomLoop(s);assert.equal(s.completedCycles,1);
});

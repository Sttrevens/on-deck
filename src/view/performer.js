import * as THREE from 'three';
import {createHand} from './anatomical-hand.js';
import {createFabricBumpTexture} from './dj-materials.js';

export const DECK_LAYOUT={
  height:1.13,
  platters:{left:[-.65,1.15,-.11],right:[.65,1.15,-.11]},
  pads:Object.fromEntries([...'ABCDEFGHI'].map((id,i)=>[id,[-.88+(i%3)*.19,1.15,.17+Math.floor(i/3)*.15]])),
};
const fabricBump = typeof document !== 'undefined' ? createFabricBumpTexture() : null;
const cloth=new THREE.MeshStandardMaterial({color:0x2b2f38,roughness:.88,metalness:.06,bumpMap:fabricBump,bumpScale:.003});
const cuff=new THREE.MeshStandardMaterial({color:0x424854,roughness:.80,metalness:.08,bumpMap:fabricBump,bumpScale:.0025});
const denim=new THREE.MeshStandardMaterial({color:0x3f546b,roughness:.92,metalness:.03,bumpMap:fabricBump,bumpScale:.0035});
const sneaker=new THREE.MeshStandardMaterial({color:0x1b1e24,roughness:.82,metalness:.08});
const v=a=>new THREE.Vector3(...a),up=new THREE.Vector3(0,1,0);
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a.clone().lerp(b,t);

function solid(geometry,material){const m=new THREE.Mesh(geometry,material.clone());m.castShadow=true;m.receiveShadow=true;return m;}
function rounded(w,h,d,material,r=.008){
  const shape=new THREE.Shape();shape.moveTo(-w/2+r,-d/2);shape.lineTo(w/2-r,-d/2);shape.quadraticCurveTo(w/2,-d/2,w/2,-d/2+r);shape.lineTo(w/2,d/2-r);shape.quadraticCurveTo(w/2,d/2,w/2-r,d/2);shape.lineTo(-w/2+r,d/2);shape.quadraticCurveTo(-w/2,d/2,-w/2,d/2-r);shape.lineTo(-w/2,-d/2+r);shape.quadraticCurveTo(-w/2,-d/2,-w/2+r,-d/2);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelSize:r/2,bevelThickness:r/2,bevelSegments:1,steps:1,curveSegments:2});geo.rotateX(Math.PI/2);geo.translate(0,h/2,0);return solid(geo,material);
}

export function handTargets(snapshot,layout=DECK_LAYOUT){
  const time=snapshot.position.runSec,arrow=snapshot.lastRhythmInput,age=arrow?Math.max(0,time-arrow.runSec):99;
  const turn=arrow?Math.sign(arrow.direction)*Math.sin(Math.min(1,age/.46)*Math.PI)*.11:0;
  const action=snapshot.lastPadInput,actionAge=action?Math.max(0,time-action.runSec):99;
  const pad=action&&layout.pads[action.pad],tap=pad?Math.sin(Math.min(1,actionAge/.32)*Math.PI):0;
  const left=pad&&actionAge<.65?[pad[0],pad[1]+.045-tap*.025,pad[2]+.18]:[-.67,layout.height+.06,.47];
  const right=[layout.platters.right[0]+turn,layout.height+.065,layout.platters.right[2]+.24-Math.abs(turn)*.2];
  return {left,right,leftCurl:pad&&actionAge<.65?.08:.32,rightCurl:.18+Math.abs(turn),turn,activePad:pad&&actionAge<.65?action.pad:null,padPress:tap};
}

// The wrist clears the front edge before the fingertips settle onto the surface.
export function handReach(from,to,progress){
  const p=clamp(progress),position=mix(from,to,p);
  position.y+=Math.sin(p*Math.PI)*.24;
  return position;
}

function limb(material,r1,r2){return solid(new THREE.CylinderGeometry(r1,r2,1,24),material);}
function placeSegment(mesh,a,b){mesh.position.copy(a).lerp(b,.5);const delta=b.clone().sub(a);mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(up,delta.normalize());}
function solveElbow(shoulder,wrist,side,right,forward){
  const axis=wrist.clone().sub(shoulder),distance=axis.length();axis.normalize();
  const upper=.45,lower=.43,d=Math.max(.03,Math.min(upper+lower-.001,distance));
  const along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const bend=right.clone().multiplyScalar(side*.8).addScaledVector(up,-1).addScaledVector(forward,-.2);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  return shoulder.clone().addScaledVector(axis,along).addScaledVector(bend,height);
}

// One fabric surface crosses the elbow. Ring radius follows the arm and gathers near the cuff.
const sleeveProfile=[[0,.093],[.13,.093],[.28,.087],[.39,.079],[.46,.084],[.50,.075],[.54,.08],[.61,.074],[.74,.064],[.84,.058],[.88,.06],[.91,.053],[.935,.056],[.955,.049],[.969,.044],[.982,.043],[1,.041]];
const radial=20;
function makeSleeve(){
  const g=new THREE.BufferGeometry(),idx=[];
  g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(radial*sleeveProfile.length*3),3).setUsage(THREE.DynamicDrawUsage));
  for(let r=1;r<sleeveProfile.length;r++)for(let k=0;k<radial;k++){
    const a=(r-1)*radial+k,b=(r-1)*radial+(k+1)%radial;
    idx.push(a,b,a+radial,b,b+radial,a+radial);
  }
  g.setIndex(idx);const trim=(sleeveProfile.length-4)*radial*6;g.addGroup(0,trim,0);g.addGroup(trim,idx.length-trim,1);const sleeve=new THREE.Mesh(g,[cloth,cuff]);sleeve.castShadow=true;sleeve.frustumCulled=false;return sleeve;
}
function shapeSleeve(mesh,shoulder,elbow,wrist,orientation){
  const back=new THREE.Vector3(0,0,1).applyQuaternion(orientation);
  const end=wrist.clone().addScaledVector(back,.013),approach=wrist.clone().addScaledVector(back,.062);
  const path=new THREE.CatmullRomCurve3([shoulder,shoulder.clone().lerp(elbow,.61),elbow,elbow.clone().lerp(approach,.55),approach,end]),frames=path.computeFrenetFrames(40,false),p=new THREE.Vector3();
  const xyz=mesh.geometry.attributes.position;
  for(const [r,[t,radius]] of sleeveProfile.entries()){
    const c=path.getPoint(t),tangent=path.getTangent(t),n=frames.normals[Math.round(t*40)],b=tangent.clone().cross(n).normalize();
    for(let k=0;k<radial;k++){
      const a=k/radial*Math.PI*2,fold=radius*(1+.031*Math.sin(5*a+3*t)+.022*Math.sin(3*a-4*t));
      p.copy(c).addScaledVector(n,fold*Math.cos(a)).addScaledVector(b,fold*(.92-.15*t*t)*Math.sin(a));xyz.setXYZ(r*radial+k,p.x,p.y,p.z);
    }
  }
  xyz.needsUpdate=true;mesh.geometry.computeVertexNormals();
}

export function createPerformer(template){
  const root=new THREE.Group();root.name='performer-body';const arms={};
  for(const [name,side] of [['left',-1],['right',1]]){
    const hand=createHand(template,name),sleeve=makeSleeve();
    root.add(sleeve,hand.root);arms[name]={hand,sleeve,side};
  }
  const legs=[];
  for(const side of [-1,1]){const thigh=limb(denim,.105,.13),shin=limb(denim,.08,.1),shoe=rounded(.17,.1,.32,sneaker,.025);root.add(thigh,shin,shoe);legs.push({side,thigh,shin,shoe});}
  const forward=new THREE.Vector3(),right=new THREE.Vector3(),rotation=new THREE.Quaternion(),matrix=new THREE.Matrix4();
  const contact={left:new THREE.Vector3(),right:new THREE.Vector3()};
  const followed={left:null,right:null};let lastRun=null;
  function update({camera,deck,snapshot,opening,visible=true,reducedMotion=false}){
    root.visible=visible;if(!visible)return;
    camera.getWorldDirection(forward);forward.y=0;forward.normalize();right.crossVectors(forward,up).normalize();
    matrix.makeBasis(right,up,forward.clone().negate());rotation.setFromRotationMatrix(matrix);
    const entrance=opening?.entrance,seated=entrance?1-entrance.rise:0,walking=opening?.enabled&&!opening.interacting;
    const targets=handTargets(snapshot),run=snapshot.position.runSec;
    const dt=lastRun===null||run<lastRun?null:Math.min(.1,run-lastRun);lastRun=run;
    const handRotation=new THREE.Quaternion();deck.getWorldQuaternion(handRotation);
    for(const [name,arm] of Object.entries(arms)){
      const shoulder=camera.position.clone().addScaledVector(right,arm.side*.21).addScaledVector(up,-.31).addScaledVector(forward,-.035);
      const lap=camera.position.clone().addScaledVector(right,arm.side*.23).addScaledVector(up,-.43).addScaledVector(forward,.38);
      const swing=reducedMotion?0:Math.sin((opening?.distance??0)*7+arm.side)*.035;
      const rest=camera.position.clone().addScaledVector(right,arm.side*.34).addScaledVector(up,-.84).addScaledVector(forward,.13+swing);
      const target=v(targets[name]);
      if(dt===null||!followed[name])followed[name]=target;
      else followed[name].lerp(target,1-Math.exp(-dt/(name==='left'?.055:.025)));
      const bodyTarget=mix(rest,lap,seated),surface=deck.localToWorld(followed[name].clone());
      const taking=entrance?entrance[`${name}Contact`]:clamp((opening?.interactionAgeSec??2)/1.2);
      const settle=opening?.enabled?(opening.interacting?taking:0):1;
      const ending=snapshot.section.scene.kind==='ending'?clamp(snapshot.position.sectionSec/1.2):0;
      const wrist=handReach(bodyTarget,surface,settle*(1-ending));contact[name].copy(wrist);
      const elbow=solveElbow(shoulder,wrist,arm.side,right,forward);
      arm.hand.root.position.copy(wrist);arm.hand.root.quaternion.copy(rotation).slerp(handRotation,settle);
      if(name==='right')arm.hand.root.rotateY(targets.turn*1.3*settle);
      arm.hand.pose(walking ? .4 : targets[`${name}Curl`],name==='left'?targets.padPress*settle:0);
      arm.hand.root.rotateZ(-arm.side*.14*(1-settle));
      shapeSleeve(arm.sleeve,shoulder,elbow,wrist,arm.hand.root.quaternion);
    }
    for(const leg of legs){
      const visibleLegs=opening?.enabled&&!!entrance&&entrance.rise<.98;leg.thigh.visible=leg.shin.visible=leg.shoe.visible=visibleLegs;if(!visibleLegs)continue;
      const hip=camera.position.clone().addScaledVector(up,-.59).addScaledVector(right,leg.side*.16).addScaledVector(forward,-.05);
      const knee=camera.position.clone().addScaledVector(up,-.57).addScaledVector(right,leg.side*.22).addScaledVector(forward,.48);
      const ankle=knee.clone().addScaledVector(up,-.46).addScaledVector(forward,-.04);
      placeSegment(leg.thigh,hip,knee);placeSegment(leg.shin,knee,ankle);leg.shoe.position.copy(ankle).addScaledVector(forward,.08);leg.shoe.quaternion.copy(rotation);
    }
  }
  return {root,update,contact};
}

import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

const point=b=>b.getWorldPosition(new T.Vector3());
export function createHand(template,side){
  const rig=clone(template.scene),root=new T.Group(),frame=new T.Group();
  const prefix=side==='left'?'LeftHand':'RightHand';
  rig.updateMatrixWorld(true);
  const joint=name=>rig.getObjectByName(prefix+name);
  const wrist=point(joint('')),index=point(joint('Index1')),pinky=point(joint('Pinky1'));
  // Align the original wrist, knuckles and back of the hand with the deck.
  const z=wrist.clone().sub(point(joint('Middle2'))).normalize();
  const x=pinky.clone().sub(index).multiplyScalar(side==='left'?-1:1);
  x.addScaledVector(z,-x.dot(z)).normalize();
  const y=z.clone().cross(x).normalize();
  const basis=new T.Matrix4().makeBasis(x,y,z).setPosition(wrist);
  const others=[];let skin;
  rig.traverse(o=>{if(o.isSkinnedMesh){if(o.material.name==='Skin')skin=o;else others.push(o);}});
  others.forEach(o=>o.removeFromParent());
  const g=skin.geometry,positions=g.attributes.position,indices=[],accept=new Uint8Array(positions.count),v=new T.Vector3();
  for(let i=0;i<positions.count;i++){
    v.fromBufferAttribute(positions,i).sub(wrist);
    accept[i]=v.lengthSq()<.265**2 && v.dot(z)<.042 && (side==='left'?1:-1)*(v.x+wrist.x)>.28;
  }
  for(let i=0;i<g.index.count;i+=3){
    const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
    if(accept[a]&&accept[b]&&accept[c])indices.push(a,b,c);
  }
  const hand=new T.BufferGeometry();for(const [k,attr] of Object.entries(g.attributes))hand.setAttribute(k,attr);
  hand.setIndex(indices);skin.geometry=hand;skin.frustumCulled=false;skin.castShadow=true;
  const fingers=[];
  for(const [i,name] of ['Index','Middle','Ring','Pinky','Thumb'].entries()){
    for(let k=1;k<=3;k++){
      const bone=joint(name+k),next=joint(name+(k+1));
      if(name!=='Thumb'){
        const direction=point(next).sub(point(bone)).normalize();
        const spread=(i-1)*.095*(side==='left'?-1:1);
        const relaxed=z.clone().negate().addScaledVector(x,spread).addScaledVector(y,-.085*k).normalize();
        const parent=bone.parent.getWorldQuaternion(new T.Quaternion());
        const turn=new T.Quaternion().setFromUnitVectors(direction,relaxed);
        bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));bone.updateWorldMatrix(false,true);
      }
      const bind=bone.quaternion.clone();
      const axis=x.clone().applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
      fingers.push({bone,bind,axis,k,i});
    }
  }
  frame.matrixAutoUpdate=false;frame.matrix.copy(basis).invert();frame.add(rig);root.add(frame);
  const rotation=new T.Quaternion();
  function pose(curl,press=0){
    for(const {bone,bind,axis,k,i} of fingers){
      const flex=i===4?.09+curl*.19:i===0?curl*.34+press*(k===1?.19:-.06):curl*(.52+i*.12)+(press*.14);
      bone.quaternion.copy(bind).multiply(rotation.setFromAxisAngle(axis,-flex));
    }
  }
  return {root,pose};
}

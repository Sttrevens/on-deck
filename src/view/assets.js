import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeProcedural,disposeObject } from './procedural.js';
export async function loadVisual(id,manifest){
  const spec=manifest.assets[id];if(!spec)throw new Error(`Missing visual descriptor: ${id}`);
  let root,clips=[];
  if(spec.source==='glb'){
    try{const gltf=await new GLTFLoader().loadAsync(spec.url);root=gltf.scene;clips=gltf.animations;}
    catch(error){console.error(`Visual ${id} could not load; using its procedural fallback.`,error);const fallback=spec.fallback??manifest.fallbacks?.[id]??{factory:spec.factory??'person',params:spec.params};root=makeProcedural(fallback.factory,fallback.params);}
  }else if(spec.source==='procedural')root=makeProcedural(spec.factory,spec.params);
  else throw new Error(`Unsupported visual source: ${spec.source}`);
  if(spec.scale)root.scale.fromArray(Array.isArray(spec.scale)?spec.scale:[spec.scale,spec.scale,spec.scale]);
  if(spec.rotation)root.rotation.fromArray([...spec.rotation,'XYZ']);if(spec.position)root.position.fromArray(spec.position);
  const mixer=clips.length?new THREE.AnimationMixer(root):null;
  return {root,play(name){const clip=clips.find(c=>c.name===spec.animations?.[name]);if(clip)mixer.clipAction(clip).reset().play();},update(dt){mixer?.update(dt);},dispose(){mixer?.stopAllAction();disposeObject(root);}};
}

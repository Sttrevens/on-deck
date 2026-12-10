import * as T from 'three';
import {paintCharacter} from './character-paint.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import student from '../assets/actors/student.glb.gz?url&inline';
import adult from '../assets/actors/deejay.glb.gz?url&inline';
import hairAsset from '../assets/actors/zimo-hair.glb.gz?url&inline';
import hoodAsset from '../assets/actors/zimo-hood.glb.gz?url&inline';

function decodeGlb(url){
  const encoded=url.slice(url.indexOf(',')+1);
  const bytes=gunzipSync(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
  return new GLTFLoader().parseAsync(bytes.buffer,'');
}
async function unpack(url,role,hairSrc,hoodSrc){
  const gltf=await decodeGlb(url);
  const root=gltf.scene;
  root.updateMatrixWorld(true);
  root.traverse(o=>{if(o.isMesh&&o.material?.name==='Hair')o.visible=false;});
  const head=root.getObjectByName('Head');
  const spine2=root.getObjectByName('Spine2');
  const hairScale=role==='student'?0.96:1.035;
  const hoodScale=role==='student'?0.942:1.05;
  for(const [bone,src,sc] of [[head,hairSrc,hairScale],[spine2,hoodSrc,hoodScale]]){
    if(!bone)continue;
    const part=src.clone(true);
    part.scale.setScalar(sc);
    part.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
    mount(bone).add(part);
  }
  paintCharacter(root,role);
  return gltf;
}
export async function loadPerformers(){
  const [hairGltf,hoodGltf]=await Promise.all([decodeGlb(hairAsset),decodeGlb(hoodAsset)]);
  return Promise.all([
    unpack(student,'student',hairGltf.scene,hoodGltf.scene),
    unpack(adult,'deejay',hairGltf.scene,hoodGltf.scene),
  ]);
}
const paint=color=>new T.MeshStandardMaterial({color,roughness:.77});
const position=bone=>bone.getWorldPosition(new T.Vector3());
function mount(bone){
  const g=new T.Group();g.quaternion.copy(bone.getWorldQuaternion(new T.Quaternion())).invert();bone.add(g);return g;
}
function cord(parent,points,radius,mat){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  parent.add(new T.Mesh(new T.TubeGeometry(path,24,radius,8,false),mat));
}
function bag(parent,size,xyz,material){
  const part=new T.Mesh(new RoundedBoxGeometry(...size,3,.028),material);
  part.position.fromArray(xyz);parent.add(part);
}
function uniform(root,student){
  const head=root.getObjectByName('Head'),top=position(root.getObjectByName('HeadTop_End')).y-position(head).y;
  const phones=mount(head),metal=paint(0x519e9e),leather=paint(0x20252d),y=top*.27;
  // Slightly wider/taller arc so DJ headphones clear the fuller fluffy hair cleanly
  cord(phones,[[-.090,y,.006],[-.098,top*.70,-.006],[-.068,top*1.03,-.014],[0,top*1.14,-.019],[.068,top*1.03,-.014],[.098,top*.70,-.006],[.090,y,.006]],.009,leather);
  for(const side of [-1,1]){
    const cup=new T.Mesh(new T.SphereGeometry(1,20,16),leather);cup.scale.set(.018,.039,.029);cup.position.set(side*.090,y,.003);phones.add(cup);
    const cap=cup.clone();cap.material=metal;cap.scale.set(.008,.030,.021);cap.position.x+=side*.016;phones.add(cap);
  }
  if(!student)return;
  // Sleek matte-black streetwear backpack positioned cleanly below the folded hoodie hood
  const chest=mount(root.getObjectByName('Spine2')),canvas=paint(0x232730),webbing=paint(0x161920),zip=paint(0x8894a6);
  bag(chest,[.255,.285,.118],[0,.032,-.115],canvas);bag(chest,[.200,.115,.042],[0,-.018,-.178],webbing);
  cord(chest,[[-.076,.002,-.200],[0,.008,-.201],[.076,.002,-.200]],.003,zip);
  for(const side of [-1,1])cord(chest,[[side*.088,-.045,-.120],[side*.112,.135,-.085],[side*.107,.255,.003],[side*.116,.218,.092],[side*.11,.095,.122],[side*.133,-.010,.014]],.010,webbing);
}
function castMember(template,isStudent){
  const root=clone(template.scene);root.updateMatrixWorld(true);uniform(root,isStudent);
  const mixer=new T.AnimationMixer(root),actions={};
  root.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true;}});
  for(const clip of template.animations)actions[clip.name]=mixer.clipAction(clip);
  let last;
  function update(name,dt,phase){
    const next=actions[name];if(!next)return;
    if(last!==next){next.reset().play();if(last)last.crossFadeTo(next,.14,false);last=next;}
    if(phase!==undefined){next.paused=true;next.time=phase*next.getClip().duration;}
    mixer.update(dt);
  }
  update('Idle',0);return {root,update};
}
export function createStoryCast([student,adult]){
  const young=castMember(student,true),dj=castMember(adult,false),runner=castMember(student,true);
  let previous=-1;
  return {young,adult:dj,runner,update(s,dt){
    const progress=s.sceneState.progress??0,walking=progress>previous+.00001;
    young.update(s.section.scene.kind==='crowd'&&walking?'Walk':s.companionVisible?'Wave':'Idle',dt);
    dj.update('Idle',dt);previous=progress;
  }};
}

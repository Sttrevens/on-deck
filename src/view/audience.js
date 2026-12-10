import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const sources=import.meta.glob('../assets/audience/*.glb',{eager:true,query:'?audience',import:'default'});
const wardrobe=['#53637d','#78948b','#92647d','#395863','#c19065','#99969b','#586985','#9d5352','#7a8281'];
const shaderHeader=`
uniform highp sampler2D audiencePoses;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec3 audienceFrames;
attribute vec4 audienceTint;
attribute float _fabric;
attribute float _appearance;
attribute vec4 audienceLook;
mat4 audienceBone(float joint,float frame){
  ivec2 a=ivec2(int(joint)*3,int(frame));
  return transpose(mat4(texelFetch(audiencePoses,a,0),texelFetch(audiencePoses,a+ivec2(1,0),0),
    texelFetch(audiencePoses,a+ivec2(2,0),0),vec4(0.,0.,0.,1.)));
}
mat4 audienceSkin(float frame){
  mat4 b=audienceBone(skinIndex.x,frame)*skinWeight.x;
  if(skinWeight.y>.0001)b+=audienceBone(skinIndex.y,frame)*skinWeight.y;
  if(skinWeight.z>.0001)b+=audienceBone(skinIndex.z,frame)*skinWeight.z;
  if(skinWeight.w>.0001)b+=audienceBone(skinIndex.w,frame)*skinWeight.w;
  return b;
}
`;

async function loadCast(packed){
  const compressed=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
  const decoded=gunzipSync(compressed);
  const gltf=await new GLTFLoader().parseAsync(decoded.buffer,''),config=gltf.parser.json.extras.audience;
  let body;gltf.scene.traverse(o=>{if(o.isSkinnedMesh)body=o;});
  const [binary,distant]=await Promise.all([gltf.parser.getDependency('bufferView',config.palette),gltf.parser.getDependency('accessor',config.distantIndices)]);
  const width=config.joints*3,data=new Uint16Array(binary);
  const palette=new T.DataTexture(data,width,data.length/(4*width),T.RGBAFormat,T.HalfFloatType);
  palette.needsUpdate=true;
  const mat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.86,metalness:0});
  mat.onBeforeCompile=program=>{
    program.uniforms.audiencePoses={value:palette};
    program.vertexShader=program.vertexShader.replace('#include <common>','#include <common>\n'+shaderHeader)
      .replace('#include <beginnormal_vertex>',`mat4 audienceTransform=audienceSkin(audienceFrames.x)*(1.-audienceFrames.z)+audienceSkin(audienceFrames.y)*audienceFrames.z;
        vec3 objectNormal=normalize(mat3(audienceTransform)*normal);`)
      .replace('#include <begin_vertex>','vec3 transformed=(audienceTransform*vec4(position,1.)).xyz;')
      .replace('#include <color_vertex>',`#include <color_vertex>
        float l=dot(vColor.rgb,vec3(.299,.587,.114));
        vColor.rgb=mix(vColor.rgb,audienceTint.rgb*(.27+l*1.3),_fabric*audienceTint.a);
        if(_appearance>.5 && _appearance<1.5)vColor.rgb*=audienceLook.x*vec3(1.,audienceLook.y,.92);
        if(_appearance>1.5)vColor.rgb=mix(vColor.rgb,vec3(audienceLook.z,audienceLook.z*.65,audienceLook.z*.47),audienceLook.w);`);
  };
  const geometries=[body.geometry,new T.BufferGeometry()];
  for(const [key,a] of Object.entries(body.geometry.attributes))geometries[1].setAttribute(key,a);
  geometries[1].setIndex(distant);body.material.dispose();
  return {geometries,mat,palette,clips:config.clips,performer:config.performer?gltf:null};
}

function seeded(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
function sample(clip,time,speed,phase){
  const [start,count,duration]=clip;
  const f=((time*speed/duration+phase)%1+1)%1*(count-1);
  return [start+Math.floor(f),start+Math.min(count-1,Math.floor(f)+1),f%1];
}
export async function createAudience(scene){
  const models=await Promise.all(Object.values(sources).map(loadCast));
  const random=seeded(84731),batches=[],pose=new T.Object3D(),color=new T.Color();
  // Leave a walkable aisle for the young performer and vary the gaps within each row.
  const casts=models.map(()=>[[],[]]);
  for(let row=0;row<10;row++){
    const lookOrder=models.map((_,i)=>i);
    for(let i=lookOrder.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[lookOrder[i],lookOrder[j]]=[lookOrder[j],lookOrder[i]];}
    for(let col=0;col<10;col++){
      const side=col<5?-1:1,offset=col<5?4-col:col-5;
      const doorway=row<2?.53:.32;
      const pair=Math.floor(offset/2),buddy=offset%2,cluster=Math.sin(row*2.01+pair*1.79+side);
      const x=side*(doorway+pair*2.81+buddy*(.82+.27*random())+cluster*.24+random()*.32);
      const z=3.6+row*1.89+cluster*.62+(random()-.5)*.87+buddy*.18;
      const model=lookOrder[col%lookOrder.length],lod=(row<4||offset===0||row>7&&offset<2)?0:1;
      const p={x,z,baseYaw:Math.PI+Math.atan(x/z)*.66+(random()-.5)*.73+side*(buddy?1:-1)*.17,
        scale:.85+random()*.20,width:.93+random()*.16,phase:random(),mood:random(),offset:random()*8,
        speed:.87+random()*.21,coat:Math.floor(random()*wardrobe.length),dye:random()<.27?0:.64+random()*.26,
        skin:.50+random()*.64,undertone:.88+random()*.15,hair:.035+random()**2*.29,hairMix:.16+random()*.49,
        name:'listen',from:0,since:-10,last:0};
      casts[model][lod].push(p);
    }
  }
  for(const [i,model] of models.entries())for(const [lod,group] of casts[i].entries()){
    if(!group.length)continue;
    const geometry=model.geometries[lod];
    const frames=new T.InstancedBufferAttribute(new Float32Array(group.length*3),3).setUsage(T.DynamicDrawUsage);
    const tint=new T.InstancedBufferAttribute(new Float32Array(group.length*4),4);
    const look=new T.InstancedBufferAttribute(new Float32Array(group.length*4),4);geometry.setAttribute('audienceLook',look);
    geometry.setAttribute('audienceFrames',frames);geometry.setAttribute('audienceTint',tint);
    const mesh=new T.InstancedMesh(geometry,model.mat,group.length);
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.userData.audience=true;mesh.name='Audience · '+i+' · '+lod;scene.add(mesh);
    group.forEach((p,k)=>{color.set(wardrobe[p.coat]);tint.setXYZW(k,color.r,color.g,color.b,p.dye);look.setXYZW(k,p.skin,p.undertone,p.hair,p.hairMix);});
    batches.push({model,mesh,frames,group});
  }
  // Broad front fill makes faces readable against the LED wall in the reverse angle.
  const house=new T.DirectionalLight(0xffe1c6,1.05);house.position.set(-3,6,-4);scene.add(house);
  const rim=new T.DirectionalLight(0x93b0ff,.72);rim.position.set(7,4,12);scene.add(rim);
  let lastTime=-1;
  return {
    update(s,opening,applause,welcome,gentle){
      const time=s.position.runSec,rewound=time<lastTime;
      if(!rewound && time===lastTime)return;
      lastTime=time;
      const kind=s.section.scene.kind,isShow=!opening?.enabled;
      const energy=kind==='finale'?.78:kind==='crowd'?.58:kind==='composer'?.43:kind==='classroom'?.27:.40;
      const path=kind==='crowd'?26*(1-s.sceneState.progress):-50;
      for(const {model,mesh,frames,group} of batches){
        group.forEach((p,k)=>{
          const cycle=(time+p.offset)%9;
          let action='listen';
          if(applause)action=p.mood<.64?'clap':p.mood<.87?'cheer':'wave';
          else if(welcome>.13 && p.mood<.87)action=p.mood<.52?'cheer':p.mood<.74?'wave':'clap';
          else if(!gentle){
            const atWing=opening?.enabled && opening.entrance?.curtainOpen>.7;
            if((isShow||atWing) && p.mood<energy+.12 && cycle<7.9)action='dance';
            else if(p.mood>.60 && cycle>2.4)action=p.mood>.86?'cheer':p.mood>.72?'wave':'clap';
            else if(p.mood<.25 && cycle<5)action='dance';
          }
          if(action!==p.name||rewound){p.from=p.last;p.since=rewound?-10:time;p.name=action;}
          const speed=p.speed*(gentle?.75:1)*(action==='dance'?(kind==='finale'?1.14:.94):1);
          const [a,b,f]=sample(model.clips[action],time,speed,p.phase);
          const blend=Math.min(1,(time-p.since)/.32);
          frames.setXYZ(k,blend<1?p.from:a,blend<1?a:b,blend<1?Math.max(blend,0):f);p.last=a;
          const response=Math.max(0,1-Math.abs(p.z-path)/3.1)*Math.min(1,Math.max(0,1.4-Math.abs(p.x)));
          pose.position.set(p.x+Math.sign(p.x)*response*.96,-.025,p.z);
          const groove=gentle?0:Math.sin(time*(2.4+p.speed)+p.phase*6.28)*.018;
          pose.rotation.set(0,p.baseYaw+Math.sign(p.x)*response*.48+groove,groove*.56);
          pose.scale.set(p.scale*p.width,p.scale,p.scale);pose.updateMatrix();mesh.setMatrixAt(k,pose.matrix);
        });
        frames.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true;
      }
    },
    dispose(){for(const m of models)m.palette.dispose();}
  };
}

import * as T from 'three';

// Shade the characters as painted shapes. The face and finger joints share the
// skin palette, while the outlines of brows, hair and clothing retain their UVs.
export function paintCharacter(scene, role = 'student'){
  let eyes;scene.traverse(o=>{if(o.isMesh&&o.material.name==='Eyes')eyes=o;});
  const bounds=eyes.geometry.boundingBox,mid=bounds.getCenter(new T.Vector3());
  const radius=(bounds.max.y-bounds.min.y)*.5;
  const eyeFrame=new T.Vector4(bounds.max.x-radius,mid.y,mid.z,radius);
  const isDJ = role === 'deejay';
  const waistY = isDJ ? 0.87 : 0.77;
  const painted=new Map();
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const old=mesh.material;
    if(painted.has(old)){mesh.material=painted.get(old);return;}
    const m=old.clone(),kind=m.name;
    const skin=kind==='Skin',eye=kind==='Eyes',hair=kind==='Hair'||kind==='ZimoHair';
    const outfit=kind==='Outfit',hood=kind==='ZimoHood',shoes=kind==='Shoes';
    const ink=kind==='Eyebrows'||kind==='Eyelashes';
    m.roughness=1;m.metalness=0;m.normalMap=null;
    if(skin||eye||hair||outfit||hood||shoes){m.map=null;m.color.set(0xffffff);}
    m.onBeforeCompile=shader=>{
      shader.uniforms.eyeFrame={value:eyeFrame};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 paperRest;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\npaperRest=position;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 paperRest;
        uniform vec4 eyeFrame;
        float dab(vec2 p,vec2 centre,vec2 size){vec2 d=(p-centre)/size;return exp(-1.8*dot(d,d));}
        float weave(vec3 p,float freq){return sin(p.x*freq+p.z*freq*.7)*cos(p.y*freq*1.15-p.x*freq*.4);}`);
      let pigment='';
      if(skin)pigment=`
        vec2 face=vec2((abs(paperRest.x)-eyeFrame.x)/eyeFrame.w,(paperRest.y-eyeFrame.y)/eyeFrame.w);
        float front=smoothstep(eyeFrame.z-.010,eyeFrame.z+.008,paperRest.z);
        vec3 peach=vec3(.81,.475,.335);
        float blush=dab(face,vec2(.62,-1.26),vec2(1.2,.77))*front;
        peach=mix(peach,vec3(.80,.322,.263),blush*.74);
        float lips=dab(vec2(paperRest.x/eyeFrame.w,face.y),vec2(0.,-3.24),vec2(1.37,.39))*front;
        peach=mix(peach,vec3(.51,.215,.191),lips*.91);
        float bridge=dab(vec2(paperRest.x/eyeFrame.w,face.y),vec2(0.,-.94),vec2(.52,1.1))*front;
        diffuseColor.rgb=peach+vec3(.078,.044,.025)*bridge;
      `;
      else if(eye)pigment=`
        vec2 iris=vec2((abs(paperRest.x)-eyeFrame.x)/eyeFrame.w,(paperRest.y-eyeFrame.y)/eyeFrame.w);
        float edge=length((iris-vec2(-.04,-.075))*vec2(1.,.85));
        vec3 irisColor=mix(vec3(.066,.045,.052),vec3(.18,.091,.056),smoothstep(.22,.64,edge));
        diffuseColor.rgb=mix(irisColor,vec3(.79,.68,.59),smoothstep(.52,.61,edge));
        diffuseColor.rgb+=vec3(.47,.39,.30)*dab(iris,vec2(-.14,.07),vec2(.10,.085));
      `;
      else if(hair)pigment=`
        float strand=.5+.5*sin(paperRest.x*95.+sin(paperRest.y*38.)*2.2+paperRest.z*45.);
        diffuseColor.rgb=mix(vec3(.018,.019,.025),vec3(.052,.055,.068),strand*.65);
      `;
      else if(ink)pigment='diffuseColor.rgb=vec3(.04,.032,.038);';
      else if(hood)pigment=`
        float grain=weave(paperRest,130.)*.007+weave(paperRest,42.)*.005;
        diffuseColor.rgb=vec3(.105,.114,.134)+grain;
      `;
      else if(shoes)pigment=`
        // All-black streetwear sneakers (matching Zimo's black AF1s)
        float sole=1.-smoothstep(.022,.034,paperRest.y);
        diffuseColor.rgb=mix(vec3(.026,.028,.034),vec3(.046,.049,.058),sole);
      `;
      else if(outfit)pigment=isDJ ? `
        // Onstage DJ streetwear: matte black stage jacket layered over grey hoodie + dark washed jeans
        float grain=weave(paperRest,140.)*.006+weave(paperRest,42.)*.004;
        float ax=abs(paperRest.x), isTop=max(smoothstep(${waistY.toFixed(2)}-.015,${waistY.toFixed(2)}+.015,paperRest.y),smoothstep(.24,.27,ax));
        float front=smoothstep(.02,.08,paperRest.z);
        vec3 jacket=vec3(.028,.032,.044)+grain;
        // Inner grey hoodie front strip + crisp cyan/silver DJ piping on sleeves & placket
        float innerHoodie=(1.-smoothstep(.045,.062,ax))*front*smoothstep(.90,.96,paperRest.y);
        float zipLine=(1.-smoothstep(.003,.007,abs(ax-.058)))*front*smoothstep(.90,.95,paperRest.y);
        float sleeveTrim=(1.-smoothstep(.004,.010,abs(paperRest.z-.01)))*smoothstep(.26,.34,ax);
        vec3 topCol=mix(jacket,vec3(.105,.114,.134)+grain,innerHoodie);
        topCol=mix(topCol,vec3(.24,.78,.78),clamp(zipLine*.75+sleeveTrim*.55,0.,1.));
        // Dark washed streetwear denim
        vec3 jeans=vec3(.044,.072,.122)+grain;
        float thighFade=smoothstep(-.01,.09,paperRest.z)*smoothstep(.30,.52,paperRest.y)*(1.-smoothstep(.70,.84,paperRest.y));
        jeans=mix(jeans,vec3(.095,.142,.215)+grain,thighFade*.65);
        diffuseColor.rgb=mix(jeans,topCol,isTop);
      ` : `
        // Young Zimo: washed charcoal-grey hoodie + relaxed faded vintage blue denim jeans
        float grain=weave(paperRest,135.)*.007+weave(paperRest,40.)*.005;
        float ax=abs(paperRest.x), isTop=max(smoothstep(${waistY.toFixed(2)}-.015,${waistY.toFixed(2)}+.015,paperRest.y),smoothstep(.21,.24,ax));
        float front=smoothstep(.02,.08,paperRest.z);
        vec3 hoodie=vec3(.105,.114,.134)+grain;
        float ribHem=1.-smoothstep(.775,.815,paperRest.y);
        float pocketBox=step(.82,paperRest.y)*step(paperRest.y,.96)*step(ax,.105)*front;
        hoodie=mix(hoodie,vec3(.056,.062,.078),clamp(ribHem*.55+pocketBox*.18,0.,1.));
        vec3 indigo=vec3(.068,.125,.215)+grain;
        float frontFade=smoothstep(-.01,.085,paperRest.z)*smoothstep(.24,.42,paperRest.y)*(1.-smoothstep(.60,.74,paperRest.y));
        vec3 jeans=mix(indigo,vec3(.165,.248,.348)+grain,frontFade*.72);
        diffuseColor.rgb=mix(jeans,hoodie,isTop);
      `;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+pigment);
      // Retain the scene's light direction with a soft, coloured shadow and two broad tones.
      const floor=skin?'vec3(.40,.30,.36)':eye?'vec3(.52,.46,.49)':'vec3(.23,.235,.31)';
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 lightRatio=outgoingLight/max(diffuseColor.rgb,vec3(.006));
        float value=dot(clamp(lightRatio,0.,2.),vec3(.30,.52,.18));
        float tone=smoothstep(.10,.52,value)*.37+smoothstep(.54,1.12,value)*.27;
        vec3 wash=mix(${floor},vec3(1.15,1.015,.94),tone);
        outgoingLight=diffuseColor.rgb*wash;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=> 'storybook-v3-'+role+'-'+kind;
    mesh.material=m;painted.set(old,m);
  });
  const head=scene.getObjectByName('Head');
  if(head)head.scale.set(1.105,1.072,1.065);
  for(const side of ['Left','Right']){const h=scene.getObjectByName(side+'Hand');if(h)h.scale.setScalar(.90);}
}

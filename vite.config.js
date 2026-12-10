import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {defineConfig} from 'vite';

// Keep the editable rigs and all keyframes in the source GLBs. Spectators in
// the game use the baked skeleton atlas, so the offline build only ships that.
function packedAudience(src){
  const length=src.readUInt32LE(12),doc=JSON.parse(src.toString('utf8',20,20+length)),bin=src.subarray(28+length);
  const sourceViews=doc.bufferViews,sourceAccess=doc.accessors;
  const views=[],access=[],offsets=new Map(),refs=new Map(),blobs=[];
  let size=0;
  function view(id){
    if(offsets.has(id))return offsets.get(id);
    const item=sourceViews[id],index=views.length,start=item.byteOffset||0;
    views.push({...item,byteOffset:size});offsets.set(id,index);
    const slice=bin.subarray(start,start+item.byteLength),pad=(4-slice.length%4)%4;
    blobs.push(slice,Buffer.alloc(pad));size+=slice.length+pad;return index;
  }
  function accessor(id){
    if(refs.has(id))return refs.get(id);
    const a=sourceAccess[id],index=access.length;
    refs.set(id,index);access.push({...a,bufferView:view(a.bufferView)});return index;
  }
  for(const m of doc.meshes)for(const p of m.primitives){
    p.indices=accessor(p.indices);
    for(const key of Object.keys(p.attributes))p.attributes[key]=accessor(p.attributes[key]);
  }
  for(const skin of doc.skins)skin.inverseBindMatrices=accessor(skin.inverseBindMatrices);
  const config=doc.extras.audience;
  config.palette=view(config.palette);config.distantIndices=accessor(config.distantIndices);
  if(config.performer){
    doc.animations=doc.animations.filter(a=>['walk','listen','wave'].includes(a.name));
    for(const animation of doc.animations)for(const sampler of animation.samplers){
      sampler.input=accessor(sampler.input);sampler.output=accessor(sampler.output);
    }
  }else delete doc.animations;
  doc.bufferViews=views;doc.accessors=access;doc.buffers=[{byteLength:size}];
  const js=Buffer.from(JSON.stringify(doc)),jsLen=Math.ceil(js.length/4)*4,out=Buffer.alloc(28+jsLen+size);
  out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(jsLen,12);out.write('JSON',16);
  out.fill(32,20,20+jsLen);js.copy(out,20);out.writeUInt32LE(size,20+jsLen);out.write('BIN\0',24+jsLen);Buffer.concat(blobs).copy(out,28+jsLen);
  return gzipSync(out,{level:9}).toString('base64');
}
export default defineConfig({plugins:[{
  name:'offline-concert-audience',enforce:'pre',
  async load(id){
    if(!id.endsWith('.glb?audience'))return null;
    const src=await readFile(id.slice(0,-'?audience'.length));
    return 'export default '+JSON.stringify(packedAudience(src));
  }
}]});

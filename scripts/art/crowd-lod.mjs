import {readFile,writeFile,readdir} from 'node:fs/promises';
import {MeshoptSimplifier} from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;
const dir=new URL('../../src/assets/audience/',import.meta.url);
for(const name of (await readdir(dir)).filter(n=>n.endsWith('.glb'))){
  const url=new URL(name,dir),src=await readFile(url),n=src.readUInt32LE(12);
  const doc=JSON.parse(src.toString('utf8',20,20+n)),bin=src.subarray(28+n);
  if(doc.extras.audience.distantIndices!==undefined)continue;
  const primitive=doc.meshes[0].primitives[0];
  function array(id,Type){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView],size=a.type==='VEC3'?3:1;
    return new Type(bin.buffer,bin.byteOffset+view.byteOffset+(a.byteOffset||0),a.count*size);
  }
  const ix=array(primitive.indices,Uint16Array),pos=array(primitive.attributes.POSITION,Float32Array);
  const [lod]=MeshoptSimplifier.simplifySloppy(new Uint32Array(ix),pos,3,null,Math.floor(ix.length*.31/3)*3,.07);
  const indices=new Uint16Array(lod),v=doc.bufferViews.length;
  doc.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:indices.byteLength});
  doc.extras.audience.distantIndices=doc.accessors.length;
  doc.accessors.push({bufferView:v,componentType:5123,count:lod.length,type:'SCALAR'});
  const packed=Buffer.alloc(bin.length+Math.ceil(indices.byteLength/4)*4);
  bin.copy(packed);Buffer.from(indices.buffer).copy(packed,bin.length);
  doc.buffers[0].byteLength=packed.length;
  const js=Buffer.from(JSON.stringify(doc)),jslen=Math.ceil(js.length/4)*4;
  const out=Buffer.alloc(28+jslen+packed.length);out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(jslen,12);out.write('JSON',16);out.fill(32,20,20+jslen);js.copy(out,20);
  out.writeUInt32LE(packed.length,20+jslen);out.write('BIN\0',24+jslen);packed.copy(out,28+jslen);
  await writeFile(url,out);console.log(name,ix.length/3,lod.length/3);
}

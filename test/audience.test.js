import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const dir=new URL('../src/assets/audience/',import.meta.url);
const actors=readdirSync(dir).filter(n=>n.endsWith('.glb')).map(name=>{
  const bytes=readFileSync(new URL(name,dir)),n=bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return {name,doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(28+n)};
});
test('each concert outfit carries an editable rig and a less costly distant silhouette',()=>{
  assert.ok(actors.length>=2);
  for(const {doc,name} of actors){
    const p=doc.meshes[0].primitives[0],a=doc.extras.audience;
    for(const attr of ['POSITION','COLOR_0','JOINTS_0','WEIGHTS_0','_FABRIC','_APPEARANCE'])
      assert.equal(doc.accessors[p.attributes[attr]].count,doc.accessors[p.attributes.POSITION].count,name+attr);
    assert.ok(doc.accessors[a.distantIndices].count<doc.accessors[p.indices].count*.55,name);
    assert.equal(doc.skins[0].joints.length,a.joints);
  }
});
test('every audience reaction has actual changing skeletal samples in its own atlas range',()=>{
  for(const {doc,bin,name} of actors){
    const a=doc.extras.audience,view=doc.bufferViews[a.palette],stride=a.joints*3*4*2;
    let end=0;
    for(const clip of ['listen','wave','dance','clap','cheer']){
      const [start,count,seconds]=a.clips[clip];
      assert.ok(doc.animations.some(c=>c.name===clip&&c.channels.length>0),name+clip);
      assert.equal(start,end);assert.ok(count>=12 && seconds>.5);
      const at=i=>bin.subarray(view.byteOffset+(start+i)*stride,view.byteOffset+(start+i+1)*stride);
      assert.notDeepEqual(at(0),at(Math.floor(count*.4)),name+clip);
      end=start+count;
    }
    assert.equal(end*stride,view.byteLength,name);
  }
});

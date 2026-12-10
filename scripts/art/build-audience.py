"""Convert the CC0 Quaternius casts and motions. See src/assets/audience/CREDITS.md.
Run with NumPy and SciPy, passing the cast directory, UAL1_Standard.glb and clapping and cheering GLBs.
"""
import json, struct, sys
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy.spatial.transform import Rotation, Slerp

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'src/assets/audience'
CAST = {'hoodie':'Male/Casual_Hoodie','denim':'Male/Casual_2','beach':'Male/Beach','leather':'Male/Punk',
        'suit':'Male/Suit','sweater':'Female/Casual','punk':'Female/Punk','evening':'Female/Formal','blazer':'Female/Suit'}
DIM = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
DTYPE = {5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}

class Rig:
    def __init__(self,path):
        buf=path.read_bytes(); size=struct.unpack_from('<I',buf,12)[0]
        self.doc=json.loads(buf[20:20+size]); self.buffer=buf[28+size:]
        self.nodes=self.doc['nodes']; self.names={n.get('name'):i for i,n in enumerate(self.nodes)}
        self.parent={j:i for i,n in enumerate(self.nodes) for j in n.get('children',[])}
        skin=self.doc['skins'][0]; self.joints=skin['joints']
        self.bind={n:np.linalg.inv(m.reshape(4,4).T) for n,m in zip(self.joints,self.read(skin['inverseBindMatrices']))}
    @lru_cache(maxsize=None)
    def read(self,i):
        a=self.doc['accessors'][i];v=self.doc['bufferViews'][a['bufferView']]
        dtype=np.dtype(DTYPE[a['componentType']]); channels=DIM[a['type']]
        offset=a.get('byteOffset',0)+v.get('byteOffset',0)
        row=v.get('byteStride',channels*dtype.itemsize)
        return np.ndarray((a['count'],channels),dtype,self.buffer,offset,(row,dtype.itemsize)).copy()
    def evaluate(self,clip,fps=24):
        a=next(a for a in self.doc['animations'] if a['name']==clip)
        duration=max(self.read(s['input'])[-1,0] for s in a['samplers'])
        times=np.linspace(0,duration,max(2,round(duration*fps)+1)); n=len(times)
        pose={}
        for c in a['channels']:
            target=c['target']; track=a['samplers'][c['sampler']]
            sample=self.read(track['input'])[:,0]; values=self.read(track['output'])
            t=np.clip(times,sample[0],sample[-1]); key=target['path']
            if len(sample)==1: v=np.tile(values[0],(n,1))
            elif key=='rotation': v=Slerp(sample,Rotation.from_quat(values))(t).as_quat()
            else: v=np.stack([np.interp(t,sample,col) for col in values.T],axis=1)
            pose[target['node'],key]=v
        @lru_cache(maxsize=None)
        def world(i):
            node=self.nodes[i];m=np.repeat(np.eye(4)[None],n,axis=0)
            for field,default in [('rotation',[0,0,0,1]),('scale',[1,1,1]),('translation',[0,0,0])]:
                v=pose.get((i,field),np.tile(node.get(field,default),(n,1)))
                if field=='rotation':m[:,:3,:3]=Rotation.from_quat(v).as_matrix()
                elif field=='scale':m[:,:3,:3]*=v[:,None,:]
                else:m[:,:3,3]=v
            return world(self.parent[i])@m if i in self.parent else m
        return times,{j:world(j) for j in self.joints}

def rot(m):
    # Remove unit conversion scales exported on some armatures.
    v=m[...,:3,:3];return v/np.linalg.norm(v,axis=-2,keepdims=True)

def sampled_palette(rig,source,clip,names):
    times,poses=source.evaluate(clip); frames=len(times)
    base=rig.bind; dest={}; source_axes=source.bind
    # Left/right in a T-pose fixes the facing direction across export conventions.
    source_left=source.names[names['UpperArm.L']]; source_right=source.names[names['UpperArm.R']]
    def yaw(a,b):
        v=a[:3,3]-b[:3,3];return np.arctan2(-v[2],v[0])
    alignment=Rotation.from_euler('y',yaw(base[rig.names['UpperArm.L']],base[rig.names['UpperArm.R']])-yaw(source_axes[source_left],source_axes[source_right])).as_matrix()
    inv_align=alignment.T
    def get(j):
        if j in dest:return dest[j]
        b=base[j]; name=rig.nodes[j]['name']; p=rig.parent.get(j);parent=get(p) if p in base else np.eye(4)
        local=np.linalg.inv(base[p])@b if p in base else b
        m=(parent@local)
        if m.ndim==2:m=np.repeat(m[None],frames,axis=0)
        src=source.names.get(names.get(name))
        if src is not None and src in poses:
            m[:,:3,:3]=alignment@rot(poses[src])@rot(source_axes[src]).T@inv_align@rot(b)
            # Feet in the modular rig are independent IK controls. Anchor their
            # translation to the deformed lower leg to keep the shoe attached.
            if name.startswith('Foot.'):
                lower=rig.names['LowerLeg.'+name[-1]];offset=np.linalg.inv(base[lower])@b
                m[:,:3,3]=(get(lower)@offset)[:,:3,3]
            if name=='Body':
                scale=(base[rig.names['Head']][1,3]-base[j][1,3])/(source_axes[source.names[names['Head']]][1,3]-source_axes[src][1,3])
                m[:,:3,3]=b[:3,3]+((poses[src][:,:3,3]-source_axes[src][:3,3])@inv_align)*scale
        dest[j]=m;return m
    return times,{j:get(j) for j in rig.joints}

def mapping(kind):
    names={'Head':'Head','Neck':'neck_01','Chest':'spine_03','Torso':'spine_02','Abdomen':'spine_01','Body':'pelvis'}
    for s in ['L','R']:
        for target,source in [('UpperLeg','thigh'),('LowerLeg','calf'),('Foot','foot'),('Shoulder','clavicle'),('UpperArm','upperarm'),('LowerArm','lowerarm'),('Wrist','hand')]:
            names[target+'.'+s]=source+'_'+s.lower()
    if kind=='clap':
        names.update({t:t for t in names if t not in ['Chest'] and not t.startswith('Wrist')})
        names['Chest']='Torso';names['Torso']='Abdomen'
        for s in ['L','R']: names['Wrist.'+s]='Palm.'+s
    if kind=='cheer':
        names={'Head':'head','Chest':'chest','Torso':'spine','Body':'hips'}
        for s in ['L','R']:
            for t,src in [('UpperLeg','upperleg'),('LowerLeg','lowerleg'),('Foot','foot'),('UpperArm','upperarm'),('LowerArm','lowerarm'),('Wrist','wrist')]:
                names[t+'.'+s]=src+'.'+s.lower()
    return names

def export(rig, name, outsourced):
    out=bytearray(); views=[]; access=[]
    def add(array,kind,comp=5126,normalized=False,minmax=False):
        array=np.asarray(array,dtype=DTYPE[comp]).reshape((-1,DIM[kind]))
        v=len(views); offset=len(out); data=array.tobytes();out.extend(data);out.extend(b'\0'*(-len(out)%4))
        views.append({'buffer':0,'byteOffset':offset,'byteLength':len(data)})
        a={'bufferView':v,'componentType':comp,'count':len(array),'type':kind}
        if minmax:a.update(min=array.min(axis=0).tolist(),max=array.max(axis=0).tolist())
        if normalized:a['normalized']=True
        access.append(a);return len(access)-1
    keys=['POSITION','NORMAL','JOINTS_0','WEIGHTS_0','COLOR_0','_FABRIC','_APPEARANCE']
    parts={k:[] for k in keys}; indices=[];count=0
    for node in rig.nodes:
        if 'mesh' not in node:continue
        region=node['name'].split('_')[-1]
        for prim in rig.doc['meshes'][node['mesh']]['primitives']:
            unique,ix=np.unique(rig.read(prim['indices']).ravel(),return_inverse=True)
            indices.append(ix+count);count+=len(unique)
            mat=rig.doc['materials'][prim['material']];color=mat['pbrMetallicRoughness']['baseColorFactor'][:3]
            swatch=mat['name'].lower()
            fabric=region=='Body' and not any(k in swatch for k in ['skin','gold','eye','hair','earring'])
            for k in keys[:4]:parts[k].append(rig.read(prim['attributes'][k])[unique])
            parts['COLOR_0'].append(np.tile(color,(len(unique),1)))
            parts['_FABRIC'].append(np.full(len(unique),1 if fabric else 0))
            role=1 if 'skin' in swatch else 2 if 'hair' in swatch or 'eyebrow' in swatch else 0
            parts['_APPEARANCE'].append(np.full(len(unique),role))
    attrs={k:add(np.concatenate(parts[k]),kind,comp,minmax=k=='POSITION') for k,kind,comp in zip(keys,['VEC3','VEC3','VEC4','VEC4','VEC3','SCALAR','SCALAR'],[5126,5126,5121,5126,5126,5126,5126])}
    ix=add(np.concatenate(indices),'SCALAR',5123)
    # Save a regular, editable GLB with the original rig. Store the shared
    # animation palette separately for all the on-screen copies of this model.
    remap={j:i for i,j in enumerate(rig.joints)}
    nodes=[]
    for j in rig.joints:
        n=rig.nodes[j];node={k:v for k,v in n.items() if k in ['name','scale','translation','rotation']}
        children=[remap[c] for c in n.get('children',[]) if c in remap]
        if children:node['children']=children
        nodes.append(node)
    mesh_node=len(nodes);nodes.append({'name':name,'mesh':0,'skin':0})
    roots=[remap[j] for j in rig.joints if rig.parent.get(j) not in remap]
    inverse=rig.read(rig.doc['skins'][0]['inverseBindMatrices'])
    skin={'inverseBindMatrices':add(inverse,'MAT4'),'joints':list(range(mesh_node))}
    animations=[];atlas=[];ranges={}
    motions=[('listen','Idle_Neutral'),('wave','Wave'),('dance','Dance_Loop'),('clap','Man_Clapping'),('cheer','Cheering')]
    if name=='hoodie': motions.append(('walk','Walk'))
    for label,recipe in motions:
        times,world=(rig.evaluate(recipe) if label in ['listen','wave','walk'] else sampled_palette(rig,outsourced[label],recipe,mapping(label)))
        start=len(atlas);frames=np.stack([world[j]@np.linalg.inv(rig.bind[j]) for j in rig.joints],axis=1)
        # 3 affine rows x 4 values, one RGBA texel per row.
        if label!='walk':
            atlas.extend(frames[:,:,:3,:])
            ranges[label]=[start,len(times),float(times[-1])]
        times_index=add(times,'SCALAR',minmax=True); channels=[];samplers=[]
        for j in rig.joints:
            parent=rig.parent.get(j);local=np.linalg.inv(world[parent])@world[j] if parent in world else world[j]
            quats=Rotation.from_matrix(rot(local)).as_quat()
            for frame in range(1,len(quats)):
                if np.dot(quats[frame-1],quats[frame])<0:quats[frame]*=-1
            for path,typ,vals,default in [('rotation','VEC4',quats,[0,0,0,1]),('translation','VEC3',local[:,:3,3],[0,0,0])]:
                if np.max(abs(vals-vals[0]))<1e-5 and np.min([np.max(abs(vals[0]-rig.nodes[j].get(path,default))),np.max(abs(vals[0]+rig.nodes[j].get(path,default))) if path=='rotation' else np.inf])<1e-4:continue
                chans={'input':times_index,'output':add(vals,typ)}
                channels.append({'sampler':len(samplers),'target':{'node':remap[j],'path':path}});samplers.append(chans)
        animations.append({'name':label,'channels':channels,'samplers':samplers})
    atlas_array=np.asarray(atlas,dtype='<f2')
    if not np.isfinite(atlas_array).all():raise ValueError('non-finite animation')
    atlas_view=len(views);raw=atlas_array.tobytes();views.append({'buffer':0,'byteOffset':len(out),'byteLength':len(raw)});out.extend(raw)
    doc={'asset':{'version':'2.0','generator':'Dream of a DJ audience preparation','copyright':'Quaternius CC0 1.0'},
         'extras':{'audience':{'palette':atlas_view,'clips':ranges,'joints':len(rig.joints),'performer':name=='hoodie'}},
         'scene':0,'scenes':[{'nodes':roots+[mesh_node]}],'nodes':nodes,'skins':[skin],'animations':animations,
         'meshes':[{'name':name,'primitives':[{'attributes':attrs,'indices':ix,'material':0}]}],
         'materials':[{'name':'Wardrobe','pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.88}}],
         'buffers':[{'byteLength':len(out)}],'bufferViews':views,'accessors':access}
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4);out.extend(b'\0'*(-len(out)%4))
    body=struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(out),b'BIN\0')+out
    (OUT/(name+'.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,len(body)+12)+body)
    print(name,count,sum(len(a) for a in indices)//3, len(body),{k:v[1] for k,v in ranges.items()})

if __name__=='__main__':
    source,dance,clap,cheer=map(Path,sys.argv[1:5]); OUT.mkdir(parents=True,exist_ok=True)
    motion={'dance':Rig(dance),'clap':Rig(clap),'cheer':Rig(cheer)}
    for name,path in CAST.items():export(Rig(source/(path+'.glb')),name,motion)

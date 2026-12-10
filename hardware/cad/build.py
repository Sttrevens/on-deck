import bpy, bmesh, os, math
from mathutils import Vector
O=os.path.dirname(os.path.abspath(__file__)); P=os.path.join(O,'打印件')
PEG_R=float(os.environ.get('ZIMO_PEG_DIAMETER','2.55'))/2 # cover and joining pegs
os.makedirs(P,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
s=bpy.context.scene; s.unit_settings.system='METRIC'; s.unit_settings.scale_length=.001

def mat(name,c,met=0):
 m=bpy.data.materials.new(name); m.diffuse_color=(*c,1); m.use_nodes=True
 b=m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=met; b.inputs['Roughness'].default_value=.4; return m
black=mat('01 graphite',(.055,.065,.075),.15); keymat=mat('02 key',(.14,.16,.17)); silver=mat('03 wheel',(.31,.33,.34),.3); white=mat('04 lettering',(.85,.86,.82)); orange=mat('05 accent',(.9,.22,.04)); floor=mat('floor',(.19,.20,.22))

def cube(n,center,dims,material=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=center); o=bpy.context.object;o.name=n;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if material:o.data.materials.append(material)
 return o

def cyl(n,xyz,r,d,material=None,verts=64):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=d,location=xyz);o=bpy.context.object;o.name=n
 if material:o.data.materials.append(material)
 return o

def joined(name,objs):
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();objs[0].name=name;return objs[0]

def boolean(target, tool, op):
 bpy.context.view_layer.objects.active=target
 m=target.modifiers.new(op,'BOOLEAN');m.operation=op;m.solver='EXACT';m.object=tool
 bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(tool,do_unlink=True)

def export(o,name):
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 bpy.ops.wm.stl_export(filepath=os.path.join(P,name+'.stl'),export_selected_objects=True,apply_modifiers=True,global_scale=1.0,ascii_format=False)

def label(name,bodytext,location,size,material,depth=.7):
 bpy.ops.object.text_add(location=location);o=bpy.context.object;o.name=name;o.data.body=bodytext;o.data.size=size;o.data.extrude=depth/2;o.data.align_x='CENTER';o.data.materials.append(material);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');return o

# Assembly coordinates: mm, x left/right, y front/back, z above desk.
X=[-241,-80.333333,80.333333,241];Y=[-136.4,60,136.4]; Z=44.2; xc,yc=151,-12
keyxy=[(x,y) for y in (6,-30,-66) for x in (-194,-158,-122)]
# Exact decorative positions carried over from v2; these are fixed display pieces.
decor_points=[(x,y) for x in (-30,0) for y in (80,56,32,8)]+[(-15,-94)]
def engrave_text(target,bodytext,x,y,size,depth=.65):
 tool=label('engraving tool',bodytext,(x,y,44.2-depth/2),size,black,depth+.3)
 boolean(target,tool,'DIFFERENCE')
def annulus(name,x,y,z,r,width,depth):
 ring=cyl(name,(x,y,z),r+width/2,depth,verts=128)
 boolean(ring,cyl('inner',(x,y,z),r-width/2,depth+1,verts=128),'DIFFERENCE')
 return ring

# Dimensions in the assembled orientation, with the face at z=44.2.
HOUSING_BOTTOM = 34.2
CLIP_Z = HOUSING_BOTTOM - 1.2
GROOVE_WIDTH = 1.7
TIP_Z = CLIP_Z - 4.8
FRAME_HOLE_R = 2.85
FRAME_POST_R = 1.75
FRAME_HEAD_R = 2.5

def cone(name, x, y, bottom, top, r_bottom, r_top):
 bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r_bottom, radius2=r_top,
                                 depth=top-bottom, location=(x,y,(bottom+top)/2))
 obj=bpy.context.object
 obj.name=name
 return obj

# Female cone expands in assembly Z. Face-down printing builds it inward at
# 0.89 mm per millimetre of rise, without the previous horizontal seat ledge.
SEAT_LOW, SEAT_HIGH = 34.0, 41.7
SEAT_LOW_R, SEAT_HIGH_R = 4.3, 11.12

def seat_radius(z):
 return SEAT_LOW_R + (SEAT_HIGH_R-SEAT_LOW_R)*(z-SEAT_LOW)/(SEAT_HIGH-SEAT_LOW)

def turned_solid(name,x,y,profile):
 # Shared vertices at the transition eliminate coincident faces between bands.
 count=96
 vertices=[(x+r*math.cos(2*math.pi*(i+.23)/count),y+r*math.sin(2*math.pi*(i+.23)/count),z)
           for z,r in profile for i in range(count)]
 faces=[tuple(reversed(range(count)))]
 for band in range(len(profile)-1):
  lower=band*count;upper=lower+count
  for i in range(count):
   j=(i+1)%count
   faces.append((lower+i,lower+j,upper+j,upper+i))
 faces.append(tuple(range(len(vertices)-count,len(vertices))))
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.update()
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 return obj

def bore_wheel_seat(obj):
 cutter=turned_solid('tapered sleeve cavity',xc,yc,[(SEAT_LOW,SEAT_LOW_R),
                     (SEAT_HIGH,SEAT_HIGH_R),(45.2,SEAT_HIGH_R)])
 boolean(obj,cutter,'DIFFERENCE')

def sleeve():
 low,high=35.4,41.55
 # Nominal radial take-up on the taper is 0.04 mm.
 outer=seat_radius(high)-.04
 profile=[(low,seat_radius(low)-.04),(high,outer),(44.2,outer)]
 part=turned_solid('PRINT | plastic bushing',xc,yc,profile)
 boolean(part,cyl('bushing bore',(xc,yc,40),4.15,13,verts=96),'DIFFERENCE')
 part.data.materials.append(black)
 return part

def shell_boss(x,y):
 # The narrow trunk starts on the face. In the print direction the foot
 # grows by less than one millimetre in radius per millimetre of height.
 boss=cyl('connector foot',(x,y,7.5),6,15)
 boolean(boss,cone('taper to trunk',x,y,14.9,18.1,6,3.2),'UNION')
 boolean(boss,cyl('trunk to inner face',(x,y,29.85),3.2,23.9),'UNION')
 return boss

def carrier_post(x,y):
 post=cyl('carrier seat',(x,y,38.0),3.25,7.6)
 boolean(post,cyl('keeper neck',(x,y,32.65),FRAME_POST_R,3.8),'UNION')
 boolean(post,cone('keeper head',x,y,29.6,31.0,2.0,FRAME_HEAD_R),'UNION')
 return post

def fork_profile(name, x, y, z, width, seat_r, throat, mouth, front, back, thickness):
 # One open fork, with a flared entry and a short detent before the round seat.
 half=width/2
 outline=[(-half,-front),(-mouth/2,-front),(-throat/2,-front*.68),(-seat_r,-front*.40)]
 for i in range(33):
  angle=math.pi*(1-i/32)
  outline.append((seat_r*math.cos(angle),seat_r*math.sin(angle)))
 outline += [(seat_r,-front*.40),(throat/2,-front*.68),(mouth/2,-front),
             (half,-front),(half,back),(-half,back)]
 n=len(outline)
 vertices=[(x+a,y+b,z+c) for c in (-thickness/2,thickness/2) for a,b in outline]
 faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
 faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.update()
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 obj.data.materials.append(keymat)
 return obj

def carrier_lock(x,y):
 lock=fork_profile('PRINT | spring keeper',x-14,y,32.0,7.0,1.97,3.12,4.8,6.2,14.8,1.6)
 other=fork_profile('second fork',x+14,y,32.0,7.0,1.97,3.12,4.8,6.2,14.8,1.6)
 bar=cube('crossbar',(x,y+14.25,32.0),(33.6,2.7,1.6),keymat)
 boolean(lock,bar,'UNION');boolean(lock,other,'UNION')
 return lock

def spindle(platter,magnet_pocket=False):
 # The small integral thrust collar bears on the sleeve. The disc clears
 # the larger fixed retaining ring by 0.6 mm in its resting position.
 upper=47.3
 boolean(platter,cyl('spindle',(xc,yc,(TIP_Z+upper)/2),4,upper-TIP_Z),'UNION')
 boolean(platter,cyl('thrust collar',(xc,yc,45.8),6.0,3.2),'UNION')
 if magnet_pocket:
  boolean(platter,cyl('magnet pocket',(xc,yc,TIP_Z+.9),3.05,2.2),'DIFFERENCE')
 groove=cyl('shaft groove',(xc,yc,CLIP_Z),4.4,GROOVE_WIDTH)
 boolean(groove,cyl('groove bore',(xc,yc,CLIP_Z),3.2,GROOVE_WIDTH+1),'DIFFERENCE')
 boolean(platter,groove,'DIFFERENCE')

alltiles=[];bottoms=[];links=[]
for iy in range(2):
 for ix in range(3):
  x0,x1=X[ix],X[ix+1];y0,y1=Y[iy],Y[iy+1];mx=(x0+x1)/2;my=(y0+y1)/2
  tile=cube('SHELL %d-%d'%(iy+1,ix+1),(mx,my,Z/2),(x1-x0,y1-y0,Z),black)
  boolean(tile,cube('interior',(mx,my,20.1),(x1-x0-6,y1-y0-6,42.2)),'DIFFERENCE')
  cutters=[]
  # Wire passages through internal partition walls, above the lower rim.
  if ix>0:cutters.append(cube('wire x',(x0,my,19),(8,25,15)))
  if ix<2:cutters.append(cube('wire x',(x1,my,19),(8,25,15)))
  if iy==0:cutters.append(cube('wire y',(mx,y1,19),(25,8,15)))
  if iy==1:cutters.append(cube('wire y',(mx,y0,19),(25,8,15)))
  if (ix,iy)==(0,0):
   for x,y in keyxy:cutters.append(cube('20mm button hole',(x,y,42.7),(20.1,20.1,6)))
  # Rear passage, micro-USB end inserted from outside, tied inside for strain relief.
  if (ix,iy)==(1,1):cutters.append(cube('USB cable opening',(mx,y1-1,25),(13,10,8)))
  boolean(tile,joined('cavity cutters',cutters),'DIFFERENCE')
  corners=[(x,y) for x in (x0+8,x1-8) for y in (y0+8,y1-8)]
  edgepts=[]
  if ix>0:edgepts.append((x0+8,my))
  if ix<2:edgepts.append((x1-8,my))
  if iy==0:edgepts.append((mx,y1-8))
  if iy==1:edgepts.append((mx,y0+8))
  adds=[shell_boss(x,y) for x,y in corners+edgepts]
  if (ix,iy)==(0,0):
   # Nine pairs of supports for removable printed spring carriers.
   adds += [carrier_post(x+dx,y) for x,y in keyxy for dx in (-14,14)]
  if (ix,iy)==(2,0):
   # Ring and four solid posts form a single bearing/sensor support with the shell.
   adds.append(cyl('bearing housing',(xc,yc,39.2),17.5,10))
   for dx in (-18,18):
    for dy in (-15,15):adds.append(cyl('sensor pillar',(xc+dx,yc+dy,(26.4+42.0)/2),4.2,42.0-26.4))
  boolean(tile,joined('mount posts',adds),'UNION')
  drills=[cyl('pilot',(x,y,6),1.3,12.5) for x,y in corners+edgepts]
  # Restore each decorative pilot through any underlying connector trunk.
  drills += [cyl('decor clearance',(x,y,41.9),1.35,5.4,verts=48) for x,y in decor_points
             if x0+3<x<x1-3 and y0+3<y<y1-3]
  if (ix,iy)==(2,0):
   bore_wheel_seat(tile)
   for dx in (-14,14): drills.append(cyl('retainer pilot',(xc+dx,yc,40.7),1.5,7.2))
   for dx in (-18,18):
    for dy in (-15,15):drills.append(cyl('sensor pilot',(xc+dx,yc+dy,30.5),1.25,8.4))
  boolean(tile,joined('drills',drills),'DIFFERENCE')
  # All lettering and dial markings below are actual recessed geometry in the STL.
  text_specs=[]
  if (ix,iy)==(0,1):text_specs=[('ZIMO',-172,109,9),('DREAM OF A DJ',-172,95,5.3)]
  if (ix,iy)==(0,0):text_specs=[('PERFORMANCE',-158,36,5.5),('MEMORY / 01 - 09',-158,-102,5.0)]
  if (ix,iy)==(1,1):text_specs=[('MIX',-15,107,7.0),('HI',-53,78,5.2)]
  if (ix,iy)==(1,0):text_specs=[('MID',-53,54,5.2),('LOW',-53,30,5.2),('FX',-53,6,5.2),('MIX LEVEL',-15,-110,5.2)]
  if (ix,iy)==(2,1):text_specs=[('STAGE',151,105,7.0)]
  if (ix,iy)==(2,0):text_specs=[('TURN / LEFT - RIGHT',151,-98,5.2)]
  for value,x,y,sz in text_specs:engrave_text(tile,value,x,y,sz)
  if (ix,iy)==(1,0):
   # A shallow fader line with separately printed, fixed fader cap.
   boolean(tile,cube('engrave fader line',(-15,-94,44.0),(55,1.2,1.0)),'DIFFERENCE')
  if (ix,iy)==(2,0):
   # The two concentric case rings fit inside the original split panel.
   for r in (63.5,66.0):boolean(tile,annulus('case ring',xc,yc,44.0,r,1.0,1.0),'DIFFERENCE')
  export(tile,f'{iy*3+ix+1:02d}_机身_{iy+1}-{ix+1}');alltiles.append(tile)
  # Covers are printed separately and removed independently for wiring/service.
  cover=cube('COVER %d-%d'%(iy+1,ix+1),(mx,my,-1),(x1-x0-.4,y1-y0-.4,2),black)
  holes=[cyl('cover hole',(x,y,-1),1.7,4) for x,y in edgepts]
  boolean(cover,joined('cover holes',holes),'DIFFERENCE')
  # Integrated upright press-fit pegs: print cover with exterior face down.
  boolean(cover,joined('cover pegs',[cyl('peg',(x,y,4.7),PEG_R,9.8) for x,y in corners]),'UNION')
  export(cover,f'{iy*3+ix+7:02d}_底盖_{iy+1}-{ix+1}');bottoms.append(cover)
# Joining straps sit under 2mm covers, with two M3 screws into edge bosses.
def make_link(n,a,b):
 (x1,y1),(x2,y2)=a,b; mx=(x1+x2)/2;my=(y1+y2)/2
 o=cube('LINK '+n,(mx,my,-3.5),(abs(x2-x1)+12,abs(y2-y1)+12,3),black)
 # Two-stage peg: broad collar through cover, narrower peg into body pilot.
 boolean(o,joined('collars',[cyl('collar',(x,y,-1.05),1.55,2.1) for x,y in (a,b)]),'UNION')
 boolean(o,joined('link pegs',[cyl('peg',(x,y,4.75),PEG_R,9.7) for x,y in (a,b)]),'UNION')
 export(o,'13_连接片_'+n);return o
for iy in range(2):
 my=(Y[iy]+Y[iy+1])/2
 for ix in (1,2): links.append(make_link(f'X{iy+1}{ix}',(X[ix]-8,my),(X[ix]+8,my)))
for ix in range(3):
 mx=(X[ix]+X[ix+1])/2; links.append(make_link(f'Y{ix+1}',(mx,Y[1]-8),(mx,Y[1]+8)))
# Spindle and platter; 608 bearing is retained by a screwed outer-race plate.
# A 6.1 mm diameter magnet recess opens at the shaft bottom.
wheel=cyl('WHEEL + SHAFT',(xc,yc,50.7),60,7,silver,128)
spindle(wheel,magnet_pocket=True)
# Remove microscopic artifacts left where circular boolean surfaces meet.
bm=bmesh.new();bm.from_mesh(wheel.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=0.0001)
bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=0.0001)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(wheel.data);bm.free();wheel.data.update()
# Former preview-only jog rings are now shallow printable recesses, preserving the shaft below.
for r in (13.0,16.0,45.0,54.0):
 boolean(wheel,annulus('jog groove',xc,yc,54.0,r,1.0,1.0),'DIFFERENCE')
# Twenty-four short radial markings around the rim, also cut into the face.
ticks=[]
for i in range(24):
 a=2*math.pi*i/24
 t=cube('rim marker',(xc+57*math.cos(a),yc+57*math.sin(a),54.0),(3.0,1.0,1.0));t.rotation_euler[2]=a;ticks.append(t)
boolean(wheel,joined('rim markers',ticks),'DIFFERENCE')
# Clean numerical artifacts from coincident boolean boundaries.
bm=bmesh.new();bm.from_mesh(wheel.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.0001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(wheel.data);bm.free();wheel.data.update()
export(wheel,'14_带真实刻纹的转盘')
clip=fork_profile('WHEEL RETAINING CLIP',xc,yc,CLIP_Z,11.8,3.43,6.0,7.6,7.2,5.6,1.2)
export(clip,'21_转盘轴卡扣')
# Fixed bearing retainer ring, counterbored for two low-profile M2.5 screws.
retainer=cyl('BEARING RETAINER',(xc,yc,45.4),17.2,2.4,black)
boolean(retainer,cyl('rotating race clearance',(xc,yc,45.4),9.5,4),'DIFFERENCE')
for dx in (-14,14):
 boolean(retainer,cyl('retainer through',(xc+dx,yc,45.4),1.65,4),'DIFFERENCE')
 boolean(retainer,cyl('retainer counterbore',(xc+dx,yc,45.8),2.65,1.8),'DIFFERENCE')
export(retainer,'23_轴承压圈')
# Board mounting plate: Adafruit 6357 PCB has 20.32 x 12.7 mm holes and centered sensor.
tray=cube('SENSOR TRAY',(xc,yc,24.9),(44,38,3),black)
tray_holes=[cyl('PCB M2.5',(xc+dx,yc+dy,24.9),1.4,5) for dx in (-10.16,10.16) for dy in (-6.35,6.35)]
tray_holes += [cyl('support M3',(xc+dx,yc+dy,24.9),1.7,5) for dx in (-18,18) for dy in (-15,15)]
boolean(tray,joined('tray holes',tray_holes),'DIFFERENCE');export(tray,'15_磁传感器安装板')
# Controller cradle: zip tie retention with center channel, separate to mount with foam tape.
cradle=cube('PICO CRADLE',(-25,97,30),(56,26,3),black)
slots=[cube('tie slot',(-25+dx,97+dy,30),(4,3.4,5)) for dx in (-17,17) for dy in (-10,10)]
boolean(cradle,joined('slots',slots),'DIFFERENCE');export(cradle,'16_Pico扎带底座')
# Optional labels are actual raised geometry, made as face-up separate plaques for clean two-color printing.
def plaque(txt,filename,cx,cy,width,fontsize):
 plaque=cube('LABEL base '+txt,(cx,cy,44.8),(width,14,1.2),black)
 # Text bottoms intersect the base by 0.15 mm and are fused into the plaque.
 letters=label('LABEL text '+txt,txt,(cx,cy-3.2,45.65),fontsize,white,.8)
 boolean(plaque,letters,'UNION');export(plaque,filename)
plaque('ZIMO','17_可选浮雕字牌_ZIMO',-172,110,56,8)
bpy.data.objects.remove(bpy.data.objects['LABEL base ZIMO'],do_unlink=True)
plaque('DREAM OF A DJ','18_可选浮雕字牌_DREAM',-172,-113,108,6)
bpy.data.objects.remove(bpy.data.objects['LABEL base DREAM OF A DJ'],do_unlink=True)
# Print-fit coupons: one button, one bearing and one spindle gauge.
coupon=cube('FIT TEST button',(0,0,1.5),(38,38,3),black)
boolean(coupon,cube('square',(0,0,1.5),(20.1,20.1,5)),'DIFFERENCE');export(coupon,'19_先打印_按键开孔测试');bpy.data.objects.remove(coupon,do_unlink=True)
coupon=cube('FIT TEST bearing',(0,0,2.5),(36,36,5),black)
boolean(coupon,cyl('bearing hole',(0,0,2.5),11.1,7),'DIFFERENCE');export(coupon,'20_先打印_轴承开孔测试');bpy.data.objects.remove(coupon,do_unlink=True)
peg=cyl('FIT TEST spindle',(0,0,6),4,12,black)
export(peg,'22_先打印_转轴试配');bpy.data.objects.remove(peg,do_unlink=True)
# Separate mechanical buttons, flexure carriers and retaining clips.
def key_cap(x,y,n):
 cap=cube('PRINT | key '+str(n),(x,y,48.0),(28,28,3),keymat)
 guide=cube('guide',(x,y,42.3),(19.2,19.2,8.6))
 boolean(cap,guide,'UNION')
 # Off-centre pusher contacts the free end of the cantilever spring.
 # Three overlapping cylinders form the pusher and its narrow retaining groove.
 boolean(cap,cyl('upper pusher',(x,y-7,37.9),2.4,.6,verts=48),'UNION')
 boolean(cap,cyl('narrow groove',(x,y-7,37.0),1.7,1.3,verts=48),'UNION')
 boolean(cap,cyl('lower pusher',(x,y-7,35.4),2.4,2.1,verts=48),'UNION')
 return cap

def spring_carrier(x,y,n):
 plate=cube('PRINT | spring '+str(n),(x,y,33.6),(35.3,32,1.2),black)
 # U-cut leaves a 10.4 mm wide, 24 mm long cantilever anchored at back.
 for dx in (-5.8,5.8):boolean(plate,cube('side slit',(x+dx,y+.7,33.6),(1.2,24.0,3)),'DIFFERENCE')
 boolean(plate,cube('end slit',(x,y-11.3,33.6),(12.8,1.2,3)),'DIFFERENCE')
 boolean(plate,joined('stud holes',[cyl('hole',(x+dx,y,33.6),FRAME_HOLE_R,4) for dx in (-14,14)]),'DIFFERENCE')
 return plate

def key_clip(x,y,n):
 clip=cyl('PRINT | key clip '+str(n),(x,y-7,37.0),4.2,1.0,black,verts=64)
 boolean(clip,cyl('bore',(x,y-7,37.0),1.8,3,verts=64),'DIFFERENCE')
 boolean(clip,cube('slit',(x+3.5,y-7,37),(5,2.3,3)),'DIFFERENCE')
 return clip
for i,(x,y) in enumerate(keyxy):
 cap=key_cap(x,y,i+1);spring=spring_carrier(x,y,i+1);kclip=key_clip(x,y,i+1)
 keeper=carrier_lock(x,y)
 if i==0:
  export(keeper,'37_弹片双叉锁片_打印9个')
  export(cap,'25_按键帽_打印9个');export(spring,'26_按键弹片支架_打印9个');export(kclip,'27_按键防脱卡扣_打印9个')
bush=sleeve()
export(bush,'28_转盘塑料衬套_打印1个')
# Printed pins replace the two screws retaining the bushing pressure ring.
pin=cyl('PRINT | wheel push pin',(xc-14,yc,41.85),1.5,6.3,keymat,verts=48)
head=cyl('pin head',(xc-14,yc,45.65),2.45,1.5,verts=48)
boolean(pin,head,'UNION');export(pin,'29_转盘压圈销_打印2个')
# Reuse the exact eight original v2 decorative knobs and fader; only add small mounting pegs.
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.stl_import(filepath=os.path.join(O,'旧版装饰原件.stl'))
orig=bpy.context.selected_objects[0];bpy.context.view_layer.objects.active=orig
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='LOOSE');bpy.ops.object.mode_set(mode='OBJECT')
decors=list(bpy.context.selected_objects)
for ob in decors:
 ob.data.materials.clear();ob.data.materials.append(keymat)
 pts=[ob.matrix_world @ Vector(v) for v in ob.bound_box]
 cx=(min(v.x for v in pts)+max(v.x for v in pts))/2;cy=(min(v.y for v in pts)+max(v.y for v in pts))/2
 top=max(v.z for v in pts);is_knob=top>55
 # Small fixed peg fits the 2.7 mm surface pilot; slight print clearance is intentional.
 boolean(ob,cyl('decor mounting peg',(cx,cy,41.85),1.25,4.9,verts=48),'UNION')
 if is_knob:
  boolean(ob,cube('knob marker',(cx,cy+2.3,59.0),(1.0,3.0,.8)),'DIFFERENCE')
  ob.name='PRINT | restored static knob'
 else:ob.name='PRINT | restored static fader'
 # Same geometry for each knob: export one and specify quantity eight.
 if is_knob and not any(x.name=='PRINT | exported knob marker' for x in bpy.data.objects):
  export(ob,'34_旧版装饰旋钮_打印8个')
  marker=bpy.data.objects.new('PRINT | exported knob marker',None);bpy.context.collection.objects.link(marker);marker.hide_render=True
 if not is_knob:export(ob,'35_旧版装饰推块_打印1个')

# An isolated small panel with exactly the shell opening and support dimensions.
tx,ty=-194,6
jig=cube('TEST | button panel',(tx,ty,42.7),(40,44,3),black)
boolean(jig,cube('button cutout',(tx,ty,42.7),(20.1,20.1,5)),'DIFFERENCE')
boolean(jig,joined('headed posts',[carrier_post(tx+dx,ty) for dx in (-14,14)]),'UNION')
export(jig,'30_先试打_按键小测试座');bpy.data.objects.remove(jig,do_unlink=True)
# Smaller wheel for classroom fit tests; spindle and groove match the full platter.
testwheel=cyl('TEST | small wheel',(xc,yc,49.2),18,4,silver,verts=96)
spindle(testwheel)
bm=bmesh.new();bm.from_mesh(testwheel.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.0001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(testwheel.data);bm.free();testwheel.data.update()
export(testwheel,'31_先试打_小转盘');bpy.data.objects.remove(testwheel,do_unlink=True)
# Compact wheel mounting sample reproduces the panel, seat, pilot holes and support ring.
jig2=cube('TEST | wheel panel',(xc,yc,42.7),(44,44,3),black)
boolean(jig2,cyl('housing',(xc,yc,39.2),17.5,10,verts=96),'UNION')
bore_wheel_seat(jig2)
for dx in (-14,14):boolean(jig2,cyl('pin pilot',(xc+dx,yc,40.7),1.5,7.2,verts=48),'DIFFERENCE')
export(jig2,'32_先试打_转盘小测试座');bpy.data.objects.remove(jig2,do_unlink=True)


for o in bpy.context.selected_objects:o.select_set(False)
# Hide covers/straps from top presentation; they remain in the source and STLs.
# Covers are below the enclosure, so they do not interfere with the design view.
cube('BACKDROP',(0,0,-8),(1600,1200,2),floor)
def area(loc,energy,size):
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=size;o.rotation_euler=(Vector((0,0,20))-o.location).to_track_quat('-Z','Y').to_euler()
area((-200,-100,300),3500000,350);area((250,-50,240),2600000,320);area((30,250,300),4000000,300)
bpy.ops.object.camera_add(location=(535,-640,500));cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,20))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.clip_end=4000;cam.data.ortho_scale=625;s.camera=cam
s.render.engine='CYCLES';s.cycles.samples=8;s.render.resolution_x=1200;s.render.resolution_y=825;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.filepath=os.path.join(O,'课堂打印包/整体预览.png');bpy.context.preferences.filepaths.save_version=0; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(O,'Zimo_DJ_v4.2_打印修复.blend'))
if os.environ.get('ZIMO_RENDER') == '1': bpy.ops.render.render(write_still=True)

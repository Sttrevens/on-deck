"""Bake the two classroom studies into deterministic graphite textures.

Needs Pillow, NumPy, and ReportLab. All contours are editable in classroom-geometry.mjs.
Run from any directory with python scripts/art/classroom-pencil.py.
"""
from pathlib import Path
from xml.etree import ElementTree as ET
import json
import math
import re
import subprocess
import zlib

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter
from reportlab.graphics.svgpath import SvgPath

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'src/assets/classroom'
SCALE = 2
W, H = 840 * SCALE, 600 * SCALE


def contours(d, transform):
    """Convert the authored curves to polylines, preserving each separate pencil gesture."""
    raw = SvgPath(d)
    coords = iter(zip(raw.points[::2], raw.points[1::2]))
    paths, points = [], []
    for op in raw.operators:
        if op == 0:
            if len(points) > 1:
                paths.append(points)
            points = [np.array(next(coords))]
        elif op == 1:
            points.append(np.array(next(coords)))
        elif op == 2:
            a = points[-1]
            b, c, end = (np.array(next(coords)) for _ in range(3))
            approx = np.linalg.norm(b-a) + np.linalg.norm(c-b) + np.linalg.norm(end-c)
            for t in np.linspace(0, 1, max(4, math.ceil(approx/3)))[1:]:
                points.append((1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*end)
        elif op == 3:
            points.append(points[0])
    if len(points) > 1:
        paths.append(points)
    result = []
    for path in paths:
        p = np.array(path)
        result.append(p @ transform[:2,:2].T + transform[:2,2])
    return result


def affine(value):
    matrix = np.eye(3)
    for kind,args in re.findall(r'(translate|rotate|scale)\(([^)]*)\)',value):
        a=list(map(float,re.findall(r'[-+]?(?:\d*\.)?\d+', args)))
        t=np.eye(3)
        if kind=='translate':
            t[:2,2]=[a[0],a[1] if len(a)>1 else 0]
        elif kind=='scale':
            t[0,0],t[1,1]=a[0],a[-1]
        else:
            theta=math.radians(a[0]); c,s=math.cos(theta),math.sin(theta)
            t[:2,:2]=[[c,-s],[s,c]]
            origin=np.array(a[1:3] or [0,0]); t[:2,2]=origin-t[:2,:2]@origin
        matrix=matrix@t
    return matrix


def pigment(color):
    rgb = ImageColor.getrgb(color)
    return 255 - (.28*rgb[0] + .60*rgb[1] + .12*rgb[2])


def pencil(canvas, points, width, darkness, rng, searching=True):
    diff=np.diff(points,axis=0)
    cumulative=np.r_[0,np.cumsum(np.linalg.norm(diff,axis=1))]
    length=cumulative[-1]
    if length < .65:
        return
    dist=np.linspace(0,length,max(3,math.ceil(length/2.45)+1))
    xy=np.stack([np.interp(dist,cumulative,points[:,i]) for i in (0,1)],axis=1)
    tangent=np.gradient(xy,axis=0)
    norm=tangent/np.maximum(1e-5,np.linalg.norm(tangent,axis=1))[:,None]
    n=norm[:,::-1]*[-1,1]
    def bumps(period, spread):
        grid=np.arange(0,length+period,period)
        return np.interp(dist,grid,rng.normal(0,spread,len(grid)))
    shift=bumps(19,.77)+bumps(5,.26)
    xy+=n*shift[:,None]
    pressure=np.clip(.98 + bumps(48,.24) + bumps(11,.11),.32,1.5)
    taper=np.clip(np.minimum(dist+1.0,length-dist+1.25)/max(3.2,min(12,length*.14)),.23,1)
    pressure*=.40+.60*taper
    draw=ImageDraw.Draw(canvas)
    # A partial finding line sits beside a few long edges. The definitive line changes
    # pressure independently; textures on the marks are applied after the page is complete.
    if searching and length>37 and rng.random()<.61:
        lo=rng.uniform(-.1,.40)*length; hi=rng.uniform(.60,1.16)*length
        offset=rng.choice([-1,1])*(1.5+bumps(31,.75))
        trial=(xy+n*offset[:,None])[(dist>=lo)&(dist<=hi)]*SCALE
        if len(trial)>1:
            draw.line([tuple(p) for p in trial],fill=round(darkness*.34),width=max(1,round(width*.6*SCALE)),joint='curve')
    half=width*.58*pressure
    left=(xy+n*half[:,None])*SCALE
    right=(xy-n*half[:,None])*SCALE
    # Overlapping sections keep the graphite continuous as its density changes.
    values=np.clip(darkness*(.75+.22*pressure+bumps(19,.12)),10,238).astype(int)
    for i in range(len(xy)-1):
        draw.polygon([tuple(left[i]),tuple(left[i+1]),tuple(right[i+1]),tuple(right[i])],fill=int(values[i]))


def tone_area(canvas, paths, fill, rng):
    mask=Image.new('L',(W,H)); md=ImageDraw.Draw(mask)
    for p in paths:
        if len(p)>2: md.polygon([tuple(q) for q in p*SCALE],fill=255)
    bbox=mask.getbbox()
    if not bbox: return
    base=pigment(fill)
    # Paper-coloured enclosed regions occlude the wall or desk drawn underneath.
    if fill=='#f5f2e8':
        canvas.paste(0,(0,0,W,H),mask)
        return
    patch=Image.new('L',(W,H),round(max(1,base-12)*(.52 if base>70 else .68)))
    if base>70:
        x0,y0,x1,y1=(j/SCALE for j in bbox)
        h=y1-y0; w=x1-x0
        # Graphite laid in a fan follows the crown instead of filling hair with flat ink.
        for group in range(2):
            slant=rng.uniform(-.55,.25)
            for x in np.arange(x0-.8*h,x1+.8*h,2.8 if group==0 else 6.8):
                y=y0+rng.uniform(-.28,.27)*h
                dy=h*rng.uniform(.52,1.49); bend=math.sin((x-x0)/max(5,w)*3.7)*h*.18
                tt=np.linspace(0,1,13)
                xx=x+slant*tt*dy+bend*np.sin(tt*np.pi)+tt*tt*(x-(x0+x1)*.5)*.27
                line=np.stack((xx,y+tt*dy),axis=1)
                pencil(patch,line,rng.uniform(.8,2.8),base*rng.uniform(.60,1.17),rng,False)
    canvas.paste(patch,(0,0),mask)


def render(xml):
    doc=ET.fromstring(xml); ns='{http://www.w3.org/2000/svg}'
    clips={e.attrib['id']:e[0].attrib['d'] for e in doc.iter(ns+'clipPath')}
    page=Image.new('L',(W,H))
    def visit(node,canvas,parent):
        tag=node.tag.split('}')[-1]
        t=parent@affine(node.get('transform',''))
        if tag in ('defs','clipPath'):
            return
        if tag=='g' and 'clip-path' in node.attrib:
            drawn=canvas.copy()
            for child in node: visit(child,drawn,t)
            mask=Image.new('L',(W,H)); pen=ImageDraw.Draw(mask)
            for p in contours(clips[node.get('clip-path')[5:-1]],t):
                pen.polygon([tuple(q) for q in p*SCALE],fill=255)
            canvas.paste(drawn,(0,0),mask)
        elif tag=='path':
            d=node.get('d'); paths=contours(d,t)
            rng=np.random.default_rng(zlib.crc32((d+str(t[:2,2])).encode()))
            fill=node.get('fill','none'); line=node.get('stroke','none')
            if fill!='none': tone_area(canvas,paths,fill,rng)
            if line!='none':
                width=float(node.get('stroke-width','1'))*math.sqrt(abs(np.linalg.det(t[:2,:2])))
                for p in paths: pencil(canvas,p,width,pigment(line),rng)
        else:
            for child in node: visit(child,canvas,t)
    visit(doc,page,np.eye(3))
    rng=np.random.default_rng(1255)
    density=np.asarray(page,dtype=np.float32)/255
    fine=rng.normal(0,1,(H,W)).astype(np.float32)
    tooth=np.asarray(Image.fromarray(rng.integers(0,255,(H//2,W//2),dtype=np.uint8)).resize((W,H),Image.Resampling.BILINEAR),dtype=np.float32)/255
    broad=np.asarray(Image.fromarray(rng.integers(0,255,(51,71),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC),dtype=np.float32)/255
    rubbed=np.asarray(page.filter(ImageFilter.GaussianBlur(1.6*SCALE)),dtype=np.float32)/255
    pigment_layer=np.clip(density*(.73+.38*tooth+.12*fine)+.13*rubbed,0,.95)
    grain=2.7*fine+3.9*(broad-.5)+3.2*(tooth-.5)
    rgb=np.stack([base+grain-amount*pigment_layer for base,amount in [(246,222),(243,216),(233,201)]],axis=-1)
    return Image.fromarray(np.uint8(np.clip(rgb,0,255))).resize((1344,960),Image.Resampling.LANCZOS)


if __name__=='__main__':
    DEST.mkdir(parents=True,exist_ok=True)
    js="import {classroomDrawing as d} from './classroom-geometry.mjs';console.log(JSON.stringify([d('front',false),d('front',true),d('desk',true),d('desk',false)]))"
    drawings=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=HERE))
    for name,xml in zip(('blackboard','teacher-calls','sharing-earphones','earphones-off'),drawings):
        render(xml).save(DEST/(name+'.webp'),method=5,quality=90)
        print(name,flush=True)

#!/usr/bin/env python3
"""Outskirts environment pass; authored tokens, camera and dialogue stay unchanged."""
import base64,copy,io,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageChops
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'output/gnilushino-outskirts-review';W,H=1536,1024;SID='scene-esteros-village-outskirts'
def pixels(p):return [(x*W/100,y*H/100) for x,y in p]
def smooth(points):
 p=[points[0]]+points+[points[-1]];r=[]
 for i in range(1,len(p)-2):
  a,b,c,d=p[i-1:i+3]
  for n in range(12):
   t=n/12;r.append(tuple(.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in (0,1)))
 return r+[points[-1]]
def fill(p):
 im=Image.new('L',(W,H));ImageDraw.Draw(im).polygon(pixels(p),fill=255);return im
def brush(im,p,width):
 pts=pixels(smooth(p));d=ImageDraw.Draw(im);d.line(pts,fill=255,width=width,joint='curve');r=width/2
 for x,y in pts:d.ellipse((x-r,y-r,x+r,y+r),fill=255)
def bitmap(name,m):
 im=m.point(lambda v:v//255).convert('P');im.putpalette([255,255,255,255,255,255]+[0]*762);b=io.BytesIO();im.save(b,format='PNG',optimize=True,bits=1,transparency=0);(OUT/(name+'.png')).write_bytes(b.getvalue());return dict(format='png',width=W,height=H,data=base64.b64encode(b.getvalue()).decode())
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);p=after['episode'];s=next(r['scene'] for r in p['scenes'] if r['id']==SID);st=s['story'];old=copy.deepcopy(st['zones'])
# Trace the dry bank and the road bends; the flooded yard remains inaccessible.
left=[(62,100),(60,96),(59,91),(58,86),(58,80),(58,74),(60,68),(62,63),(62,59),(59,54),(55,51),(50,47),(44,43),(38,39),(32,35),(26,32),(23,29),(21,26)]
right=[(86,100),(83,96),(79,92),(75,88),(71,84),(69,80),(70,75),(73,70),(73,65),(73,60),(69,55),(66,51),(68,48),(61,44),(54,41),(49,38),(43,34),(36,30),(30,27),(25,25)]
walk=fill(smooth(left)+list(reversed(smooth(right))))
for pts in [[(62,49),(64,43),(65,38),(68,33),(72,30),(77,26),(79,26),(78,30),(74,33),(73,38),(73,42),(71,45),(68,48)],[(69,58),(75,59),(81,62),(89,66),(100,69),(100,75),(91,72),(83,68),(77,66),(71,65)]]:walk=ImageChops.lighter(walk,fill(smooth(pts+[pts[0]])))
blocked=ImageChops.invert(walk);masks={k:Image.new('L',(W,H)) for k in ['grass','mud','water','gravel']}
for pts,width in [([(61,98),(61,93),(60,88),(60,81)],28), ([(60,76),(61,71),(63,67)],27), ([(69,77),(70,72)],28), ([(71,62),(69,57),(66,53)],24), ([(54,49),(48,45),(41,41)],23), ([(29,32),(24,29)],24), ([(68,40),(71,35),(74,32)],22), ([(87,69),(92,71),(97,73)],24)]:brush(masks['grass'],pts,width)
for pts,width in [([(77,100),(72,94),(67,88),(63,83),(62,77),(64,71),(67,65),(68,61),(65,56),(61,51),(55,46),(48,41),(40,36),(31,31),(24,27)],34), ([(81,99),(76,94),(71,89),(67,85)],26), ([(65,49),(65,43),(68,37),(72,32),(77,28)],28), ([(71,62),(79,64),(86,68),(95,71),(100,72)],28)]:brush(masks['mud'],pts,width)
for pts,width in [([(69,98),(66,94),(64,90)],27), ([(62,84),(62,81),(63,78)],26), ([(65,73),(66,70)],26), ([(68,64),(68,62)],23), ([(61,52),(58,49),(56,47)],26), ([(49,43),(46,41),(42,38)],22), ([(33,32),(30,30)],20), ([(67,40),(69,36)],22), ([(76,62),(79,64)],22), ([(91,69),(94,70)],20)]:brush(masks['water'],pts,width)
for pts,width in [([(73,96),(71,93)],34), ([(65,87),(65,83)],27), ([(70,68),(70,65)],25), ([(63,57),(62,55)],28), ([(38,35),(35,33)],25), ([(72,33),(74,31)],24)]:brush(masks['gravel'],pts,width)
used=Image.new('L',(W,H))
for kind in ['water','mud','gravel','grass']:
 masks[kind]=ImageChops.subtract(ImageChops.darker(masks[kind],walk),used);used=ImageChops.lighter(used,masks[kind])
masks['dirt']=ImageChops.subtract(walk,used)
labels={'dirt':('Береговая тропа','Берегова стежка',66,85,.085),'mud':('Размокшие колеи','Розмоклі колії',64,80,.09),'water':('Лужи на тропе','Калюжі на стежці',62,82,.08),'grass':('Низкая трава вдоль оград','Низька трава вздовж огорож',61,88,.075),'gravel':('Камни на дороге','Каміння на дорозі',72,94,.075)}
zones=[]
for kind,(ru,uk,x,y,vol) in labels.items():zones.append(dict(id='village-outskirts-surface-'+kind,name=ru,nameUk=uk,x=x,y=y,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,surface=kind,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=vol,areaBitmap=bitmap(kind+'-mask',masks[kind])))
zones.append(dict(id='village-outskirts-banks',name='Затопленный двор, ограды и дома',nameUk='Затоплене подвір’я, огорожі й хати',x=28,y=65,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,blocked=True,blockedMessage='Дальше вода или ограда. Останусь на тропе.',blockedMessageUk='Далі вода або огорожа. Залишуся на стежці.',areaBitmap=bitmap('blocked-mask',blocked)))
# Keep both authored trigger areas and all conditions exactly as they were.
for z in old:
 if z['id'] in ['village-mora-quiet','outskirts-home']:zones.append(z)
gate=next(z for z in zones if z['id']=='outskirts-home');gate['approachPath']=[[68,87],[65,82],[63,76],[65,69],[68,63],[67,58],[62,52],[55,46],[48,41],[40,36],[32,31]]
zones.append(dict(id='village-outskirts-water-sound',name='Вода в затопленном дворе',nameUk='Вода в затопленому подвір’ї',x=43,y=64,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,spatial=True,loop=True,radiusCells=9,attenuation=1.6,volume=.12,resume=True,sound='assets/stories/audio/esteros/shore-water-soft-loop.wav',**{'global':False}))
st['zones']=zones
routes={
 'village-mora-flood':[[68,87],[65,82],[63,76],[65,69],[68,63],[67,58],[62,52],[55,46],[48,41],[45,39]],
 'village-mora-breath':[[68,87],[65,82],[63,76],[65,69],[68,63],[67,58],[65,51],[66,45],[70,42]],
 'village-mora-firewood-house':[[68,87],[65,82],[63,76],[65,69],[68,63],[67,58],[62,52],[55,46],[48,41],[43,36]]}
for t in s['tokens']:
 if t['id'] in routes:t['approachPath']=routes[t['id']]
for e in st['decorations']:
 k=e['kind']
 if k=='fallingLeaves':e.update(x=88,y=29,size=155,height=150,count=3,opacity=.48,speed=.4,particleSize=6)
 elif k=='groundLeaves':e.update(x=65,y=63,size=155,height=65,count=3,opacity=.45,speed=.35,particleSize=6)
 elif k=='swampMist':e.update(x=26,y=68,size=360,height=145,count=4,opacity=.17,speed=.32,particleSize=110)
 elif k=='worms':e.update(x=62,y=82,size=65,height=35,count=2,opacity=.55,speed=.4,particleSize=7)
 elif k=='waterBubbles':e.update(x=24,y=67,size=155,height=65,count=2,opacity=.32,speed=.4,particleSize=7)
 elif k=='roofDrips':e.update(x=87,y=39,size=95,height=75,count=2,opacity=.35,speed=.4,particleSize=2.8)
 elif k=='gnats':e.update(x=42,y=62,size=130,height=60,count=5,opacity=.38,speed=.45,particleSize=2.8)
for i,x,y,size,height in [(1,13,65,80,27),(2,42,68,70,24),(3,26,80,70,25),(4,68,63,28,11)]:st['decorations'].append(dict(id='village-outskirts-ripples-'+str(i),kind='ripples',name='Рябь у берега '+str(i),nameUk='Брижі біля берега '+str(i),x=x,y=y,size=size,height=height,count=2,opacity=.23,speed=.35,particleSize=14,enabled=True))
if p['activeSceneId']==SID:p['scene']=copy.deepcopy(s)
for a,b in zip(before['episode']['scenes'],p['scenes']):
 if a['id']!=SID:assert a==b
for a,b in zip(next(r['scene']['tokens'] for r in before['episode']['scenes'] if r['id']==SID),s['tokens']):
 check=copy.deepcopy(b);check.pop('approachPath',None);assert check==a
assert p['nodes']==before['episode']['nodes'];assert all(p[k]==v for k,v in before['episode'].items() if k not in {'scene','scenes'})
assert all(st.get(k)==next(r['scene']['story'] for r in before['episode']['scenes'] if r['id']==SID).get(k) for k in ['cameraFit','cameraZoom','cameraOffsetX','cameraOffsetY','ambience','volume','forwardOnlyTargets'])
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
preview=Image.open(ROOT/s['layers'][0]['image']).convert('RGBA')
for m,color,opacity in [(blocked,(190,40,40),65),(masks['dirt'],(224,180,82),28),(masks['grass'],(69,187,84),125),(masks['mud'],(94,74,148),125),(masks['water'],(75,139,218),145),(masks['gravel'],(215,216,222),110)]:
 overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(m.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
d=ImageDraw.Draw(preview)
for t in s['tokens']:
 x,y=t['x']*W/100,t['y']*H/100;d.ellipse((x-8,y-8,x+8,y+8),fill='#12261b',outline='#ffe5a1',width=2)
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=93)
print('Outskirts: five surfaces, accurate banks, three authored inspections routed, local water, restrained effects. Camera, tokens, prose and conditions preserved.')

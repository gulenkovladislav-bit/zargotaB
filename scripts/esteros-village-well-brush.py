#!/usr/bin/env python3
"""Focused well-square terrain/interaction pass, based on a fresh editor snapshot."""
import base64,copy,io,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageChops
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'output/gnilushino-well-review';W,H=1536,1024;SID='scene-esteros-village-well'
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
# The square is broad; the well, wagon and fence lines are separate solid islands.
left=[(46,100),(43,92),(41,85),(38,79),(35,74),(32,69),(27,65),(24,61),(19,59),(15,55),(12,52),(14,49),(22,46),(27,44),(29,37),(31,31),(35,28),(38,24),(40,20),(42,16),(44,12),(44,7),(43,0)]
right=[(74,100),(75,95),(75,90),(73,85),(71,79),(69,75),(68,71),(71,66),(77,64),(82,61),(82,56),(81,51),(78,43),(75,36),(68,30),(62,26),(60,22),(60,16),(57,11),(56,5),(55,0)]
walk=fill(smooth(left)+list(reversed(smooth(right))))
# Small accessible approaches to the doors; do not open a route through the houses.
for pts in [[(35,27),(34,24),(31,21),(30,19),(34,18),(37,19),(42,21),(43,25)],[(57,20),(65,19),(71,21),(78,25),(86,30),(88,33),(85,34),(79,32),(72,27),(65,26),(60,26)],[(20,55),(16,51),(12,51),(10,48),(11,46),(15,47),(20,49),(25,50)],[(34,68),(30,65),(27,65),(25,67),(26,70),(30,72),(35,73)]]:walk=ImageChops.lighter(walk,fill(smooth(pts+[pts[0]])))
well=fill(smooth([(32,38),(34,35),(41,35),(46,39),(48,45),(47,51),(43,55),(37,56),(32,52),(30,45),(32,38)]))
cart=fill([(65,30),(69,28),(78,31),(87,39),(87,46),(83,52),(87,62),(84,65),(80,54),(73,54),(66,48),(65,40)])
walk=ImageChops.subtract(walk,ImageChops.lighter(well,cart));blocked=ImageChops.invert(walk)
wood=Image.new('L',(W,H));grass=wood.copy();mud=wood.copy();water=wood.copy();gravel=wood.copy()
for pts in [[(10,49),(14,48),(18,51),(14,54),(10,52)],[(26,67),(30,65),(33,68),(29,71)],[(62,99),(70,96),(74,98),(74,100),(63,100)],[(80,61),(83,59),(85,63),(82,65)],[(85,29),(89,30),(88,34),(84,33)]]:wood=ImageChops.lighter(wood,fill(pts))
for pts,width in [([(43,93),(42,87),(39,80)],32), ([(35,74),(33,71),(30,68)],24), ([(28,60),(26,56),(25,51)],24), ([(48,52),(50,47),(49,41)],28), ([(70,82),(72,89),(73,94)],32), ([(58,13),(59,20),(61,23)],24), ([(36,26),(33,24)],24)]:brush(grass,pts,width)
for pts,width in [([(56,100),(53,90),(50,81),(47,73),(43,67),(40,62),(35,60),(30,56)],34), ([(60,91),(57,82),(56,73),(59,63),(64,56),(65,51)],30), ([(67,67),(63,62),(58,56),(55,48),(52,41),(49,34),(46,27),(48,21),(49,13),(48,4)],30), ([(26,50),(28,43),(31,34),(36,29),(40,27)],25), ([(60,23),(66,24),(73,27),(80,30)],22)]:brush(mud,pts,width)
for pts,width in [([(52,99),(50,91),(49,88)],30), ([(48,83),(46,78),(43,73),(42,69),(40,67)],35), ([(70,68),(71,64),(70,61)],35), ([(63,57),(62,54),(61,52)],22), ([(57,45),(56,43),(55,40)],24), ([(52,32),(50,30)],24), ([(43,25),(40,24),(38,22)],25), ([(48,11),(48,8)],25), ([(22,57),(20,55)],24)]:brush(water,pts,width)
for pts,width in [([(56,89),(57,84),(57,80)],36), ([(54,64),(51,61),(49,60)],40), ([(34,57),(31,54)],24), ([(54,35),(55,31)],24)]:brush(gravel,pts,width)
used=Image.new('L',(W,H));masks={}
for kind,m in [('wood',wood),('water',water),('mud',mud),('gravel',gravel),('grass',grass)]:
 masks[kind]=ImageChops.subtract(ImageChops.darker(m,walk),used);used=ImageChops.lighter(used,masks[kind])
masks['dirt']=ImageChops.subtract(walk,used)
labels={'dirt':('Площадь у колодца','Площа біля криниці',55,66,.085),'mud':('Размокшие колеи','Розмоклі колії',57,80,.09),'water':('Лужи в колеях','Калюжі в коліях',45,77,.075),'grass':('Трава у оград и кладки','Трава біля огорож і кладки',41,86,.075),'gravel':('Камни вокруг колодца','Каміння навколо криниці',50,61,.075),'wood':('Настилы и мостки','Настили й містки',29,68,.12)}
zones=[]
for kind,(ru,uk,x,y,vol) in labels.items():zones.append(dict(id='village-well-surface-'+kind,name=ru,nameUk=uk,x=x,y=y,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,surface=kind,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=vol,areaBitmap=bitmap(kind+'-mask',masks[kind])))
zones.append(dict(id='village-well-obstacles',name='Колодец, повозка, дома и ограды',nameUk='Криниця, віз, хати й огорожі',x=40,y=45,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,blocked=True,blockedMessage='Здесь не пройти. Обойду по площади.',blockedMessageUk='Тут не пройти. Обійду площею.',areaBitmap=bitmap('blocked-mask',blocked)))
gate=next(z for z in old if z['id']=='well-to-outskirts');gate['approachPath']=[[56,88],[57,71],[56,61],[55,51],[52,40],[50,29],[51,20],[48,12]];zones.append(gate)
for id,ru,uk,x,y,radius,vol,sound in [('water','Вода у низких мостков','Вода біля низьких містків',24,85,6,.025,'shore-water-soft-loop.wav'),('flies','Мухи над повозкой','Мухи над возом',76,43,4,.035,'flies-buzzing-mafon2.mp3')]:zones.append(dict(id='village-well-'+id+'-sound',name=ru,nameUk=uk,x=x,y=y,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,spatial=True,loop=True,radiusCells=radius,attenuation=2,volume=vol,resume=True,sound='assets/stories/audio/esteros/'+sound,**{'global':False}))
zones.append(dict(id='village-well-planks-creak',name='Скрип мостков',nameUk='Рипіння містків',x=29,y=68,enabled=True,markerVisible=False,mode='enter',once=False,areaBitmap=copy.deepcopy(next(z['areaBitmap'] for z in zones if z.get('surface')=='wood')),sound='assets/stories/Evan/audio/wooden-stair-creak-v1.wav',volume=.10))
st['zones']=zones;st['cameraFit']='cover'
# The authored routes stop close enough to hear/inspect, never inside a wall or the well.
trunk=[[56,88],[57,71],[55,61],[55,51],[54,40],[50,29]]
placements={
'village-mora-well':(40.5,46.5,1.4,trunk[:3]+[[49,59]]),
'village-mora-worker':(58.5,36,1,trunk+[[56,31]]),
'village-mora-mourner':(72,60.5,1,[[56,88],[57,71],[62,65],[69,62]]),
'village-mora-dog':(14.5,77.5,2.1,[[56,88],[57,71],[47,65],[38,63],[28,67]]),
'village-mora-bench-house':(11.3,45.5,1.35,[[56,88],[57,71],[47,65],[38,61],[28,56],[20,54]]),
'village-mora-counting-house':(32,16.5,1.3,trunk+[[42,26],[37,23]]),
'village-mora-marked-house':(87.2,26.8,1.3,trunk+[[56,24],[64,23],[72,25],[80,29]]),
'village-mora-shutter-house':(90,91,2.3,[[56,88],[65,88],[73,89]]),
'village-mora-symptoms':(76.5,20.5,1.4,trunk+[[56,24],[64,23],[69,24]])}
for t in s['tokens']:
 if t['id'] in placements:t['approachPath']=placements[t['id']][3]
# Keep every authored token position, size, marker, dialogue and repeat rule.
for e in st['decorations']:
 k=e['kind']
 if k=='fallingLeaves':e.update(x=14,y=30,size=140,height=155,count=3,opacity=.45,speed=.4,particleSize=6)
 elif k=='groundLeaves':e.update(x=54,y=65,size=170,height=80,count=3,opacity=.4,speed=.35)
 elif k=='swampMist':e.update(x=24,y=87,size=300,height=100,count=4,opacity=.16,speed=.3,particleSize=105)
 elif k=='beetles':e.update(x=43,y=84,size=65,height=38,count=2,opacity=.55,speed=.45)
 elif k=='flies':e.update(x=76,y=40,size=170,height=95,count=7,dotSize=1.7,speed=.7,opacity=.55)
 elif k=='gnats':e.update(x=25,y=86,size=145,height=70,count=5,opacity=.4,speed=.5)
 elif k=='roofDrips':e.update(x=13,y=35,size=115,height=105,count=2,opacity=.37,speed=.4,particleSize=2.8)
 elif k=='reedFluff':e.update(x=69,y=83,size=160,height=100,count=4,opacity=.43,speed=.35,particleSize=3.5)
for i,x,y,size,height in [(1,43,74,43,17),(2,70,65,38,15),(3,50,91,35,14),(4,23,87,70,25)]:st['decorations'].append(dict(id='village-well-ripples-'+str(i),kind='ripples',name='Рябь в луже '+str(i),nameUk='Брижі в калюжі '+str(i),x=x,y=y,size=size,height=height,count=2,opacity=.22,speed=.35,particleSize=13,enabled=True))
street=next(r['scene'] for r in p['scenes'] if r['id']=='scene-esteros-gnilushino')
if street['story'].get('cameraFit')=='contain-wide':street['story']['cameraFit']='cover'
# Lossless palette encoding frees storage without moving any street boundary.
for z in street['story']['zones']:
 m=z.get('areaBitmap')
 if not m:continue
 im=Image.open(io.BytesIO(base64.b64decode(m['data']))).convert('RGBA');colors=im.getcolors(2)
 if not colors or not all(c[1][:3]==(255,255,255) and c[1][3] in (0,255) for c in colors):continue
 small=im.getchannel('A').point(lambda v:v//255).convert('P');small.putpalette([255,255,255,255,255,255]+[0]*762);buf=io.BytesIO();small.save(buf,format='PNG',bits=1,optimize=True,transparency=0)
 assert im.tobytes()==Image.open(io.BytesIO(buf.getvalue())).convert('RGBA').tobytes()
 packed=base64.b64encode(buf.getvalue()).decode()
 if len(packed)<len(m['data']):m['data']=packed

p['scene']=copy.deepcopy(next(r['scene'] for r in p['scenes'] if r['id']==p['activeSceneId']))
for a,b in zip(before['episode']['scenes'],p['scenes']):
 if a['id']=='scene-esteros-gnilushino':
  expected=copy.deepcopy(a);expected['scene']['story']['cameraFit']='cover'
  for z in expected['scene']['story']['zones']:
   if z.get('areaBitmap'):z['areaBitmap']=copy.deepcopy(next(v['areaBitmap'] for v in b['scene']['story']['zones'] if v['id']==z['id']))
  assert expected==b
 elif a['id']!=SID:assert a==b
assert p['nodes']==before['episode']['nodes']
assert all(p[k]==v for k,v in before['episode'].items() if k not in {'scene','scenes','nodes'})
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
preview=Image.open(ROOT/s['layers'][0]['image']).convert('RGBA')
for m,color,opacity in [(blocked,(190,40,40),70),(masks['dirt'],(224,180,82),25),(masks['grass'],(69,187,84),125),(masks['mud'],(94,74,148),125),(masks['water'],(75,139,218),145),(masks['gravel'],(215,216,222),110),(masks['wood'],(196,115,47),140)]:
 overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(m.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
d=ImageDraw.Draw(preview)
for t in s['tokens']:
 x,y=t['x']*W/100,t['y']*H/100;d.ellipse((x-8,y-8,x+8,y+8),fill='#12261b',outline='#ffe5a1',width=2)
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=93)
print('Well scene ready: six surfaces, 9 authored interactions, local water and flies, preserved dialogue and forward-only exit.')

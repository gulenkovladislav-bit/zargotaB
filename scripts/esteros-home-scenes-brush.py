#!/usr/bin/env python3
"""Dress home scenes 14–16 from a fresh exchange; preserve authored story and framing."""
import base64,copy,io,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageChops
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'output/esteros-home-scenes-review';W,H=1536,1024
IDS=['scene-esteros-home-yard-day','scene-esteros-home-yard-evening','scene-esteros-home-rear']
def smooth(points):
 p=[points[0]]+points+[points[-1]];r=[]
 for i in range(1,len(p)-2):
  a,b,c,d=p[i-1:i+3]
  for n in range(12):
   t=n/12;r.append(tuple(.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in (0,1)))
 return r+[points[-1]]
def pixels(p):return [(x*W/100,y*H/100) for x,y in p]
def fill(p,rounded=True):
 im=Image.new('L',(W,H));ImageDraw.Draw(im).polygon(pixels(smooth(p+[p[0]]) if rounded else p),fill=255);return im
def brush(im,p,width):
 pts=pixels(smooth(p));d=ImageDraw.Draw(im);d.line(pts,fill=255,width=width,joint='curve');r=width/2
 for x,y in pts:d.ellipse((x-r,y-r,x+r,y+r),fill=255)
def bitmap(name,m):
 im=m.point(lambda v:v//255).convert('P');im.putpalette([255,255,255,255,255,255]+[0]*762);b=io.BytesIO();im.save(b,format='PNG',optimize=True,bits=1,transparency=0);(OUT/(name+'.png')).write_bytes(b.getvalue());return dict(format='png',width=W,height=H,data=base64.b64encode(b.getvalue()).decode())
def base(id,ru,uk,x,y,**kw):return dict(id=id,name=ru,nameUk=uk,x=x,y=y,enabled=True,markerVisible=False,boardWidth=24,boardHeight=16,**kw)
def effect(st,id,kind,ru,uk,x,y,**kw):st['decorations'].append(dict(id=id,kind=kind,name=ru,nameUk=uk,x=x,y=y,enabled=True,**kw))
def sound(st,id,ru,uk,x,y,file,vol,radius):st['zones'].append(base(id,ru,uk,x,y,spatial=True,loop=True,resume=True,sound='assets/stories/audio/esteros/'+file,volume=vol,radiusCells=radius,attenuation=1.7,**{'global':False}))
def terrain(rear):
 if not rear:
  walk=fill([(52,102),(55,94),(57,86),(58,79),(57,72),(55,65),(51,59),(46,54),(40,50),(33,47),(27,45),(23,43),(22,39),(25,36),(30,34),(36,36),(43,39),(46,40),(52,40),(54,43),(59,44),(64,44),(68,43),(73,43),(78,43),(81,42),(83,38),(85,35),(89,34),(92,37),(91,42),(87,46),(82,48),(78,50),(75,54),(74,59),(74,65),(72,68),(70,71),(69,75),(68,81),(70,87),(73,93),(76,102)])
  lines={
   'grass':[([(54,98),(57,91),(59,85)],26), ([(67,83),(68,87),(70,91)],25), ([(57,70),(55,64),(51,59)],25), ([(70,66),(72,61),(73,56)],28), ([(40,48),(34,45),(27,42)],23), ([(36,38),(40,40),(43,41)],24), ([(59,46),(64,46),(69,45)],24), ([(82,43),(84,39)],20), ([(88,44),(90,40)],20)],
   'mud':[([(66,102),(65,96),(63,89),(63,83),(64,77),(62,71),(59,64),(56,58),(53,52),(50,46)],40), ([(58,57),(64,55),(70,52),(76,48),(83,45),(87,40)],36), ([(27,40),(33,41),(40,44),(46,47)],32)],
   'water':[([(59,98),(60,95)],25), ([(62,90),(62,87)],21), ([(65,80),(64,77)],21), ([(61,71),(59,68)],24), ([(57,62),(56,59)],24), ([(53,54),(52,51)],25), ([(46,46),(43,44)],22), ([(64,55),(67,53)],22), ([(78,47),(81,46)],20)],
   'gravel':[([(67,96),(65,92)],26), ([(61,85),(61,82)],25), ([(62,74),(61,71)],23), ([(58,61),(57,58)],24), ([(68,51),(72,49)],24)]}
  wood=fill([(45,40),(52,40),(52,41.3),(45.5,41.2)],False)
 else:
  walk=fill([(45,102),(40,96),(35,90),(30,82),(26,74),(23,66),(21,57),(20,49),(20,41),(22,37),(26,36),(32,37),(36,38),(39,37),(43,38),(46,40),(50,42),(55,45),(61,48),(67,52),(72,56),(77,60),(82,65),(87,72),(91,81),(94,90),(96,102)])
  # Low vegetation can be entered; the dense clump and rock at the foot of the yard cannot.
  clump=fill([(55,80),(59,78),(64,79),(69,83),(73,89),(76,96),(77,102),(61,102),(59,93),(56,88)])
  walk=ImageChops.subtract(walk,clump)
  lines={
   'grass':[([(24,47),(25,54),(27,61),(30,66)],32), ([(34,73),(38,78),(42,81)],30), ([(39,91),(43,96)],30), ([(57,85),(59,90)],25), ([(80,86),(83,91),(87,96)],30), ([(84,75),(81,69),(77,65)],30), ([(70,57),(65,53),(59,50)],25), ([(50,44),(46,42),(43,40)],25)],
   'mud':[([(85,98),(82,89),(77,81),(71,74),(64,68),(57,61),(50,54),(43,48),(36,43),(30,40)],60), ([(46,98),(45,91),(46,84),(48,77),(49,69),(45,62),(39,56),(33,52)],48)],
   'water':[([(44,92),(45,88),(47,85)],34), ([(48,76),(51,74),(53,74)],33), ([(69,74),(65,71),(62,69)],38), ([(59,61),(56,59)],26), ([(41,50),(43,48)],27), ([(81,82),(78,80)],28)],
   'gravel':[([(76,87),(75,83)],27), ([(72,71),(69,68)],27), ([(60,65),(57,62)],26), ([(47,57),(44,54)],25), ([(37,47),(35,44)],24)]}
  wood=fill([(24,36),(33,36),(36,38),(32,40),(26,39)],False)
 masks={k:Image.new('L',(W,H)) for k in lines}
 for kind,strokes in lines.items():
  for pts,width in strokes:brush(masks[kind],pts,width)
 masks['wood']=wood;used=Image.new('L',(W,H))
 for kind in ['wood','water','gravel','grass','mud']:
  masks[kind]=ImageChops.subtract(ImageChops.darker(masks[kind],walk),used);used=ImageChops.lighter(used,masks[kind])
 masks['dirt']=ImageChops.subtract(walk,used)
 return masks,ImageChops.invert(walk)
labels={'dirt':('Земля во дворе','Земля на подвір’ї',.08),'mud':('Размокшие колеи','Розмоклі колії',.085),'water':('Неглубокие лужи','Неглибокі калюжі',.08),'grass':('Трава по краям тропы','Трава на краях стежки',.07),'gravel':('Камешки под ногами','Камінці під ногами',.07),'wood':('Доски у порога и поленницы','Дошки біля порога й стосу дров',.075)}
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);ep=after['episode']
for sid in IDS:
 s=next(r['scene'] for r in ep['scenes'] if r['id']==sid);st=s['story'];rear=sid==IDS[2];tag=sid.removeprefix('scene-esteros-');masks,blocked=terrain(rear)
 # Conditions, entry nodes and transition coordinates are authoritative live data.
 keep=[z for z in st['zones'] if not z.get('surface') and not z.get('blocked')]
 st['zones']=[base(tag+'-surface-'+kind,ru,uk,52 if rear else 60,60 if rear else 72,surface=kind,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=vol,areaBitmap=bitmap(('rear' if rear else 'yard')+'-'+kind,masks[kind])) for kind,(ru,uk,vol) in labels.items()]
 st['zones'].append(base(tag+'-bounds','Вода, ограды, стены и густые заросли','Вода, огорожі, стіни й густі зарості',15,56,blocked=True,blockedMessage='Здесь не пройти. Обойду по двору.',blockedMessageUk='Тут не пройти. Обійду подвір’ям.',areaBitmap=bitmap(('rear' if rear else 'yard')+'-blocked',blocked)))
 st['zones']+=keep
 if not rear:
  doorpath=[[65,85],[63,78],[61,70],[57,61],[53,53],[49,44]]
  for z in keep:
   if z['id'] in ['home-day-door-first','home-day-door-repeat','home-evening-door']:z['approachPath']=doorpath
   if z['id']=='home-day-door-first':z.update(markerVisible=True,marker='?',mode='passage')
   if z['id']=='home-day-door-repeat':z.update(markerVisible=True)
   if z['id']=='home-evening-rear':z['approachPath']=[[50,48],[56,52],[63,53],[71,51],[78,47],[85,40]]
  sound(st,tag+'-water','Вода за оградой','Вода за огорожею',20,61,'shore-water-soft-loop.wav',.10 if sid==IDS[0] else .08,11)
  sound(st,tag+'-reeds','Шорох камыша справа','Шурхіт очерету праворуч',91,60,'route-v1/reeds-rush.wav',.045,7)
  for e in st['decorations']:
   if e['kind']=='fallingLeaves':e.update(x=88,y=38,size=170,height=180,count=3,opacity=.43,speed=.42,particleSize=6)
   elif e['kind']=='groundLeaves':e.update(x=60,y=67,size=140,height=65,count=3,opacity=.40,speed=.35,particleSize=6)
   elif e['kind']=='waterBubbles':e.update(x=14,y=58,size=100,height=48,count=2,opacity=.28,speed=.38,particleSize=6)
   elif e['kind']=='reedFluff':e.update(x=20,y=74,size=145,height=80,count=4,opacity=.44,speed=.38,particleSize=4)
  for j,(x,y,size,height) in enumerate([(11,52,65,23),(20,66,65,24),(8,78,50,18),(52,52,23,9)]):effect(st,tag+'-ripples-'+str(j),'ripples','Рябь у берега','Брижі біля берега',x,y,size=size,height=height,count=1,opacity=.25,rippleSize=min(36,size*.65),flatness=.35,duration=18)
  if sid==IDS[1]:effect(st,tag+'-mist','swampMist','Вечерняя дымка над водой','Вечірній серпанок над водою',11,62,size=230,height=100,count=3,opacity=.13,speed=.28,particleSize=90)
 else:
  route=[[74,85],[77,80],[71,73],[64,66],[56,59],[48,52],[40,46],[34,43]]
  for t in s['tokens']:
   if t.get('entryId'):t['approachPath']=route
  next(z for z in keep if z['id']=='home-rear-back')['approachPath']=[[34,43],[40,46],[48,52],[56,59],[64,66],[71,73],[77,80],[77,86],[76,90]]
  sound(st,tag+'-reeds','Камыш за оградой','Очерет за огорожею',68,33,'route-v1/reeds-rush.wav',.065,13)
  sound(st,tag+'-water','Вода за сломанным забором','Вода за зламаним парканом',76,21,'shore-water-soft-loop.wav',.08,12)
  for e in st['decorations']:
   if e['kind']=='fallingLeaves':e.update(x=85,y=44,size=170,height=180,count=3,opacity=.36,speed=.38,particleSize=6)
   elif e['kind']=='beetles':e.update(x=31,y=40,size=50,height=24,count=1,opacity=.5,speed=.32,particleSize=4)
   elif e['kind']=='waterBubbles':e.update(x=75,y=21,size=60,height=26,count=2,opacity=.28,speed=.35,particleSize=6)
   elif e['kind']=='swampMist':e.update(x=75,y=19,size=260,height=95,count=3,opacity=.17,speed=.28,particleSize=100)
  for j,(x,y,size,height) in enumerate([(74,22,45,15),(50,74,38,13),(66,71,30,11),(44,89,32,12)]):effect(st,tag+'-ripples-'+str(j),'ripples','Тихая рябь','Тихі брижі',x,y,size=size,height=height,count=1,opacity=.23,rippleSize=min(34,size*.65),flatness=.35,duration=19)
  effect(st,tag+'-ground-leaves','groundLeaves','Листья у стены','Листя біля стіни',35,61,size=120,height=65,count=3,opacity=.4,speed=.3,particleSize=6)
  effect(st,tag+'-roof-drips','roofDrips','Капли с края крыши','Краплі з краю даху',23,y=40,size=42,height=60,count=2,opacity=.28,speed=.4,particleSize=2.5)
 preview=Image.open(ROOT/s['layers'][0]['image']).convert('RGBA')
 for m,color,alpha in [(blocked,(190,40,40),65)]+[(masks[k],c,a) for k,c,a in [('dirt',(224,180,82),25),('grass',(69,187,84),120),('mud',(94,74,148),115),('water',(75,139,218),140),('gravel',(215,216,222),110),('wood',(210,150,75),130)]]:
  overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(m.point(lambda v:v*alpha//255));preview=Image.alpha_composite(preview,overlay)
 preview.convert('RGB').save(OUT/(tag+'-zones.jpg'),quality=92)
 old=next(r['scene'] for r in before['episode']['scenes'] if r['id']==sid)
 assert [{k:v for k,v in t.items() if k!='approachPath'} for t in s['tokens']]==old['tokens']
 assert all(st.get(k)==old['story'].get(k) for k in ['spawnX','spawnY','arrivals','cameraFit','cameraZoom','cameraOffsetX','cameraOffsetY','ambience','volume','forwardOnlyTargets'])
 assert all(sum(v>0 for v in px)==1 for px in zip(*(m.getdata() for m in [blocked,*masks.values()])))
for a,b in zip(before['episode']['scenes'],ep['scenes']):
 if a['id'] not in IDS:assert a==b
assert before['episode']['nodes']==ep['nodes']
ep['scene']=copy.deepcopy(next(r['scene'] for r in ep['scenes'] if r['id']==ep['activeSceneId']))
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
print('Prepared 14–16: six surfaces each, precise boundaries, approach paths, local sounds, restrained effects; prose and framing unchanged.')

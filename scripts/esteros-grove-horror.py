#!/usr/bin/env python3
"""Dress home scenes 14–16 from a fresh exchange; preserve authored story and framing."""
import base64,copy,io,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageChops
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'output/esteros-grove-review';W,H=1536,1024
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
SID='scene-esteros-route-whisper-wood'
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);ep=after['episode'];s=next(r['scene'] for r in ep['scenes'] if r['id']==SID);st=s['story']
walk=fill([(37,102),(40,92),(41,83),(42,75),(39,67),(34,61),(30,54),(26,47),(26,41),(29,35),(34,30),(40,27),(44,23),(46,19),(48,16),(52,16),(54,21),(56,26),(60,30),(63,36),(66,42),(68,47),(71,50),(70,56),(67,61),(65,67),(62,73),(61,82),(64,92),(66,102)])
rock=fill([(61,45),(64,44),(66,47),(66,50),(63,52),(61,49)])
walk=ImageChops.subtract(walk,rock);blocked=ImageChops.invert(walk)
lines={
 'grass':[([(39,96),(42,89),(43,83)],26), ([(59,83),(60,88),(62,94)],28), ([(42,72),(39,67),(36,64)],24), ([(61,71),(64,65)],24), ([(33,56),(30,51),(29,46)],24), ([(65,55),(67,52)],22), ([(33,35),(37,32)],24), ([(60,34),(62,39)],24)],
 'mud':[([(52,101),(51,93),(51,84),(51,76),(49,68),(45,60),(41,54),(39,47),(40,40),(45,34),(49,29)],40), ([(50,70),(54,63),(59,58),(65,54)],28)],
 'water':[([(46,96),(47,93)],24), ([(52,83),(52,79)],25), ([(46,67),(44,64)],28), ([(39,54),(38,51)],26), ([(60,58),(63,56)],21)],
 'gravel':[([(51,96),(51,92)],26), ([(48,76),(48,72)],25), ([(47,60),(45,57)],26), ([(43,45),(45,42)],25), ([(55,35),(54,32)],23)]}
masks={k:Image.new('L',(W,H)) for k in lines}
for k,strokes in lines.items():
 for pts,width in strokes:brush(masks[k],pts,width)
used=Image.new('L',(W,H))
for k in ['water','gravel','grass','mud']:
 masks[k]=ImageChops.subtract(ImageChops.darker(masks[k],walk),used);used=ImageChops.lighter(used,masks[k])
masks['dirt']=ImageChops.subtract(walk,used)
labels={'dirt':('Земля под листьями','Земля під листям',.065),'mud':('Сырая тропа','Волога стежка',.075),'water':('Лужи между корнями','Калюжі між корінням',.065),'grass':('Трава у тропы','Трава біля стежки',.06),'gravel':('Камни в колее','Каміння в колії',.06)}
keep=[z for z in st['zones'] if not z.get('surface') and not z.get('blocked')]
st['zones']=[base('grove-surface-'+k,ru,uk,50,70,surface=k,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=v,areaBitmap=bitmap(k,masks[k])) for k,(ru,uk,v) in labels.items()]
st['zones'].append(base('grove-banks','Вода, корни и заросли','Вода, коріння й зарості',20,60,blocked=True,blockedMessage=st['blockedMessage'],blockedMessageUk=st['blockedMessageUk'],areaBitmap=bitmap('blocked',blocked)))
st['zones']+=keep
for z in keep:
 if z['id']=='route-whisper-wood-water':z.update(**{'global':False},x=81,y=56,radiusCells=11,attenuation=1.5,volume=.055)
 if z['id']=='route-grove-reeds-passage':z['approachPath']=[[50,28],[45,34],[42,41],[44,49],[47,57],[49,67],[50,78],[50,90],[50,96]]
sound(st,'grove-reed-sound','Камыш у левой заводи','Очерет біля лівої заплави',21,48,'route-v1/reeds-rush.wav',.04,9)
route=[[50,90],[50,78],[49,67],[47,57],[44,49],[42,41],[45,34]]
ends={'route-point-cloth':route[:5]+[[35,44],[32,41]],'route-point-board':route+[[51,35]],'route-point-trap':route[:4]+[[59,57],[63,56]],'route-point-trunk':route+[[49,29]],'worm-point-route-whisper-wood-1':route[:4]+[[40,61]],'worm-point-route-whisper-wood-2':route[:4]+[[57,56]]}
for t in s['tokens']:
 if t['id'] in ends:t['approachPath']=ends[t['id']]
for e in st['decorations']:
 if e['kind']=='fallingLeaves':e.update(count=2,speed=.32,opacity=.35,particleSize=6)
 elif e['kind']=='groundLeaves':e.update(count=2,speed=.3,opacity=.38,particleSize=5)
 elif e['kind']=='swampMist':e.update(x=80,y=57,size=230,height=95,count=3,opacity=.17,speed=.26,particleSize=100)
 elif e['kind']=='waterBubbles':e.update(count=1,opacity=.22,speed=.32,particleSize=6)
effect(st,'grove-left-mist','swampMist','Дымка между стволами','Серпанок між стовбурами',23,42,size=230,height=95,count=3,opacity=.12,speed=.22,particleSize=95)
for i,x,y in [(1,19,59),(2,80,65)]:effect(st,'grove-ripples-'+str(i),'ripples','Рябь в заводи','Брижі в заплаві',x,y,size=70,height=25,count=1,rippleSize=28,flatness=.35,duration=22,opacity=.2)
cfg=st['dreadEncounter'];cfg['sprite']='assets/stories/creatures/esteros-route-v2/whisperer-fog-v4.png'
cfg['staging']={'poses':[
 {'at':0,'x':49,'y':19,'height':82,'opacity':.25,'lookX':50,'lookY':40,'lookHeight':18},
 {'at':.26,'x':54,'y':31,'height':130,'opacity':.48,'lookX':54,'lookY':51,'lookHeight':31},
 {'at':.50,'x':43,'y':44,'height':184,'opacity':.58,'lookX':44,'lookY':65,'lookHeight':43},
 {'at':.67,'x':55,'y':57,'height':245,'opacity':.72,'lookX':53,'lookY':81,'lookHeight':59},
 {'at':.87,'x':48,'y':73,'height':320,'opacity':.84,'lookX':48,'lookY':98,'lookHeight':78}]}
old=next(r['scene'] for r in before['episode']['scenes'] if r['id']==SID)
assert [{k:v for k,v in t.items() if k!='approachPath'} for t in s['tokens']]==old['tokens']
assert ep['nodes']==before['episode']['nodes']
for a,b in zip(ep['scenes'],before['episode']['scenes']):
 if a['id']!=SID:assert a==b
assert all(st.get(k)==old['story'].get(k) for k in ['cameraFit','cameraZoom','spawnX','spawnY','arrivals','ambience','volume'])
ep['scene']=copy.deepcopy(next(r['scene'] for r in ep['scenes'] if r['id']==ep['activeSceneId']))
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
print('Grove prepared; original notes, dialogue, timing, camera and rewards preserved')

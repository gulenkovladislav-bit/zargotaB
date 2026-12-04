#!/usr/bin/env python3
"""Scene 11: hand traced terrain and optional stump inspection, from a guarded export."""
import base64, copy, io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/gnilushino-approach-review'
W,H=1536,1024
SID='scene-esteros-route-village-path'
def pixels(points):return [(x*W/100,y*H/100) for x,y in points]
def smooth(points):
    p=[points[0]]+points+[points[-1]];result=[]
    for i in range(1,len(p)-2):
        a,b,c,d=p[i-1:i+3]
        for n in range(12):
            t=n/12
            result.append(tuple(.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in (0,1)))
    return result+[points[-1]]
def filled(points):
    im=Image.new('L',(W,H));ImageDraw.Draw(im).polygon(pixels(points),fill=255);return im
def stroke(im,points,width):
    pts=pixels(smooth(points));d=ImageDraw.Draw(im);d.line(pts,fill=255,width=width,joint='curve');r=width/2
    for x,y in pts:d.ellipse((x-r,y-r,x+r,y+r),fill=255)
def bitmap(name,alpha):
    im=Image.new('RGBA',(W,H),(255,255,255,0));im.putalpha(alpha);stream=io.BytesIO();im.save(stream,format='PNG',optimize=True)
    (OUT/(name+'.png')).write_bytes(stream.getvalue())
    return dict(format='png',width=W,height=H,data=base64.b64encode(stream.getvalue()).decode())
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);p=after['episode']
s=next(s['scene'] for s in p['scenes'] if s['id']==SID);story=s['story'];old={z['id']:z for z in story['zones']}
left=[(48,100),(48,92),(47,85),(46,79),(43,73),(40,68),(37,63),(32,59),(28,53),(27,48),(29,44),(35,43),(39,44),(43,43),(44,38),(45,34),(46,32),(48,26),(50,23),(51,18),(55,14),(61,10),(66,5),(68,0)]
right=[(82,100),(80,94),(78,88),(76,81),(75,75),(73,70),(71,66),(73,62),(72,59),(69,59),(66,57),(63,55),(60,52),(58,47),(58,43),(61,41),(60,36),(58,34),(59,31),(60,27),(61,23),(62,19),(65,14),(70,9),(73,5),(75,0)]
walk=filled(smooth(left)+list(reversed(smooth(right))))
# Keep solid roots and boulders impassable while opening low grass at the edges.
rocks=Image.new('L',(W,H));d=ImageDraw.Draw(rocks)
for x,y,rx,ry in [(69.9,55.1,3.6,4.7),(37,79,5,4),(82,68,5,4)]:d.ellipse(((x-rx)*W/100,(y-ry)*H/100,(x+rx)*W/100,(y+ry)*H/100),fill=255)
walk=ImageChops.subtract(walk,rocks);blocked=ImageChops.invert(walk)
wood=ImageChops.darker(filled([(50.3,23.2),(59.6,24.1),(57.3,33.2),(46.4,32.3)]),walk)
grass=Image.new('L',(W,H));mud=Image.new('L',(W,H));gravel=Image.new('L',(W,H))
for pts,width in [([(49,99),(49,91),(48,85),(46,77),(43,71),(39,65),(35,61)],42), ([(79,99),(77,91),(74,81),(72,73),(69,65),(67,61)],47), ([(29,47),(32,50),(38,51),(41,48)],65), ([(61,53),(58,47),(56,44)],32), ([(52,20),(56,15),(62,11)],22)]:stroke(grass,pts,width)
for pts,width in [([(51,38),(49,36),(48,34)],38), ([(59,41),(57,40),(55,38)],43), ([(57,98),(57,90),(56,84)],26), ([(64,97),(63,89),(61,82),(57,74)],22), ([(34,46),(33,48)],23)]:stroke(mud,pts,width)
for pts,width in [([(49,59),(47,53),(46,48),(48,42)],27), ([(68,77),(66,72),(62,67)],27), ([(54,21),(58,16)],25)]:stroke(gravel,pts,width)
mud=ImageChops.subtract(ImageChops.darker(mud,walk),wood)
gravel=ImageChops.subtract(ImageChops.darker(gravel,walk),ImageChops.lighter(mud,wood))
grass=ImageChops.subtract(ImageChops.darker(grass,walk),ImageChops.lighter(wood,ImageChops.lighter(mud,gravel)))
dirt=ImageChops.subtract(walk,ImageChops.lighter(wood,ImageChops.lighter(grass,ImageChops.lighter(mud,gravel))))
def surface(kind,ru,uk,mask,x,y,volume):
    return dict(id='route-village-surface-'+kind,name=ru,nameUk=uk,x=x,y=y,enabled=True,markerVisible=False,boardWidth=24,boardHeight=16,surface=kind,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=volume,areaBitmap=bitmap(kind+'-mask',mask))
zones=[surface('dirt','Земля на дороге','Земля на дорозі',dirt,55,62,.09),surface('grass','Низкая трава на обочинах','Низька трава на узбіччях',grass,35,51,.085),surface('mud','Сырой берег и колеи','Вологий берег і колії',mud,57,89,.10),surface('gravel','Камешки на дороге','Камінці на дорозі',gravel,48,53,.075),surface('wood','Доски мостика','Дошки містка',wood,53,28,.13)]
block=copy.deepcopy(old['route-village-left']);block.pop('points');block.update(id='route-village-banks',name='Вода, густой камыш и камни',nameUk='Вода, густий очерет і каміння',x=20,y=40,areaBitmap=bitmap('blocked-mask',blocked));zones.append(block)
for id,x,y in [('route-village-path-water',72,38),('route-village-stream-left',35,28)]:
    z=copy.deepcopy(old['route-village-path-water']);z.update(id=id,x=x,y=y,**{'global':False},radiusCells=6,volume=.035,attenuation=1.8,resume=True);zones.append(z)
zones.append(copy.deepcopy(old['route-village-bridge-memories']))
gate=copy.deepcopy(old['village-enter-street']);gate.update(mode='passage',x=56,y=20,points=[[52,18.7],[61,18.7],[61,21.5],[52,21.5]]);zones.append(gate)
story['zones']=zones
positions={'route-martyuk-token':(55.8,53),'route-point-bucket':(59.5,39.5),'worm-point-route-village-path-1':(60.5,80),'worm-point-route-village-path-2':(33.5,47.5)}
for t in s['tokens']:
    if t['id'] in positions:t['x'],t['y']=positions[t['id']]
stump=copy.deepcopy(next(t for t in s['tokens'] if t['id']=='route-point-bucket'))
stump.update(id='route-point-village-stump',name='Пень у дороги',nameUk='Пень біля дороги',x=69.8,y=54.1,entryId='route-village-stump',interactionRadiusScale=1.7);s['tokens'].append(stump)
# A single optional observation: visible object, no new history, rewards or quest.
n=copy.deepcopy(next(n for n in p['nodes'] if n['id']=='route-village-bucket'))
n.update(id='route-village-stump',title='Пень у дороги',titleUk='Пень біля дороги',x=1010,y=4400,text='Корни торчат из земли. Ещё шаг в сторону — и зацеплюсь ногой.',textUk='Коріння стирчить із землі. Ще крок убік — і зачеплюся ногою.',emotion='weary',slides=[]);p['nodes'].append(n)
for e in story['decorations']:
    if e['kind']=='groundLeaves':e.update(x=67,y=67,size=210,height=130,count=4,opacity=.5)
    elif e['kind']=='fallingLeaves':e.update(x=12,y=49,size=150,height=280,count=3,opacity=.55)
    elif e['kind']=='swampMist':e.update(x=79,y=42,size=500,height=150,count=5,opacity=.22,speed=.45,particleSize=115)
    elif e['kind']=='worms':e.update(x=60.5,y=80,size=38,height=27,count=2,opacity=.65)
    elif e['kind']=='beetles':e.update(x=35,y=51,size=65,height=40,count=2,opacity=.65)
    elif e['kind']=='reedFluff':e.update(x=26,y=33,size=350,height=170,count=7,opacity=.5,speed=.55,particleSize=3.7)
    elif e['kind']=='gnats':e.update(x=77,y=41,size=160,height=60,count=6,opacity=.35)
for i,x,y in [(1,31,29),(2,79,44)]:
    story['decorations'].append(dict(id='route-village-ripples-'+str(i),kind='ripples',name='Круги на ручье '+str(i),nameUk='Кола на струмку '+str(i),x=x,y=y,size=85,height=32,count=3,opacity=.26,speed=.5,particleSize=18,enabled=True))
next(n for n in p['nodes'] if n['id']=='route-martyuk')['beforeActions'][0]['points']=[[50,40],[46,36]]
next(t for t in s['tokens'] if t['id']=='route-martyuk-token')['size']=108
if p['activeSceneId']==SID:p['scene']=copy.deepcopy(s)
for a,b in zip(before['episode']['nodes'],p['nodes']):
    if a['id']!='route-martyuk':assert a==b
    else:assert {k:v for k,v in a.items() if k!='beforeActions'}=={k:v for k,v in b.items() if k!='beforeActions'}
for a,b in zip(before['episode']['scenes'],p['scenes']):
    if a['id']!=SID:assert a==b
assert all(p[k]==v for k,v in before['episode'].items() if k not in {'scenes','scene','nodes'})
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
preview=Image.open(ROOT/s['layers'][0]['image']).convert('RGBA')
for mask,color,opacity in [(blocked,(194,47,43),65),(dirt,(224,180,82),40),(grass,(69,187,84),110),(mud,(75,139,218),125),(gravel,(215,216,222),120),(wood,(173,114,222),120)]:
    overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(mask.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
d=ImageDraw.Draw(preview)
for t in s['tokens']:
    x,y=t['x']*W/100,t['y']*H/100;d.ellipse((x-9,y-9,x+9,y+9),fill='#12261b',outline='#ffe5a1',width=2)
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=92)
print('Prepared scene 11: five surfaces, two local water emitters, six brush masks, one optional inspection.')

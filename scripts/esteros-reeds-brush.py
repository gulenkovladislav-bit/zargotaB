#!/usr/bin/env python3
"""Brush terrain for the inspected Tall Reeds scene; preserve story and encounter."""
import base64, copy, io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/tall-reeds-brush-review'
SOURCE=OUT/'before.exchange.json'
W,H=1536,1024
SCENE='scene-esteros-route-reeds'
def pixels(points):
    return [(x * W / 100, y * H / 100) for x, y in points]

def smooth(points):
    """Interpolate the hand-traced contour, without snapping to editor cells."""
    p = [points[0]] + points + [points[-1]]
    result = []
    for i in range(1, len(p)-2):
        a,b,c,d = p[i-1:i+3]
        for n in range(12):
            t=n/12
            result.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in (0,1)))
    return result+[points[-1]]

def filled(points):
    im=Image.new('L',(W,H))
    ImageDraw.Draw(im).polygon(pixels(points),fill=255)
    return im

def stroke(im, points, width):
    pts=pixels(smooth(points));draw=ImageDraw.Draw(im)
    draw.line(pts,fill=255,width=width,joint='curve')
    r=width/2
    for x,y in pts:draw.ellipse((x-r,y-r,x+r,y+r),fill=255)

def bitmap(name, alpha):
    im=Image.new('RGBA',(W,H),(255,255,255,0));im.putalpha(alpha)
    stream=io.BytesIO();im.save(stream,format='PNG',optimize=True)
    (OUT/(name+'.png')).write_bytes(stream.getvalue())
    return {'format':'png','width':W,'height':H,'data':base64.b64encode(stream.getvalue()).decode()}

before=json.loads(SOURCE.read_text());after=copy.deepcopy(before)
p=after['episode'];record=next(s for s in p['scenes'] if s['id']==SCENE)
scene=record['scene'];story=scene['story'];old={z['id']:z for z in story['zones']}
# Main track and its left fork. Low tufts remain walkable; tall reed beds do not.
left=[(45,0),(45,9),(47,17),(46,23),(43,28),(39,33),(34,36),(29,41),(29,46),(32,50),(36,54),(37,61),(39,67),(43,72),(44,78),(45,86),(45,93),(46,100)]
right=[(51,0),(52,9),(55,17),(57,25),(57,30),(59,35),(61,38),(65,41),(68,45),(72,49),(70,54),(66,57),(64,62),(62,69),(62,74),(59,80),(58,86),(59,93),(61,100)]
walk=filled(smooth(left)+list(reversed(smooth(right))))
fork=filled(smooth([(7,0),(10,8),(15,16),(21,22),(26,27),(31,32),(35,38)])+list(reversed(smooth([(14,0),(16,8),(21,14),(26,19),(33,25),(38,29),(44,34)]))))
walk=ImageChops.lighter(walk,fork)
# Small grassy recesses off the path, without opening the water or rock faces.
for pts in [[(32,48),(28,52),(30,59),(36,64),(39,61),(38,54)],[(43,68),(39,68),(39,73),(43,77),(47,78)],[(58,58),(66,57),(68,62),(64,66),(60,66)]]:
    walk=ImageChops.lighter(walk,filled(smooth(pts+[pts[0]])))
rocks=Image.new('L',(W,H));d=ImageDraw.Draw(rocks)
for x,y,rx,ry in [(35.8,26,5,3),(25.8,39.2,3.8,4),(67.2,66,3,3),(60,80,3,3),(37,80,5,4),(60.5,48,1.3,1.2)]:
    d.ellipse(((x-rx)*W/100,(y-ry)*H/100,(x+rx)*W/100,(y+ry)*H/100),fill=255)
walk=ImageChops.subtract(walk,rocks)
blocked=ImageChops.invert(walk)
dirt=Image.new('L',(W,H))
stroke(dirt,[(49,102),(50,92),(52,83),(54,74),(51,64),(51,56),(48,49),(44,42),(43,37),(48,30),(52,23),(49,13),(48,-2)],85)
stroke(dirt,[(43,37),(35,31),(28,25),(20,17),(13,8),(10,-2)],48)
stroke(dirt,[(45,44),(53,43),(60,46),(68,50)],68)
dirt=ImageChops.darker(dirt,walk)
grass=Image.new('L',(W,H))
# Trace actual short grass instead of labelling all earth outside the centreline.
for pts,width in [([(44,99),(45,91),(44,85),(44,77),(42,71),(39,66)],46),
                  ([(60,99),(58,91),(58,86)],38),
                  ([(59,76),(61,72),(60,65),(63,62)],70),
                  ([(30,52),(33,54),(39,53),(42,51)],58),
                  ([(30,46),(33,43),(36,42)],42),
                  ([(57,35),(56,31),(55,27),(54,21)],35),
                  ([(44,29),(46,25),(46,20)],27),
                  ([(11,6),(16,14),(23,21),(30,27)],20)]:stroke(grass,pts,width)
grass=ImageChops.darker(grass,walk)
mud=Image.new('L',(W,H))
stroke(mud,[(61,44),(65,47),(69,50),(66,54)],45)
stroke(mud,[(47,77),(47,74),(47,72)],33)
stroke(mud,[(58,57),(59,55),(60,53)],38)
mud=ImageChops.darker(mud,walk)
gravel=Image.new('L',(W,H))
stroke(gravel,[(49,86),(50,82),(51,79)],25)
stroke(gravel,[(42,39),(44,36),(47,32)],30)
gravel=ImageChops.subtract(ImageChops.darker(gravel,walk),mud)
grass=ImageChops.subtract(grass,ImageChops.lighter(mud,gravel))
dirt=ImageChops.subtract(walk,ImageChops.lighter(grass,ImageChops.lighter(mud,gravel)))

def surface(id,ru,uk,kind,mask,x,y,volume):
    z={'id':id,'name':ru,'nameUk':uk,'x':x,'y':y,'enabled':True,'markerVisible':False,'boardWidth':24,'boardHeight':16,'surface':kind,'surfaceEffects':kind=='grass','surfaceSoundEnabled':True,'surfaceVolume':volume,'areaBitmap':bitmap(kind+'-mask',mask)}
    if kind=='grass':z['surfaceReactBackground']=True
    return z
zones=[surface('route-reeds-dirt','Земля на развилке','Земля на роздоріжжі','dirt',dirt,51,64,.09),
       surface('route-reeds-gravel','Камешки на тропе','Камінці на стежці','gravel',gravel,44,36,.08),
       surface('route-reeds-fringe','Низкая трава у тропинок','Низька трава біля стежок','grass',grass,37,59,.10),
       surface('route-reeds-steps','Сырая земля и берег','Волога земля та берег','mud',mud,64,50,.09)]
block=copy.deepcopy(old['route-reeds-left']);block.pop('points',None)
block.update(id='route-reeds-banks',name='Вода, камни и густой камыш',nameUk='Вода, каміння та густий очерет',x=23,y=65,areaBitmap=bitmap('blocked-mask',blocked))
zones.append(block)
water=copy.deepcopy(old['route-reeds-water']);water.update({'global':False,'x':83,'y':36,'radiusCells':7,'volume':.045,'attenuation':1.6,'resume':True});zones.append(water)
# Preserve the existing enemy encounter exactly, pending the next task.
zones.append(copy.deepcopy(old['route-lurker-trigger']));story['zones']=zones
locations={'route-point-net':(35.5,56),'route-point-pool':(69,49),'worm-point-route-reeds-1':(47,75),'worm-point-route-reeds-2':(59,55)}
for token in scene['tokens']:
    if token['id'] in locations:
        token['x'],token['y']=locations[token['id']];token['interactionRadiusScale']=1
for e in story['decorations']:
    if e['kind']=='groundLeaves':e.update(x=49,y=74,size=170,height=100,count=4,opacity=.45)
    elif e['kind']=='swampMist':e.update(x=51,y=50,size=1460,height=430,count=6,opacity=.25,speed=.5,particleSize=170)
    elif e['kind']=='beetles':e.update(x=38,y=60,size=65,height=45,count=2,opacity=.65)
    elif e['kind']=='reedFluff':e.update(x=33,y=30,size=420,height=270,count=10,opacity=.65,speed=.6,particleSize=4.5)
    elif e['kind']=='gnats':e.update(x=83,y=36,size=180,height=130,count=8,opacity=.45)
fluff=copy.deepcopy(next(e for e in story['decorations'] if e['kind']=='reedFluff'))
fluff.update(id='route-reeds-fluff-right',name='Пух над правой обочиной',nameUk='Пух над правим узбіччям',x=72,y=70,size=330,height=230,count=7)
story['decorations'].append(fluff)
for i,x,y,size,height in [(1,80,28,85,38),(2,87,41,100,45)]:
    story['decorations'].append({'id':'route-reeds-ripples-'+str(i),'kind':'ripples','name':'Круги на воде '+str(i),'nameUk':'Кола на воді '+str(i),'x':x,'y':y,'size':size,'height':height,'count':4,'opacity':.32,'speed':.55,'particleSize':20,'enabled':True})
if p['activeSceneId']==SCENE:p['scene']=copy.deepcopy(scene)
assert p['nodes']==before['episode']['nodes']
assert next(t for t in scene['tokens'] if t['id']=='route-lurker-token')==next(t for t in next(s for s in before['episode']['scenes'] if s['id']==SCENE)['scene']['tokens'] if t['id']=='route-lurker-token')
assert next(z for z in zones if z['id']=='route-lurker-trigger')==old['route-lurker-trigger']
for a,b in zip(before['episode']['scenes'],p['scenes']):
    if a['id']!=SCENE:assert a==b
assert all(p[k]==v for k,v in before['episode'].items() if k not in {'scenes','scene'})
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2))
(OUT/'episode.json').write_text(json.dumps({'format':'zargota-story','version':1,'episode':p},ensure_ascii=False,indent=2))
preview=Image.open(ROOT/scene['layers'][0]['image']).convert('RGBA')
for mask,color,opacity in [(blocked,(194,47,43),70),(dirt,(224,180,82),50),(grass,(69,187,84),105),(mud,(75,139,218),125),(gravel,(215,216,222),105)]:
    overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(mask.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
draw=ImageDraw.Draw(preview)
for i,(id,(x,y)) in enumerate(locations.items(),1):
    px,py=x*W/100,y*H/100;draw.ellipse((px-14,py-14,px+14,py+14),fill='#13231d',outline='#ffe6a1',width=2);draw.text((px-3,py-6),str(i),fill='white')
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=93)
print(json.dumps({'scene':SCENE,'masks':5,'zones':len(zones),'markers':locations,'enemy_and_dialogue_unchanged':True},ensure_ascii=False))


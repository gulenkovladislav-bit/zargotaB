#!/usr/bin/env python3
"""Build editable terrain masks for the inspected live quarantine scene only."""
import base64
import copy
import io
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/blocked-road-brush-review'
SOURCE = OUT / 'before.exchange.json'
W, H = 1536, 1024
SCENE = 'scene-esteros-route-quarantine'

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

# Edges follow dry earth and low grassy shoulders, leaving rocks, deep water,
# dense reeds and the quarantine rope outside the walking corridor.
left=[(40,0),(40,25),(39,28),(38,31),(36,34),(34,37),(32,40),(30.5,43),(30,46),(30.5,49),(31,52),(32,55),(33,58),(34,61),(36.5,64),(38,67),(40,70),(41,72),(43,75),(44.5,77),(46,80),(46,85),(44.5,90),(42,95),(39.5,100)]
right=[(62,0),(62,25),(63,28),(64,31),(62.8,34),(62,37),(61,40),(59,43),(57,46),(58,49),(59.5,52),(61.5,55),(63,58),(65,61),(67,64),(69.5,67),(71,70),(72,73),(74,76),(75,80),(75,84),(73,87),(75,90),(76,95),(76,100)]
lcurve,rcurve=smooth(left),smooth(right)
leftmask=filled([(0,0)]+lcurve+[(0,100)])
rightmask=filled([(100,0)]+rcurve+[(100,100)])
rope=smooth([(32,18),(38,20),(45,22.5),(53,23.5),(60,21),(67,20.5)])
ropemask=filled([(32,0),(67,0)]+list(reversed(rope)))
blocked=ImageChops.lighter(ImageChops.lighter(leftmask,rightmask),ropemask)
walk=ImageChops.invert(blocked)

grass=Image.new('L',(W,H))
stroke(grass,[(x+.7,y) for x,y in left if y>=28],38)
stroke(grass,[(x-.7,y) for x,y in right if y>=28],42)
# Low tufts in the centre ridge are present in the background itself.
stroke(grass,[(51,59),(53,63),(54.5,65)],24)
grass=ImageChops.darker(grass,walk)
mud=Image.new('L',(W,H))
stroke(mud,[(57,102),(59,94),(59,86),(56.5,79),(52.5,72),(47.5,65),(43,58),(39.5,52),(38,46),(40,40),(43,35),(46,30),(48,27)],24)
stroke(mud,[(68,102),(69,94),(67.5,86),(64.5,79),(60,72),(55,65),(50,58),(46,52),(45,46),(47,40),(49,35),(51,30)],20)
stroke(mud,[(45.5,75),(45.5,72.5),(44.5,70)],53)
stroke(mud,[(55,44),(56.5,47),(56,50)],48)
mud=ImageChops.darker(mud,walk)
grass=ImageChops.subtract(grass,mud)
gravel=Image.new('L',(W,H))
stroke(gravel,[(47,91),(48.5,88),(49,85)],40)
stroke(gravel,[(64,68),(67,70),(69.5,74)],30)
stroke(gravel,[(36,38),(38,35),(41,32)],29)
gravel=ImageChops.subtract(ImageChops.darker(gravel,walk),ImageChops.lighter(grass,mud))
dirt=ImageChops.subtract(walk,ImageChops.lighter(ImageChops.lighter(grass,mud),gravel))

def surface(id,ru,uk,kind,mask,x,y,volume,effects=False):
    return {'id':id,'name':ru,'nameUk':uk,'x':x,'y':y,'enabled':True,'markerVisible':False,'boardWidth':24,'boardHeight':16,'surface':kind,'surfaceEffects':effects,'surfaceSoundEnabled':True,'surfaceVolume':volume,'areaBitmap':bitmap(kind+'-mask',mask)}

zones=[surface('route-quarantine-dirt','Утоптанная дорога','Втоптана дорога','dirt',dirt,62,91,.13),
       surface('route-quarantine-gravel','Камни на дороге','Каміння на дорозі','gravel',gravel,67,70,.12),
       surface('route-quarantine-grass','Трава на обочинах','Трава на узбіччях','grass',grass,33,55,.12,True),
       surface('route-quarantine-steps','Мокрые колеи и земля','Мокрі колії та земля','mud',mud,48,64,.16)]
for id,mask,anchor in [('route-quarantine-left',leftmask,(21,58)),('route-quarantine-right',rightmask,(85,31)),('route-quarantine-rope',ropemask,(48,17))]:
    z=copy.deepcopy(old[id]);z.pop('points',None);z['areaBitmap']=bitmap(id+'-mask',mask);z['x'],z['y']=anchor;zones.append(z)
water=copy.deepcopy(old['route-quarantine-water']);water.update(x=83,y=56,global_=False)
water.pop('global_',None);water.update({'global':False,'volume':.065,'radiusCells':8,'attenuation':1.5,'resume':True})
zones.append(water)
waterleft=copy.deepcopy(water);waterleft.update(id='route-quarantine-water-left',name='Вода слева от дороги',nameUk='Вода ліворуч від дороги',x=22,y=43,volume=.05,radiusCells=7)
zones.append(waterleft)
zones.append({'id':'route-quarantine-reeds','name':'Шелест камыша','nameUk':'Шелест очерету','x':69,'y':57,'spatial':True,'enabled':True,'markerVisible':False,'loop':False,'resume':False,'radiusCells':5.5,'attenuation':1.7,'volume':.022,'sound':'assets/stories/audio/esteros/route-v1/reeds-rush.wav','boardWidth':24,'boardHeight':16})
story['zones']=zones
locations={'route-point-sign':(63.5,24.5),'route-point-bowl':(57,34),'worm-point-route-quarantine-1':(45.5,72.5),'worm-point-route-quarantine-2':(56.5,47)}
for token in scene['tokens']:
    if token['id'] in locations:
        token['x'],token['y']=locations[token['id']]
        token['interactionRadiusScale']=1
for effect in story.get('decorations',[]):
    if effect['kind']=='worms':effect.update(x=45.5,y=72.5)
if p['activeSceneId']==SCENE:p['scene']=copy.deepcopy(scene)

# Scope proof: author dialogue, IDs, quest flags, rewards and all other scenes remain exact.
assert p['nodes']==before['episode']['nodes']
for a,b in zip(before['episode']['scenes'],p['scenes']):
    if a['id']!=SCENE:assert a==b
allowed={'scenes','scene'}
assert all(p[k]==v for k,v in before['episode'].items() if k not in allowed)
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2))
(OUT/'episode.json').write_text(json.dumps({'format':'zargota-story','version':1,'episode':p},ensure_ascii=False,indent=2))

background=Image.open(ROOT/scene['layers'][0]['image']).convert('RGBA')
preview=background.copy()
for mask,color,opacity in [(blocked,(194,47,43),75),(dirt,(224,180,82),55),(grass,(69,187,84),110),(mud,(75,139,218),125),(gravel,(215,216,222),105)]:
    overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(mask.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
draw=ImageDraw.Draw(preview)
for i,(id,(x,y)) in enumerate(locations.items(),1):
    px,py=x*W/100,y*H/100;draw.ellipse((px-14,py-14,px+14,py+14),fill='#13231d',outline='#ffe6a1',width=2);draw.text((px-3,py-6),str(i),fill='white')
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=93)
print(json.dumps({'scene':SCENE,'mask_count':7,'zones':len(zones),'markers':locations,'dialogues_unchanged':True,'other_scenes_unchanged':True},ensure_ascii=False))

#!/usr/bin/env python3
"""Scene 3: street terrain, accessible inspections and restrained atmosphere."""
import base64, copy, io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/gnilushino-street-review'
W,H=1536,1024
SID='scene-esteros-gnilushino'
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
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);p=after['episode'];s=next(r['scene'] for r in p['scenes'] if r['id']==SID);st=s['story'];old={z['id']:z for z in st['zones']}
left=[(45,100),(45,92),(43,84),(43,77),(44,70),(43,64),(43,60),(42,55),(43,50),(45,45),(47,40),(47,34),(47,30),(48,26),(51,22),(54,18),(56,14),(59,10),(62,6),(63,0)]
right=[(74,100),(73,93),(72,86),(72,81),(74,78),(73,72),(71,65),(71,60),(70,56),(70,51),(69,47),(66,42),(64,37),(63,32),(62,29),(63,25),(65,20),(67,15),(69,9),(70,4),(70,0)]
walk=filled(smooth(left)+list(reversed(smooth(right))))
for pts in [[(44,56),(40,54),(36,53),(32,54),(27,54),(22,54),(19,56),(23,59),(30,60),(37,61),(42,64),(47,64)],[(70,77),(76,76),(80,76),(85,76),(89,75),(94,74),(95,78),(90,81),(84,81),(78,82),(71,84)],[(54,21),(48,20),(43,18),(42,16),(46,15),(51,16),(55,18),(59,20)],[(63,25),(68,24),(73,26),(77,25),(78,23),(74,21),(68,19),(65,20)]]:walk=ImageChops.lighter(walk,filled(smooth(pts+[pts[0]])))
# Fence lines, house walls and the deep drainage remain outside the painted paths.
blocked=ImageChops.invert(walk);wood=Image.new('L',(W,H))
for pts in [[(60,90),(67,89),(70,94),(63,96)],[(60,43),(66,44),(66,47),(60,46)],[(51,27),(58,29),(57,31),(50,29)],[(19,55),(24,53),(28,56),(23,59)],[(48,14),(54,15),(56,18),(50,19)],[(89,73),(95,75),(93,79),(88,77)]]:wood=ImageChops.lighter(wood,filled(pts))
wood=ImageChops.darker(wood,walk)
grass=Image.new('L',(W,H));mud=Image.new('L',(W,H));water=Image.new('L',(W,H));gravel=Image.new('L',(W,H))
for pts,width in [([(72,98),(70,91),(68,85),(69,80)],38), ([(68,70),(69,65),(69,59),(68,54)],29), ([(43,66),(45,72),(44,78)],26), ([(38,54),(42,56)],23), ([(63,32),(64,38),(66,43)],24)]:stroke(grass,pts,width)
for pts,width in [([(51,99),(50,90),(50,81),(53,72),(58,64),(62,58),(64,49),(63,39),(60,31),(57,25),(59,18),(64,9),(67,0)],29), ([(69,99),(67,89),(64,80)],24), ([(29,57),(35,58),(42,59)],29), ([(76,79),(83,78),(88,77)],25)]:stroke(mud,pts,width)
for pts,width in [([(47,80),(48,75),(48,72)],30), ([(50,68),(52,65),(54,61)],25), ([(53,51),(55,48)],23), ([(61,37),(61,35)],24), ([(63,97),(61,99)],28)]:stroke(water,pts,width)
for pts,width in [([(58,86),(58,82),(60,77)],32), ([(56,60),(59,57)],24), ([(51,38),(52,35)],29)]:stroke(gravel,pts,width)
used=wood
for name in ['water','mud','gravel','grass']:
 mask=ImageChops.subtract(ImageChops.darker(globals()[name],walk),used);globals()[name]=mask;used=ImageChops.lighter(used,mask)
dirt=ImageChops.subtract(walk,used)
def surface(kind,ru,uk,mask,x,y,volume):
 return dict(id='village-street-surface-'+kind,name=ru,nameUk=uk,x=x,y=y,enabled=True,markerVisible=False,boardWidth=24,boardHeight=16,surface=kind,surfaceEffects=False,surfaceReactBackground=False,surfaceSoundEnabled=True,surfaceVolume=volume,areaBitmap=bitmap(kind+'-mask',mask))
zones=[surface('dirt','Утоптанная улица','Утоптана вулиця',dirt,57,70,.085),surface('mud','Мокрые колеи','Мокрі колії',mud,50,83,.09),surface('grass','Трава у оград','Трава біля огорож',grass,69,62,.075),surface('gravel','Камешки под ногами','Камінці під ногами',gravel,58,82,.07),surface('wood','Доски и крыльца','Дошки та ґанки',wood,64,93,.12),surface('water','Мелкие лужи на дороге','Мілкі калюжі на дорозі',water,48,75,.075)]
zones.append(dict(id='village-street-banks',name='Дома, ограды и глубокая канава',nameUk='Хати, огорожі й глибока канава',x=24,y=75,enabled=True,markerVisible=False,blocked=True,boardWidth=24,boardHeight=16,blockedMessage='Здесь ограда, вода или стена. Нужно обойти по улице.',blockedMessageUk='Тут огорожа, вода або стіна. Треба обійти вулицею.',areaBitmap=bitmap('blocked-mask',blocked)))
for id in ['village-to-bridge','village-to-well']:
 z=copy.deepcopy(old[id]);z['mode']='passage';zones.append(z)
zones.append(copy.deepcopy(old['village-mora-air']))
zones.append(dict(id='village-street-drain-sound',name='Вода в придорожной канаве',nameUk='Вода в придорожній канаві',x=28,y=80,boardWidth=24,boardHeight=16,enabled=True,markerVisible=False,spatial=True,loop=True,radiusCells=6,attenuation=2,volume=.028,resume=True,sound='assets/stories/audio/esteros/shore-water-soft-loop.wav',**{'global':False}))
zones.append(dict(id='village-street-board-creak',name='Скрип мокрого настила',nameUk='Рипіння мокрого настилу',x=64,y=93,enabled=True,markerVisible=False,mode='enter',once=False,areaBitmap=copy.deepcopy(next(z for z in zones if z.get('surface')=='wood')['areaBitmap']),sound='assets/stories/Evan/audio/wooden-stair-creak-v1.wav',volume=.11))
st['zones']=zones;st['cameraFit']='contain-wide'
placements={'village-mora-cloth':(23,47,1.6),'village-mora-cough':(93.5,66,2),'village-mora-scrape':(51.8,9.8,1.5),'village-mora-blows':(79,18,1.6),'village-mora-empty-bowls':(30.5,52.2,1.3),'village-mora-empty-bench':(30.7,44.7,1.5),'village-mora-boarded-door':(42,11.8,1.5)}
for t in s['tokens']:
 if t['id'] in placements:
  t['x'],t['y'],t['interactionRadiusScale']=placements[t['id']];t.update(hideAfterInteraction=False,keepInteractionMarker=True,markerSize=27)
nodes={n['id']:n for n in p['nodes']}
# Preserve the author's live RU/UK prose, including their newer Ukrainian edits.
# Remove only a truly empty final page, which otherwise creates a blank beat.
bench=nodes['village-mora-empty-bench'];bench['slides']=[b for b in bench['slides'] if b.get('text','').strip() or b.get('textUk','').strip()]
def thought(id,ru,uk,title,titleuk):
 return dict(id=id,kind='dialogue',title=title,titleUk=titleuk,text=ru,textUk=uk,speaker='esteros-child-thoughts',emotion='weary',showPortrait=True,portraitOverride=False,editorSceneId=SID,links=[],slides=[],textSpeed=43,textAnimation='typewriter',imageMotion='none',branchOverride=True,x=1420,y=4800+len(p['nodes'])*4)
repeats={
 'cloth':('Тряпка всё ещё здесь. Не буду трогать.','Ганчірка досі тут. Не чіпатиму.'),
 'cough':('Отойду от двери. Пусть не думают, что я принёс воду.','Відійду від дверей. Нехай не думають, що я приніс води.'),
 'scrape':('Не хочу больше стоять под этим окном.','Не хочу більше стояти під цим вікном.'),
 'blows':('Я всё ещё не решаюсь постучать.','Я досі не наважуюся постукати.'),
 'empty-bowls':('Миски так и стоят. Лучше обойду, чтобы не задеть.','Миски так і стоять. Краще обійду, щоб не зачепити.'),
 'empty-bench':('Садиться не хочется.','Сідати не хочеться.'),
 'boarded-door':('Эти доски изнутри не отодвинуть.','Ці дошки зсередини не відсунути.')}
for key,(ru,uk) in repeats.items():
 original=nodes['village-mora-'+key];id=original['id']+'-revisit';assert not original.get('repeatRoutes')
 original['repeatRoutes']=[dict(requires=original['afterEffect'],to=id)]
 p['nodes'].append(thought(id,ru,uk,original['title'],original['titleUk']))
for key,x,y,title,titleuk,ru,uk,second,secondUk in [
 ('planks',64.5,92,'Доски через лужу','Дошки через калюжу','Доски лежат прямо в колее. В щели между ними видна вода.','Дошки лежать просто в колії. У щілинах між ними видно воду.','По середине ещё можно пройти. Только не наступать на край.','Посередині ще можна пройти. Тільки не наступати на край.'),
 ('drain',42,78,'Придорожная канава','Придорожня канава','Между камнями застряли листья и щепки. Вода едва движется.','Між камінням застрягли листя й тріски. Вода ледь рухається.','Отсюда тоже тянет гнилью. Вернусь на дорогу.','Звідси теж тягне гниллю. Повернуся на дорогу.')]:
 id='village-street-'+key;n=thought(id,ru,uk,title,titleuk);n.update(speaker='village-mora-narrator',emotion='',showPortrait=False,afterEffect=id+'-read',slides=[dict(text=second,textUk=secondUk,speaker='esteros-child-thoughts',emotion='weary',showPortrait=True,portraitOverride=False)])
 n['repeatRoutes']=[dict(requires=id+'-read',to=id+'-revisit')];p['nodes'].append(n);p['nodes'].append(thought(id+'-revisit',second,secondUk,title,titleuk))
 s['tokens'].append(dict(id=id,type='note',name=title,nameUk=titleuk,x=x,y=y,size=32,markerSize=27,entryId=id,visible=True,opacity=1,hideAfterInteraction=False,keepInteractionMarker=True,interactionRadiusScale=1))
for e in st['decorations']:
 if e['kind']=='fallingLeaves':e.update(x=79,y=30,size=155,height=140,count=3,opacity=.48,speed=.45,particleSize=6)
 elif e['kind']=='groundLeaves':e.update(x=59,y=62,size=180,height=90,count=3,opacity=.45,speed=.4)
 elif e['kind']=='swampMist':e.update(x=26,y=80,size=350,height=135,count=4,opacity=.17,speed=.35,particleSize=110)
 elif e['kind']=='beetles':e.update(x=69,y=68,size=60,height=38,count=2,opacity=.6,speed=.55)
 elif e['kind']=='roofDrips':e.update(x=29,y=38,size=160,height=95,count=3,opacity=.4,speed=.45)
 elif e['kind']=='waterBubbles':e.update(x=22,y=81,size=125,height=45,count=2,opacity=.3,speed=.4)
 elif e['kind']=='reedFluff':e.update(x=84,y=85,size=180,height=100,count=4,opacity=.43,speed=.4,particleSize=3.5)
for i,x,y,size,height in [(1,32,81,70,24),(2,48,76,36,16),(3,54,48,32,13)]:
 st['decorations'].append(dict(id='village-street-ripples-'+str(i),kind='ripples',name='Рябь в воде '+str(i),nameUk='Брижі у воді '+str(i),x=x,y=y,size=size,height=height,count=2,opacity=.23,speed=.4,particleSize=14,enabled=True))
# The right roof has its own sparse drips; no rain sheet, grass warp or surf effect.
st['decorations'].append(dict(id='village-street-right-drips',kind='roofDrips',name='Капли у правого крыльца',nameUk='Краплі біля правого ґанку',x=91,y=57,size=105,height=120,count=2,opacity=.33,speed=.4,particleSize=2.5,enabled=True))
if p['activeSceneId']==SID:p['scene']=copy.deepcopy(s)
for a,b in zip(before['episode']['scenes'],p['scenes']):
 if a['id']!=SID:assert a==b
for a,b in zip(before['episode']['nodes'],p['nodes']):
 assert a['id']==b['id']
 if a['id'] not in placements:assert a==b
 else:
  expected=copy.deepcopy(a);expected['repeatRoutes']=b['repeatRoutes']
  if a['id']=='village-mora-empty-bench':expected['slides']=[x for x in a['slides'] if x.get('text','').strip() or x.get('textUk','').strip()]
  assert expected==b
assert all(p[k]==v for k,v in before['episode'].items() if k not in {'scene','scenes','nodes'})
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
preview=Image.open(ROOT/s['layers'][0]['image']).convert('RGBA')
for mask,color,opacity in [(blocked,(194,47,43),62),(dirt,(224,180,82),35),(grass,(69,187,84),105),(mud,(94,74,148),120),(water,(75,139,218),125),(gravel,(215,216,222),110),(wood,(196,115,47),120)]:
 overlay=Image.new('RGBA',(W,H),color+(0,));overlay.putalpha(mask.point(lambda v:v*opacity//255));preview=Image.alpha_composite(preview,overlay)
d=ImageDraw.Draw(preview)
for t in s['tokens']:
 x,y=t['x']*W/100,t['y']*H/100;d.ellipse((x-9,y-9,x+9,y+9),fill='#12261b',outline='#ffe5a1',width=2)
preview.convert('RGB').save(OUT/'zone-overview.jpg',quality=92)
print('Scene 3 ready: nine revisitable inspections, six surfaces, local canal audio, restrained animations; original prose retained.')

#!/usr/bin/env python3
"""Guarded update of the author's current reeds scene; no stale episode replacement."""
import copy,json,sys
from pathlib import Path
source,target=map(Path,sys.argv[1:3]);before=json.loads(source.read_text());after=copy.deepcopy(before);p=after['episode'];sid='scene-esteros-route-reeds'
s=next(r['scene'] for r in p['scenes'] if r['id']==sid);nodes={n['id']:n for n in p['nodes']}
assert nodes['route-reeds-passage-notice']['afterEffect']=='route-grove-noticed'
cfg=s['story']['tokenAmbush'];cfg.update(mode='road',roadOrigin={'x':66,'y':66},patrol=[{'x':45,'y':63},{'x':57,'y':63}],guardLine={'y':63,'left':27,'right':74},attackRadius=175,damage=1,revealNodeId='route-reeds-road-blocked',warnSound='assets/stories/audio/esteros/route-v1/reeds-rush.wav',attackSound='assets/stories/audio/esteros/snake-bite-01-tight.wav',cueSounds=['assets/stories/audio/surfaces/recorded-v1/water-02.wav','assets/stories/audio/surfaces/recorded-v1/grass-03.wav','assets/stories/audio/esteros/route-v1/reeds-rush.wav'],blocked='Оно перекрыло тропу. К деревьям ещё можно пройти.',blockedUk='Воно перекрило стежку. До дерев ще можна пройти.')
# Reading is safe; the ambush starts after the observation, in exploration time.
for key in ['route-reeds-net','route-reeds-water']:
 nodes[key]['afterEffect']='route-lurker-awake'
 nodes[key]['repeatRoutes']=[{'requires':'route-lurker-met','to':'route-reeds-return-after'}]
for z in s['story']['zones']:
 if z['id']=='route-reeds-noise-zone':z['enabled']=False
# Preserve the previously agreed skull and its existing mother's warning.
def add_node(id,title,uk,text,textuk,x,y):
 assert id not in nodes
 n=dict(id=id,kind='dialogue',title=title,titleUk=uk,text=text,textUk=textuk,speaker='esteros-child-thoughts',showPortrait=True,portraitOverride=False,emotion='worried',textAnimation='typewriter',textSpeed=43,imageMotion='none',branchOverride=True,editorSceneId=sid,x=x,y=y,links=[],slides=[])
 p['nodes'].append(n);nodes[id]=n;return n
def point(id,node,title,uk,x,y):
 assert not any(t['id']==id for t in s['tokens'])
 s['tokens'].append(dict(id=id,type='note',name=title,nameUk=uk,x=x,y=y,size=32,markerSize=22,entryId=node,visible=True,opacity=1,hideAfterInteraction=True,interactionRadiusScale=1))
for args in [
 ('route-reeds-empty-shells','Раковины у воды','Мушлі біля води','Раскрытые раковины. Внутри только ил.','Розкриті мушлі. Усередині лише мул.',1900,3200),
 ('route-reeds-broken-stems','Сломанные стебли','Зламані стебла','Здесь камыш примят к земле. Стебли ещё зелёные на изломе.','Тут очерет прим’ятий до землі. Стебла ще зелені на зламі.',2150,3200)]:
 n=add_node(*args);n['afterEffect']='route-lurker-awake';n['repeatRoutes']=[{'requires':'route-lurker-met','to':'route-reeds-return-after'}]
point('route-point-shells','route-reeds-empty-shells','Раковины у воды','Мушлі біля води',62,46)
point('route-point-stems','route-reeds-broken-stems','Сломанные стебли','Зламані стебла',54,27)
add_node('route-reeds-road-blocked','На тропе','На стежці','Оно на тропе. Между мной и дорогой назад.','Воно на стежці. Між мною й дорогою назад.',1900,3500)
nodes['route-reeds-return-after'].update(text='Оно всё ещё у тропы. Близко не подходить.',textUk='Воно досі біля стежки. Близько не підходити.')
nodes['route-lurker-risk'].update(text='Здесь деревья. Оно осталось за камышом.',textUk='Тут дерева. Воно лишилося за очеретом.')
if p['activeSceneId']==sid:p['scene']=copy.deepcopy(s)
changed={'route-reeds-net','route-reeds-water','route-reeds-return-after','route-lurker-risk'}
for n in before['episode']['nodes']:
 if n['id'] not in changed:assert n==nodes[n['id']]
for r in before['episode']['scenes']:
 if r['id']!=sid:assert r==next(q for q in p['scenes'] if q['id']==r['id'])
old=next(r['scene'] for r in before['episode']['scenes'] if r['id']==sid)
assert old['layers']==s['layers'];assert old['story']['cameraZoom']==s['story']['cameraZoom'];assert old['story']['cameraFit']==s['story']['cameraFit']
for z in old['story']['zones']:
 if z['id']!='route-reeds-noise-zone':assert z==next(q for q in s['story']['zones'] if q['id']==z['id'])
for token in old['tokens']:assert token==next(q for q in s['tokens'] if q['id']==token['id'])
for path in cfg['cueSounds']+[cfg['attackSound'],cfg['warnSound']]:assert Path(path).exists(),path
target.write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n');print('Prepared reeds-only patch, three nodes and two markers; all terrain and other scenes preserved.')

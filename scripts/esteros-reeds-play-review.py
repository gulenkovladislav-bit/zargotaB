#!/usr/bin/env python3
"""Small corrections found by playing the saved encounter in Edge."""
import copy, json
from pathlib import Path
out=Path('output/reeds-play-review')
b=json.loads((out/'before.exchange.json').read_text());a=copy.deepcopy(b);p=a['episode']
nodes={n['id']:n for n in p['nodes']};sid='scene-esteros-route-reeds'
scene=next(s['scene'] for s in p['scenes'] if s['id']==sid)
for z in scene['story']['zones']:
    if z['id']=='route-reeds-noise-zone':
        z.update(points=[[60,60],[75,60],[75,43],[60,43]],x=67.5,y=51.5)
# The same water hotspot and the nearby trigger now enter one conversation.
nodes['route-reeds-water']['repeatRoutes']=[
    {'requires':'route-lurker-met','to':'route-reeds-return-after'},
    {'requires':'route-grove-noticed','to':'route-reeds-noise'}]
n=nodes['route-reeds-noise']
n.update(text='Плеснуло. Совсем рядом, за камышом.',textUk='Плеснуло. Зовсім поруч, за очеретом.',
         sound='assets/stories/audio/surfaces/recorded-v1/water-03.wav')
n=nodes['route-lurker']
n.update(text='Глаза. Оно смотрит на меня.',textUk='Очі. Воно дивиться на мене.')
n['slides'][0].update(text='Пальцы вцепились в берег. Не подпускать ближе.',
                      textUk='Пальці вчепилися в берег. Не підпускати ближче.')
# The choice causes a cut to the destination; there is no simulated pursuit.
n=nodes['route-lurker-risk']
n.update(text='Грудь жжёт. Только бы оно не полезло следом.',
         textUk='У грудях пече. Тільки б воно не полізло слідом.')
n['slides']=[dict(n['slides'][-1],text='Я всё-таки забежал сюда. Лишь бы не потерять тропу обратно.',
                 textUk='Я все-таки забіг сюди. Аби не загубити стежку назад.')]
n=nodes['route-lurker-back']
n.update(text='Не поворачиваться к воде спиной.',
         textUk='Не повертатися до води спиною.')
n['slides'][0].update(text='За камышом плеснуло. Отсюда его уже не видно.',
                      textUk='За очеретом плеснуло. Звідси його вже не видно.')
# Stay consistent when returning close to the water: do not claim the player
# will never approach a hotspot which remains selectable.
n=nodes['route-reeds-return-after']
n['slides'][0].update(text='Не хочу снова увидеть эти пальцы. Лучше держаться тропы.',
                      textUk='Не хочу знову побачити ті пальці. Краще триматися стежки.')
if p['activeSceneId']==sid:p['scene']=copy.deepcopy(scene)
touched=['route-reeds-water','route-reeds-noise','route-lurker','route-lurker-risk','route-lurker-back','route-reeds-return-after']
for n in b['episode']['nodes']:
    if n['id'] not in touched:assert n==nodes[n['id']]
for s in b['episode']['scenes']:
    if s['id']!=sid:assert s==next(q for q in p['scenes'] if q['id']==s['id'])
    else:
        for z in s['scene']['story']['zones']:
            if z['id']!='route-reeds-noise-zone':assert z==next(q for q in scene['story']['zones'] if q['id']==z['id'])
(out/'after.exchange.json').write_text(json.dumps(a,ensure_ascii=False,indent=2))
(out/'scope.json').write_text(json.dumps({'nodes':touched,'scenes':[sid]},indent=2))
print('Prepared shore trigger and six related nodes; all terrain preserved.')

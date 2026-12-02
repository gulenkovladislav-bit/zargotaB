#!/usr/bin/env python3
"""Patch a fresh exchange snapshot, preserving unrelated scene and story data."""
import copy,json
from pathlib import Path
out=Path('output/reeds-token-review')
before=json.loads((out/'before.exchange.json').read_text());after=copy.deepcopy(before);p=after['episode']
reeds='scene-esteros-route-reeds';grove='scene-esteros-route-whisper-wood'
scene=next(r['scene'] for r in p['scenes'] if r['id']==reeds)
scene['story']['tokenAmbush']={
 'enabled':True,'tokenId':'route-lurker-token','triggerFlag':'route-lurker-awake',
 'groveScene':grove,'bank':{'x':69,'y':48},'radius':84,
 'sound':'assets/stories/audio/surfaces/recorded-v1/water-03.wav',
 'landSound':'assets/stories/audio/surfaces/recorded-v1/mud-02.wav',
 'title':'Высокий камыш','titleUk':'Високий очерет',
 'warning':'За камышом — место с черепом на маминой карте.',
 'warningUk':'За очеретом — місце з черепом на маминій мапі.',
 'blocked':'Оно перегородило тропу. Нужно обойти.',
 'blockedUk':'Воно перегородило стежку. Треба обійти.'}
beast=next(t for t in scene['tokens'] if t['id']=='route-lurker-token')
beast.update(size=116,x=69,y=48,visible=False,enabled=False)
nodes={n['id']:n for n in p['nodes']}
n=nodes['route-reeds-noise'];n.update(links=[],slides=[],afterEffect='route-lurker-awake')
# Keep stable node IDs for older saves and editor links, but retire the modal encounter.
n=nodes['route-lurker'];n.update(links=[],slides=[],afterEffect='route-lurker-awake')
for key in ['image','imageFit','effect','sound','repeatRoutes']:n.pop(key,None)
n=nodes['route-reeds-water'];n['repeatRoutes']=[{'requires':'route-lurker-met','to':'route-reeds-return-after'},{'requires':'route-grove-noticed','to':'route-reeds-noise'}]
n=nodes['route-reeds-return-after'];n.update(text='Снова этот плеск. Не задерживаться у воды.',textUk='Знову цей плескіт. Не затримуватися біля води.',slides=[])
n=nodes['route-lurker-back'];n.update(text='Подальше от берега. Оно осталось там.',textUk='Подалі від берега. Воно лишилося там.',slides=[])
n=nodes['route-grove-arrive'];n['repeatRoutes']=[{'requires':'route-lurker-fled-grove','to':'route-lurker-risk'}]
# Retreat/flee flags now come from actual movement, never from a dialogue button.
n=nodes['route-lurker-risk'];n.update(text='Здесь деревья. Плеск остался позади.',textUk='Тут дерева. Плескіт лишився позаду.')
n['slides']=[dict(n['slides'][0],text='Я всё-таки забежал к этому черепу на карте. Лишь бы не потерять тропу.',textUk='Я все-таки забіг до цього черепа на мапі. Аби не загубити стежку.')]
if p['activeSceneId']==reeds:p['scene']=copy.deepcopy(scene)
touched=['route-reeds-noise','route-lurker','route-reeds-water','route-reeds-return-after','route-lurker-back','route-grove-arrive','route-lurker-risk']
for n in before['episode']['nodes']:
 if n['id'] not in touched:assert n==nodes[n['id']]
oldscene=next(r['scene'] for r in before['episode']['scenes'] if r['id']==reeds)
assert oldscene['story']['zones']==scene['story']['zones']
for r in before['episode']['scenes']:
 if r['id']!=reeds:assert r==next(q for q in p['scenes'] if q['id']==r['id'])
(out/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2))
(out/'scope.json').write_text(json.dumps({'nodes':touched,'scenes':[reeds]},indent=2))
print('Prepared token encounter; terrain and grove mechanics unchanged.')

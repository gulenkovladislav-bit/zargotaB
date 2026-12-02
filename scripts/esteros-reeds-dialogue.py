#!/usr/bin/env python3
"""Replace the rejected timed encounter with existing editable dialogue nodes."""
import copy
import json
from pathlib import Path

out = Path('output/reeds-dialogue-review')
before = json.loads((out / 'before.exchange.json').read_text())
after = copy.deepcopy(before)
p = after['episode']
reeds_id = 'scene-esteros-route-reeds'
grove_id = 'scene-esteros-route-whisper-wood'
scenes = {s['id']: s['scene'] for s in p['scenes']}
reeds, grove = scenes[reeds_id], scenes[grove_id]
nodes = {n['id']: n for n in p['nodes']}

def node(id, title, title_uk, text, uk, scene=reeds_id, emotion='worried'):
    old = nodes.get(id, {})
    n = dict(id=id, kind='dialogue', title=title, titleUk=title_uk,
             text=text, textUk=uk, speaker='esteros-child-thoughts',
             showPortrait=True, portraitOverride=False, emotion=emotion,
             textAnimation='typewriter', textSpeed=43, imageMotion='none',
             branchOverride=True, editorSceneId=scene,
             x=old.get('x', 1800), y=old.get('y', 3400 + len(added)*250),
             links=[], slides=[])
    if id in nodes:
        p['nodes'][p['nodes'].index(nodes[id])] = n
    else:
        p['nodes'].append(n)
        added.append(id)
    nodes[id] = n
    touched.add(id)
    return n

def page(text, uk, emotion='worried'):
    return dict(text=text, textUk=uk, speaker='esteros-child-thoughts',
                showPortrait=True, portraitOverride=False, emotion=emotion)

def link(id, to, ru, uk, **extra):
    return dict(id=id, to=to, label=ru, labelUk=uk, **extra)

added, touched = [], set()
for s in [reeds, grove]:
    s['story'].pop('reedsEncounter', None)

n = node('route-reeds-passage-notice', 'Тропа за камышом', 'Стежка за очеретом',
         'За камышом тропа уходит к деревьям. Кажется, туда, где мама поставила череп.',
         'За очеретом стежка веде до дерев. Здається, туди, де мама поставила череп.')
n['slides'] = [page('Она говорила не ходить туда. Отсюда ещё можно вернуться по своим следам.',
                    'Вона казала туди не ходити. Звідси ще можна повернутися власними слідами.')]
n.update(effect='route-grove-known', afterEffect='route-grove-noticed')

n = node('route-reeds-noise', 'Шум в камыше', 'Шум в очереті',
         'Плеснуло. Совсем близко. Ветер так не шумит…',
         'Плеснуло. Зовсім близько. Вітер так не шумить…')
n['sound'] = 'assets/stories/audio/esteros/route-v1/reeds-rush.wav'
n['links'] = [link('reeds-noise-look', 'route-lurker', 'Посмотреть на воду', 'Подивитися на воду')]
n['repeatRoutes'] = [{'requires': 'route-lurker-met', 'to': 'route-reeds-return-after'}]

n = node('route-lurker', 'У воды', 'Біля води', 'Не коряга.', 'Не корч.')
n.update(image='assets/stories/backgrounds/esteros-route-v1/lurker-encounter.png',
         imageFit='cover', effect='route-lurker-met',
         sound='assets/stories/audio/surfaces/recorded-v1/water-03.wav')
n['slides'] = [page('Рука на берегу. Длинные пальцы вцепились в землю. Оно смотрит прямо на меня.',
                    'Рука на березі. Довгі пальці вчепилися в землю. Воно дивиться просто на мене.'),
               page('Мама ведь запрещала…', 'Мама ж забороняла…')]
n['links'] = [link('route-lurker-0', 'route-lurker-back', 'Отступить по тропе',
                   'Відступити стежкою', sceneId=reeds_id, directPassage=True,
                   effect='route-lurker-retreated'),
              link('route-lurker-1', 'route-lurker-risk', 'Бежать к роще',
                   'Бігти до гаю', sceneId=grove_id, directPassage=True,
                   effect='route-lurker-fled-grove')]
n['repeatRoutes'] = [{'requires': 'route-lurker-escaped', 'to': 'route-reeds-return-after'}]

n = node('route-lurker-back', 'Подальше от воды', 'Подалі від води',
         'Здесь земля твёрже. Между мной и водой теперь камыш.',
         'Тут земля твердіша. Між мною й водою тепер очерет.')
n['slides'] = [page('За стеблями снова плеснуло. Не вижу его. И подходить, чтобы проверить, не хочу.',
                    'За стеблами знову плеснуло. Не бачу його. І підходити, щоб перевірити, не хочу.')]
n['effect'] = 'route-lurker-escaped'
n['sound'] = 'assets/stories/audio/surfaces/recorded-v1/water-03.wav'

# Keep the old stable ID, but remove the obsolete injury and basket route.
n = node('route-lurker-risk', 'По ту сторону камыша', 'По той бік очерету',
         'Я уже у деревьев. Остановиться бы… Только дыхание никак не выровняется.',
         'Я вже біля дерев. Зупинитися б… Тільки ніяк не віддихаюся.', scene=grove_id)
n['slides'] = [page('Позади тихо. Неужели отстало?', 'Позаду тихо. Невже відстало?'),
               page('А я всё-таки здесь. Там, куда мама не велела ходить.',
                    'А я все-таки тут. Там, куди мама не дозволяла ходити.')]
n['effect'] = 'route-lurker-escaped'

n = node('route-reeds-return', 'Обратно к камышам', 'Назад до очерету',
         'Вот и развилка. Отсюда я пришёл к деревьям.',
         'Ось і роздоріжжя. Звідси я прийшов до дерев.', emotion='thinking')
n['repeatRoutes'] = [{'requires': 'route-lurker-met', 'to': 'route-reeds-return-after'}]
n = node('route-reeds-return-after', 'Снова у камыша', 'Знову біля очерету',
         'У воды никого не видно. Камыш закрывает берег — оно может быть там.',
         'Біля води нікого не видно. Очерет затуляє берег — воно може бути там.')
n['slides'] = [page('Держаться сухой тропы. Второй раз к воде я не полезу.',
                    'Триматися сухої стежки. Удруге до води я не полізу.')]

n = node('route-grove-arrive', 'У деревьев', 'Біля дерев',
         'Камыш остался за спиной. Я всё-таки дошёл до этих деревьев.',
         'Очерет лишився позаду. Я все-таки дістався цих дерев.', scene=grove_id)
n['slides'] = [page('Здесь на маминой карте череп. Лучше не терять тропу из виду.',
                    'Тут на маминій мапі череп. Краще не губити стежку з очей.')]

def zone(id, name, uk, points, entry, **extra):
    return dict(id=id, name=name, nameUk=uk, x=sum(t[0] for t in points)/len(points),
                y=sum(t[1] for t in points)/len(points), points=points,
                entryId=entry, mode='enter', delaySeconds=.25, once=True,
                enabled=True, markerVisible=False, boardWidth=24, boardHeight=16, **extra)

reeds['story']['zones'] += [
    zone('route-reeds-notice-zone', 'Тропа к деревьям', 'Стежка до дерев',
         [[25,65],[75,65],[75,0],[0,0],[0,35]], 'route-reeds-passage-notice', unless='route-grove-noticed'),
    zone('route-reeds-noise-zone', 'Шум у воды', 'Шум біля води',
         [[38,57],[73,57],[73,28],[38,28]], 'route-reeds-noise',
         requires='route-grove-noticed', unless='route-lurker-met')]
reeds['story']['arrivals'][reeds_id] = {'x':51, 'y':72}
for s in [reeds, grove]:
    for z in s['story']['zones']:
        if z['id'] == 'route-reeds-grove-passage': z['entryId'] = 'route-grove-arrive'
        if z['id'] == 'route-grove-reeds-passage': z['entryId'] = 'route-reeds-return'

# Entry points through the map and old grove exits receive the same aftermath.
for id in ['route-grove-leave', 'route-grove-escape']:
    touched.add(id)
    for l in nodes[id]['links']:
        if l.get('sceneId') == reeds_id:
            l.update(to='route-reeds-return', directPassage=True)
touched.add('route-map-grove')
nodes['route-map-grove']['links'][0]['to'] = 'route-grove-arrive'
touched.add('route-map-reeds')
l = nodes['route-map-reeds']['links'][0]
l['unless'] = 'route-lurker-met'
nodes['route-map-reeds']['links'].insert(1, link('route-map-reeds-return', 'route-reeds-return',
    'Вернуться к камышам', 'Повернутися до очерету', sceneId=reeds_id, requires='route-lurker-met'))
touched.add('route-reeds-net')
nodes['route-reeds-net'].pop('effect', None)
touched.add('route-reeds-water')
nodes['route-reeds-water']['repeatRoutes'] = [{'requires':'route-lurker-met','to':'route-reeds-return-after'}]
for id in ['route-map-reeds-visited', 'route-map-grove-visited']:
    touched.add(id)
    for l in nodes[id]['links']:
        if l.get('sceneId') == reeds_id:
            l['to'] = 'route-reeds-return'
        if l.get('sceneId') == grove_id:
            l['to'] = 'route-grove-arrive'

if p['activeSceneId'] in [reeds_id, grove_id]:
    p['scene'] = copy.deepcopy(scenes[p['activeSceneId']])
for s in before['episode']['scenes']:
    if s['id'] not in [reeds_id, grove_id]:
        assert s == next(x for x in p['scenes'] if x['id']==s['id'])
    else:
        for z in s['scene']['story']['zones']:
            if z.get('areaBitmap') or z.get('surface') or z.get('blocked'):
                assert z == next(x for x in scenes[s['id']]['story']['zones'] if x['id']==z['id'])
for n in before['episode']['nodes']:
    if n['id'] not in touched: assert n == nodes[n['id']]
assert nodes['route-grove-look'] == next(n for n in before['episode']['nodes'] if n['id']=='route-grove-look')
(out / 'after.exchange.json').write_text(json.dumps(after, ensure_ascii=False, indent=2))
(out / 'scope.json').write_text(json.dumps({'nodes':sorted(touched),'added':added,'scenes':[reeds_id,grove_id]},indent=2))
print('Prepared dialogue rewrite; unrelated nodes, scenes and brush masks unchanged.')

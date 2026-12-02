#!/usr/bin/env python3
"""Apply the approved reeds-to-grove sequence to a fresh guarded snapshot."""
import json,copy
from pathlib import Path
OUT=Path('output/reeds-encounter-review')
b=json.loads((OUT/'before.exchange.json').read_text());a=copy.deepcopy(b);p=a['episode']
records={s['id']:s['scene'] for s in p['scenes']};reeds=records['scene-esteros-route-reeds'];grove=records['scene-esteros-route-whisper-wood']
portrait='assets/stories/portraits/esteros-meshchera-v1/05-angry.png'
reeds['story']['reedsEncounter']={
 'enabled':True,'mode':'reeds','groveScene':'scene-esteros-route-whisper-wood',
 'sprite':'assets/stories/creatures/esteros-route-v2/lurker.png','size':190,'heroPortrait':portrait,
 'rustle':'assets/stories/audio/esteros/route-v1/reeds-rush.wav',
 'splash':'assets/stories/audio/surfaces/recorded-v1/water-03.wav',
 'discovery':{'points':[[25,65],[75,65],[75,0],[0,0],[0,35]]},
 'warningArea':{'points':[[38,57],[73,57],[73,28],[38,28]]},
 'discoveryText':{'ru':'За камышом есть проход. Дальше — тот череп на маминой карте.\nОна отмечала места, куда нельзя ходить.','uk':'За очеретом є прохід. Далі — той череп на маминій мапі.\nВона позначала місця, куди не можна ходити.'},
 'noiseText':{'ru':'Что-то тяжёлое шевельнулось в воде.','uk':'Щось важке заворушилося у воді.'},
 'revealText':{'ru':'Пальцы… Оно выбирается. Назад. Или к проходу.','uk':'Пальці… Воно вилазить. Назад. Або до проходу.'},
 'hitText':{'ru':'Зацепило ногу. Не останавливаться.','uk':'Зачепило ногу. Не зупинятися.'}}
# Replace the old modal burst only; all brush terrain, ambience and effects survive.
reeds['story']['zones']=[z for z in reeds['story']['zones'] if z['id']!='route-lurker-trigger']
def gate(id,name,uk,x,y,points,destination,requires=None):
 z={'id':id,'name':name,'nameUk':uk,'x':x,'y':y,'points':points,'sceneId':destination,'directPassage':True,'mode':'passage','once':False,'enabled':True,'markerVisible':True,'marker':'↟' if y<50 else '↡','size':36,'boardWidth':24,'boardHeight':16,'interactionRadiusScale':.5}
 if requires:z['requires']=requires
 return z
reeds['story']['zones'].append(gate('route-reeds-grove-passage','Проход к запретной роще','Прохід до забороненого гаю',49,8,[[43,0],[56,0],[56,11],[43,11]],'scene-esteros-route-whisper-wood','route-grove-known'))
grove['story']['zones'].append(gate('route-grove-reeds-passage','Вернуться к камышам','Повернутися до очерету',50,96,[[38,94],[63,94],[63,100],[38,100]],'scene-esteros-route-reeds'))
reeds['story'].setdefault('arrivals',{})['scene-esteros-route-whisper-wood']={'x':49,'y':20}
grove['story'].setdefault('arrivals',{})['scene-esteros-route-reeds']={'x':50,'y':86}
grove['story']['reedsEncounter']={'enabled':True,'mode':'grove','heroPortrait':portrait,'arrivalText':{'ru':'Здесь тише. Только дыхание никак не выровняется.','uk':'Тут тихіше. Тільки ніяк не віддихаюся.'}}
for t in reeds['tokens']:
 if t['id']=='route-lurker-token':t['image']='assets/stories/portraits/esteros-reeds-v1/lurker-face-concept.png'
# Discovery belongs to reaching the passage, not an optional fishing-net click.
net=next(n for n in p['nodes'] if n['id']=='route-reeds-net');net['slides']=[]
# The map warning must not assert a danger the boy has not observed yet.
danger=next(n for n in p['nodes'] if n['id']=='esteros-map-danger-1')
danger['slides']=[{'speaker':'esteros-child-thoughts','showPortrait':True,'portraitOverride':False,'emotion':'tense','text':'Отсюда до него недалеко. Можно ещё повернуть назад.','textUk':'Звідси до нього недалеко. Ще можна повернути назад.'}]
if p['activeSceneId'] in records:p['scene']=copy.deepcopy(records[p['activeSceneId']])
for r in b['episode']['scenes']:
 if r['id'] not in ['scene-esteros-route-reeds','scene-esteros-route-whisper-wood']:assert r==next(s for s in p['scenes'] if s['id']==r['id'])
for n in b['episode']['nodes']:
 if n['id'] not in ['route-reeds-net','esteros-map-danger-1']:assert n==next(q for q in p['nodes'] if q['id']==n['id'])
# All painted masks, including widened shoulders, must remain byte-identical.
for id in ['scene-esteros-route-reeds','scene-esteros-route-whisper-wood']:
 original=next(s['scene'] for s in b['episode']['scenes'] if s['id']==id)
 for z in original['story']['zones']:
  if z.get('areaBitmap'):assert z==next(q for q in records[id]['story']['zones'] if q['id']==z['id'])
(OUT/'after.exchange.json').write_text(json.dumps(a,ensure_ascii=False,indent=2))
print('Prepared two scenes and two related nodes; all terrain and other scenes preserved.')

#!/usr/bin/env python3
"""Narrow, repeatable patch against a fresh story-exchange snapshot."""
import copy,json,sys
ITEM='esteros-martyuk-berries'
GIFT='route-martyuk-berries'
FLAG='route-martyuk-berries-received'
SCENE='scene-esteros-route-village-path'
ART='assets/stories/items/esteros/martyuk-three-berries-v1.png'
def beat(ru,uk,speaker='martyuk-child',emotion='speaking'):
 return dict(text=ru,textUk=uk,speaker=speaker,emotion=emotion,showPortrait=True,portraitOverride=False)
def patch(e):
 nodes={n['id']:n for n in e['nodes']}
 bridge=nodes['route-martyuk']
 # Move the existing greeting to the new opening; keep all bridge memories and links.
 if GIFT not in nodes:
  assert bridge['text']=='Ну наконец-то. Я тебя ждал.', 'Greeting edited; review before applying'
  first=bridge['slides'].pop(0)
  bridge.update(first)
 pages=[
  beat('Ну наконец-то. Я тебя ждал.','Ну нарешті. Я тебе чекав.'),
  beat('У нас пятеро умерли. Палоро.','У нас п’ятеро померли. Палоро.',emotion='sad'),
  beat('Пятеро?..','П’ятеро?..','esteros-child-speaking','worried'),
  beat('Пятеро. Я ещё утром думал только о том, где найти еды.','П’ятеро. Я ще вранці думав тільки про те, де знайти їжу.','esteros-child-thoughts','sad'),
  beat('Смотри, что я нашёл.','Дивись, що я знайшов.'),
  beat('Мартюк достаёт веточку. На ней три тёмные ягоды. Одну он придерживает пальцем, чтобы не оторвалась.','Мартюк дістає гілочку. На ній три темні ягоди. Одну він притримує пальцем, щоб не відірвалася.','esteros-child-thoughts','thinking'),
  beat('Ты где это взял?','Ти де це взяв?','esteros-child-speaking','speaking-calm'),
  beat('Далеко. В сторону тех мест, где разбойники. Там куст нашёл.','Далеко. У бік тих місць, де розбійники. Там кущ знайшов.'),
  beat('Ты туда за ягодами ходил?','Ти туди по ягоди ходив?','esteros-child-speaking','worried'),
  beat('Не к ним же. Держи. Это тебе.','Не до них же. Тримай. Це тобі.',emotion='smile'),
  beat('Он нёс их всю дорогу. И не съел.','Він ніс їх усю дорогу. І не з’їв.','esteros-child-thoughts','thinking')]
 gift=dict(id=GIFT,kind='dialogue',title='Три ягоды',titleUk='Три ягоди',editorSceneId=SCENE,
  x=bridge.get('x',740)-390,y=bridge.get('y',4140)+370,textSpeed=bridge.get('textSpeed',43),
  textAnimation=bridge.get('textAnimation','typewriter'),imageMotion='none',branchOverride=True,
  **pages[0],slides=pages[1:],afterEffect=FLAG,
  links=[dict(id=GIFT+'-continue',to='route-martyuk',label='Продолжить',labelUk='Продовжити')],
  repeatRoutes=[dict(requires='route-martyuk-rested',to='route-martyuk-rest'),dict(requires=FLAG,to='route-martyuk')],
  afterWorldActions=[dict(type='giveItem',itemId=ITEM,qty=1,actionId=GIFT+'-once',showPickup=True,
   pickupImage=ART,pickupTitle='Мартюк протягивает веточку',pickupTitleUk='Мартюк простягає гілочку',
   pickupButton='Взять',pickupButtonUk='Взяти',
   pickupSound='assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',pickupVolume=.09)],
  resolveEvent=dict(id='esteros-martyuk-shares-berries',type='hope'))
 if GIFT in nodes:e['nodes'][e['nodes'].index(nodes[GIFT])]=gift
 else:e['nodes'].append(gift)
 scene=next(s for s in e['scenes'] if s['id']==SCENE)['scene']
 token=next(t for t in scene['tokens'] if t['id']=='route-martyuk-token')
 assert token['entryId'] in ('route-martyuk',GIFT)
 token['entryId']=GIFT
 item=dict(itemId=ITEM,name='Веточка с тремя ягодами',nameUk='Гілочка з трьома ягодами',
  description='Три тёмные ягоды на тонкой веточке. Мартюк принёс их издалека и отдал Эстеросу.',
  descriptionUk='Три темні ягоди на тонкій гілочці. Мартюк приніс їх здалеку й віддав Естеросу.',
  image=ART,inspectImage=ART,qty=1,stackable=False,category='story',
  inspectSound='assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',inspectVolume=.09,
  inspectSpeaker='Эстерос · мысли',inspectSpeakerUk='Естерос · думки',
  inspectText='Мартюк тоже голодный. А эти три оставил мне.',inspectTextUk='Мартюк теж голодний. А ці три залишив мені.')
 old=next((i for i in e['storyItems'] if i['itemId']==ITEM),None)
 if old:e['storyItems'][e['storyItems'].index(old)]=item
 else:e['storyItems'].append(item)
 if e.get('activeSceneId')==SCENE:e['scene']=copy.deepcopy(scene)
 for p in pages:
  assert p['emotion'] in e['speakers'][p['speaker']]['emotions'],(p['speaker'],p['emotion'])
 return e
if __name__=='__main__':
 d=json.load(open(sys.argv[1]));patch(d['episode']);json.dump(d,open(sys.argv[2],'w'),ensure_ascii=False,indent=2)
 print('Prepared Martyuk gift, three berries, once-only Hope; bridge and existing choices retained.')

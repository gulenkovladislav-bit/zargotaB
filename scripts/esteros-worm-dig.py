"""Add digging to a fresh episode wrapper without replacing authored scenes or nodes."""
import copy
import json
import pathlib
import sys

source, target = map(pathlib.Path, sys.argv[1:])
wrapper = json.loads(source.read_text())
e = wrapper['episode']
ART = 'assets/stories/items/esteros/worm-dig-v1/'
SOUND = 'assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3'
TOOL, FOOD = 'esteros-digging-stick', 'esteros-food-worms'
SHORE = 'scene-mvctoydb'
assert e.get('heroTokenId') == 'esteros-child-viewpoint', 'Not the Esteros childhood episode'
before = copy.deepcopy(e)
nodes, encounters = [], []

def node(key, title, title_uk, ru, uk, scene=SHORE, emotion='thinking', **kw):
    n = dict(id='worm-'+key, kind='dialogue', title=title, titleUk=title_uk,
             text=ru, textUk=uk, speaker='esteros-child-thoughts', emotion=emotion,
             showPortrait=True, portraitOverride=False, textAnimation='typewriter',
             textSpeed=43, imageMotion='none', branchOverride=True, editorSceneId=scene,
             x=350+(len(nodes)%5)*360, y=5600+(len(nodes)//5)*230, links=[], slides=[])
    n.update(kw)
    nodes.append(n)
    return n

def link(n, dest, ru, uk):
    n['links'].append(dict(id=n['id']+'-'+str(len(n['links'])), to='worm-'+dest, label=ru, labelUk=uk))

def award(item, action):
    return dict(type='giveItem', itemId=item, qty=1, actionId=action, showPickup=True,
                pickupSound=SOUND, pickupVolume=.09)

items = [dict(itemId=TOOL, name='Заострённая палка', nameUk='Загострена палиця',
              description='Крепкая короткая ветка с острым обломанным концом. Ею можно разгрести сырую землю.',
              descriptionUk='Міцна коротка гілка з гострим обламаним кінцем. Нею можна розгребти вологу землю.',
              image=ART+'digging-stick.png', qty=1, stackable=False,
              inspectImage=ART+'digging-stick.png', inspectSound=SOUND, inspectVolume=.09,
              inspectSpeaker='Эстерос · мысли', inspectSpeakerUk='Естерос · думки',
              inspectText='Земля забилась в трещины. Ещё послужит.',
              inspectTextUk='Земля забилася в тріщини. Ще послужить.'),
         dict(itemId=FOOD, name='Земляные черви', nameUk='Земляні черв’яки',
              description='Несколько червей из сырой земли, завёрнутых в лист. Скудная добыча для голодного дня.',
              descriptionUk='Кілька черв’яків із вологої землі, загорнутих у листок. Мізерна здобич для голодного дня.',
              image=ART+'worms.png', qty=1, stackable=True,
              inspectImage=ART+'worms.png', inspectSound=SOUND, inspectVolume=.09,
              inspectSpeaker='Эстерос · мысли', inspectSpeakerUk='Естерос · думки',
              inspectText='Шевелятся в листе. Стараюсь не смотреть. До дома ещё идти.',
              inspectTextUk='Ворушаться в листку. Намагаюся не дивитися. До дому ще йти.')]

node('stick', 'Обломанная ветка', 'Обламана гілка',
     'Это моя палка.', 'Це моя палиця.',
     afterWorldActions=[award(TOOL, 'worm-stick-once'),
                        dict(type='hide', sceneId=SHORE, kind='tokens', id='worm-point-stick')],
     afterEffect='worm-stick-taken',
     repeatRoutes=[dict(requires='worm-stick-taken', to='worm-stick-repeat')])
node('stick-repeat','Ветка уже в сумке','Гілка вже в сумці',
     'Палку я уже забрал.','Палицю я вже забрав.','scene-mvctoydb','neutral')
node('no-tool', 'Сырая земля', 'Волога земля',
     'Под ногтями и так саднит. Нужна крепкая ветка, с острым концом.',
     'Під нігтями й так пече. Потрібна міцна гілка, з гострим кінцем.', emotion='weary')
node('leave','Отойти','Відійти','Пока оставлю.','Поки залишу.',emotion='neutral')
node('dug','Раскопанное место','Розкопане місце',
     'Здесь я уже копал.','Тут я вже копав.',emotion='neutral')

# Coordinates are scene percentages. Existing terrain, cameras and spawn remain untouched.
spots = {
 SHORE: [(55,62),(51,48)],
 'scene-esteros-food-backwater': [(53,73),(61,43)],
 'scene-esteros-food-roots': [(45,65),(64,68)],
 'scene-esteros-food-channel': [(45,65),(58,46)],
 'scene-esteros-route-quarantine': [(52,62),(52,43)],
 'scene-esteros-route-reeds': [(49,74),(43,55)],
 'scene-esteros-route-whisper-wood': [(38,62),(61,54)],
 'scene-esteros-route-village-path': [(58,70),(51,58)],
}
for record in e['scenes']:
    sid = record['id']
    if sid not in spots:
        continue
    scene = record['scene']
    if not scene.get('layers') or not any(t['id']==e['heroTokenId'] for t in scene.get('tokens',[])):
        continue
    if sid == SHORE and not any(t['id']=='worm-point-stick' for t in scene['tokens']):
        scene['tokens'].append(dict(id='worm-point-stick',type='object',name='Обломанная ветка',
             nameUk='Обламана гілка',x=51,y=69,size=140,rotation=20,image=ART+'digging-stick.png',markerSize=22,entryId='worm-stick',
             markerUntilFlag='worm-stick-taken',visible=True,opacity=1))
    for i,(x,y) in enumerate(spots[sid]):
        key=sid.removeprefix('scene-').replace('esteros-','')+'-'+str(i+1)
        flag='worm-dug-'+key
        entry=node(key,'Сырая земля','Волога земля',
            ['Под листьями сыро. Может, хоть здесь что-нибудь найдётся.',
             'Земля мягкая. Попробую поддеть поглубже.'][i],
            ['Під листям волого. Може, хоч тут щось знайдеться.',
             'Земля м’яка. Спробую підчепити глибше.'][i],sid,
            repeatRoutes=[dict(requires=flag,to='worm-dug')])
        link(entry,key+'-work','Разгрести палкой','Розгребти палицею')
        link(entry,'leave','Оставить','Залишити')
        node(key+'-work','Раскопать землю','Розкопати землю','…','…',sid)
        node(key+'-found','Находка','Знахідка',
             ['Есть. Совсем немного… Заверну в лист, пока не расползлись.',
              'Всё-таки не зря возился. Хоть это будет с собой.'][i],
             ['Є. Зовсім трохи… Загорну в листок, поки не розповзлися.',
              'Усе-таки недарма вовтузився. Хоч це буде з собою.'][i],sid,'weary',
             afterWorldActions=[award(FOOD,'worm-food-once-'+key)])
        node(key+'-empty','Пустая земля','Порожня земля',
             ['Ничего. Только руки ещё грязнее.',
              'Ни одного. А казалось, здесь будут.'][i],
             ['Нічого. Тільки руки ще брудніші.',
              'Жодного. А здавалося, тут будуть.'][i],sid,'sad')
        token=dict(id='worm-point-'+key,type='note',name='Сырая земля',nameUk='Волога земля',
            x=x,y=y,size=30,markerSize=20,entryId=entry['id'],markerUntilFlag=flag,visible=True,opacity=1)
        if not any(t['id']==token['id'] for t in scene['tokens']):
            scene['tokens'].append(token)
        encounters.append(dict(id=key,name=record['name']+' · '+str(i+1),
            nameUk=record.get('nameUk',record['name'])+' · '+str(i+1),sceneId=sid,
            startNodeId='worm-'+key+'-work',doneFlag=flag,foundNodeId='worm-'+key+'-found',
            emptyNodeId='worm-'+key+'-empty',noToolNodeId='worm-no-tool',
            abortNodeId='worm-leave',repeatNodeId='worm-dug'))

for field, added, key in [('nodes',nodes,'id'),('storyItems',items,'itemId')]:
    existing={n[key] for n in e.get(field,[])}
    e.setdefault(field,[]).extend(n for n in added if n[key] not in existing)
cfg=e.setdefault('minigames',{}).setdefault('wormDig',{})
for key,value in dict(enabled=True,toolItemId=TOOL,findChance=20,strokes=7,
    image='assets/stories/esteros/root-pull/soil-closeup-v1.png',toolImage=ART+'digging-stick.png',
    wormImage=ART+'worms.png',soundEnabled=True,soundVolume=.25,
    scrapeSounds=['assets/stories/audio/surfaces/recorded-v1/'+n for n in ['dirt-01.wav','dirt-02.wav','mud-01.wav']]).items():
    cfg.setdefault(key,value)
ids={s['id'] for s in cfg.get('encounters',[])}
cfg.setdefault('encounters',[]).extend(s for s in encounters if s['id'] not in ids)
quest=next(q for q in e['quests'] if q['id']=='food-search')
for spot in encounters:
    if spot['foundNodeId'] not in quest['dialogueIds']:
        quest['dialogueIds'].append(spot['foundNodeId'])

# Preserve the top-level scene mirror if the source had one.
for old in before['scenes']:
    if before.get('scene')==old['scene']:
        e['scene']=copy.deepcopy(next(s['scene'] for s in e['scenes'] if s['id']==old['id']))
        break
# Only additions above: old nodes/items, scene settings, art and token coordinates survive exactly.
for field,key in [('nodes','id'),('storyItems','itemId')]:
    current={v[key]:v for v in e[field]}
    assert all(current[v[key]]==v for v in before.get(field,[]))
for old,now in zip(before['scenes'],e['scenes']):
    check=copy.deepcopy(now)
    old_ids={t['id'] for t in old['scene'].get('tokens',[])}
    check['scene']['tokens']=[t for t in check['scene'].get('tokens',[]) if t['id'] in old_ids]
    assert check==old,old['id']
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text(json.dumps(wrapper,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'file':str(target),'spots':len(encounters),'scenes':len({s['sceneId'] for s in encounters})}))

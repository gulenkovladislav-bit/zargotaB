#!/usr/bin/env python3
"""Targeted, repeatable patch of a fresh Episode Exchange snapshot."""
import copy
import json
import sys
from pathlib import Path

PREFIX = 'village-nature-'
NAMES = {
    'fallingLeaves': ('Опадающая листва', 'Опале листя'),
    'groundLeaves': ('Листья на ветру', 'Листя на вітрі'),
    'swampMist': ('Низкая болотная дымка', 'Низький болотний серпанок'),
    'worms': ('Черви на сырой земле', 'Черви на вологій землі'),
    'beetles': ('Жуки у травы', 'Жуки біля трави'),
}


def decoration(kind, x, y, width, height, count, opacity, index):
    ru, uk = NAMES[kind]
    return dict(id=PREFIX+str(index), kind=kind, name=ru, nameUk=uk,
                x=x, y=y, size=width, height=height, count=count,
                opacity=opacity, speed=.65 if kind == 'swampMist' else .8,
                particleSize={'swampMist':100, 'worms':12, 'beetles':5}.get(kind, 8),
                rotation=0, enabled=True)


def zone(id, ru, uk, **kw):
    return dict(id=id, name=ru, nameUk=uk, x=50, y=50, enabled=True,
                markerVisible=False, boardWidth=24, boardHeight=16, **kw)


def passage(id, target, ru, uk, x, y, requires=''):
    z = zone(id, ru, uk, sceneId=target, mode='click', once=False,
             points=[[x-3,y-3],[x+3,y-3],[x+3,y+3],[x-3,y+3]])
    z.update(x=x, y=y, markerVisible=True)
    if requires:
        z['requires'] = requires
    return z


def patch(wrapper):
    result = copy.deepcopy(wrapper)
    e = result['episode']
    scenes = {s['id']: s for s in e['scenes']}
    path_id = 'scene-esteros-route-village-path'
    entrance = 'scene-esteros-gnilushino'
    center = 'scene-esteros-village-well'
    outskirts = 'scene-esteros-village-outskirts'
    hero = copy.deepcopy(next(t for t in scenes[path_id]['scene']['tokens'] if t['id']==e['heroTokenId']))
    # Native editor polygons: keep water, fences and buildings outside the path.
    layouts = [
        (entrance, 'Гнилушино · за мостом', 'Гнилушино · за мостом', 'entrance', 55, 88,
         [[0,0],[45,0],[43,29],[49,47],[45,70],[43,100],[0,100]],
         [[69,0],[100,0],[100,100],[71,100],[72,66],[68,47],[60,32]],
         [passage('village-to-bridge',path_id,'К мостику','До містка',54,96),
          passage('village-to-well',center,'К колодцу','До криниці',57,14)]),
        (center, 'Гнилушино · колодец', 'Гнилушино · криниця', 'well', 56, 88,
         [[0,0],[33,0],[37,22],[49,32],[49,56],[40,76],[43,100],[0,100]],
         [[61,0],[100,0],[100,100],[75,100],[78,66],[63,53],[63,30]],
         [passage('well-to-entrance',entrance,'К мостовой улице','До вулиці за мостом',55,96),
          passage('well-to-outskirts',outskirts,'К крайним дворам','До крайніх дворів',48,12)]),
        (outskirts, 'Гнилушино · затопленные дворы', 'Гнилушино · затоплені двори', 'outskirts', 68, 87,
         [[0,0],[100,0],[100,23],[83,23],[70,34],[60,38],[37,25],[25,25],[24,32],[54,51],[51,100],[0,100]],
         [[100,33],[100,100],[79,100],[73,65],[72,49],[84,39]],
         [passage('outskirts-to-well',center,'К колодцу','До криниці',68,96)]),
    ]
    for id, ru, uk, image, x, y, left, right, exits in layouts:
        # Populate the empty village scaffold once; on rebasing never overwrite user's edits.
        if id in scenes and scenes[id]['scene'].get('layers'):
            scene = scenes[id]['scene']
        else:
            token = copy.deepcopy(hero)
            token.update(x=x,y=y)
            scene = dict(boardWidth=24, boardHeight=16, gridSize=64,
                         layers=[dict(id=id+'-background',image='assets/stories/backgrounds/esteros-village-v1/'+image+'.png',visible=True,opacity=1,fit='cover')],
                         tokens=[token], story=dict(spawnX=x,spawnY=y,cameraZoom=1,cameraFit='cover',movementSpeed=.5))
            record = dict(id=id,name=ru,nameUk=uk,scene=scene)
            if id in scenes:
                scenes[id].update(record)
            else:
                e['scenes'].append(record)
                scenes[id]=record
            scene['story']['zones'] = [
                zone(id+'-steps','Сырая земля','Волога земля',points=[[0,0],[100,0],[100,100],[0,100]],surface='mud',surfaceSoundEnabled=True,surfaceEffects=False,surfaceVolume=.11),
                *[zone(id+'-blocked-'+str(i),'Вода, ограды и дома','Вода, огорожі й хати',points=p,blocked=True) for i,p in enumerate([left,right])],
                *exits,
            ]
        scene.setdefault('story',{}).update(ambience='assets/stories/audio/esteros/sirens-ultraslowed-village.mp3',ambienceStart=0,ambienceGroup='esteros-village',ambienceContinue=True,ambienceLoop=True,volume=.4)
    # A normal editor transition, unlocked by the existing bridge conversation.
    zones = scenes[path_id]['scene']['story'].setdefault('zones',[])
    if not any(z.get('id')=='village-enter-street' for z in zones):
        zones.append(passage('village-enter-street',entrance,'В Гнилушино','До Гнилушина',54,26,'route-martyuk-rested'))
    placements = {
        'scene-mvctoydb': [('fallingLeaves',17,76,210,250,4,.65),('groundLeaves',54,72,290,100,4,.65),('swampMist',67,16,430,95,3,.13),('beetles',34,60,110,65,2,.7)],
        'scene-esteros-food-roots': [('fallingLeaves',13,70,180,260,4,.65),('groundLeaves',53,67,330,105,5,.7),('swampMist',66,12,420,90,3,.13),('worms',57,48,100,60,2,.72)],
        'scene-esteros-food-backwater': [('fallingLeaves',12,42,200,300,4,.65),('groundLeaves',59,67,270,90,4,.65),('swampMist',30,43,350,120,3,.14),('beetles',59,56,95,60,3,.72)],
        'scene-esteros-food-channel': [('fallingLeaves',12,52,160,270,4,.65),('groundLeaves',49,72,260,85,4,.7),('swampMist',88,30,165,120,3,.14),('beetles',47,49,110,60,2,.72)],
        'scene-esteros-route-quarantine': [('fallingLeaves',14,47,200,270,4,.65),('groundLeaves',54,69,260,95,4,.65),('swampMist',84,54,190,115,3,.14),('worms',43,76,85,55,2,.7)],
        'scene-esteros-route-reeds': [('groundLeaves',48,68,230,90,3,.6),('swampMist',85,42,220,130,3,.14),('beetles',50,62,95,50,2,.7)],
        'scene-esteros-route-whisper-wood': [('fallingLeaves',13,60,160,220,3,.5),('groundLeaves',50,77,240,80,3,.55),('swampMist',84,52,150,100,3,.12)],
        entrance: [('fallingLeaves',83,28,150,190,4,.7),('groundLeaves',56,64,280,110,5,.7),('swampMist',13,56,230,160,3,.14),('beetles',62,64,100,65,3,.7)],
        center: [('fallingLeaves',16,38,190,240,4,.7),('groundLeaves',56,73,290,100,4,.65),('swampMist',90,74,160,100,3,.12),('beetles',51,62,100,60,3,.7)],
        outskirts: [('fallingLeaves',87,27,180,220,5,.7),('groundLeaves',66,62,210,90,4,.7),('swampMist',24,62,350,150,4,.15),('worms',64,75,100,55,2,.7)],
    }
    for id, entries in placements.items():
        ds = scenes[id]['scene']['story'].setdefault('decorations',[])
        # Only our IDs are updated; every existing placed effect is preserved byte-for-byte.
        ds[:] = [d for d in ds if not d.get('id','').startswith(PREFIX)]
        ds.extend(decoration(*args,index=i) for i,args in enumerate(entries))
    well_decorations = scenes[center]['scene']['story']['decorations']
    if not any(d.get('id')==PREFIX+'cart-flies' for d in well_decorations):
        source=next(d for d in scenes['scene-esteros-food-backwater']['scene']['story']['decorations'] if d.get('kind')=='flies')
        flies=copy.deepcopy(source)
        flies.update(id=PREFIX+'cart-flies',name='Мухи у повозки',nameUk='Мухи біля воза',x=77,y=41,size=190,height=100,count=8,opacity=.65)
        well_decorations.append(flies)
    e['scene'] = copy.deepcopy(scenes[e['activeSceneId']]['scene'])
    return result


if __name__ == '__main__':
    source,target=map(Path,sys.argv[1:3])
    output=patch(json.loads(source.read_text()))
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
    print(target)

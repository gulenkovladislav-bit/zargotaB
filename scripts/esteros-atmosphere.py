#!/usr/bin/env python3
"""Add sparse environmental details and unseen-voice portraits to a fresh exchange.

Does not redraw zones or change dialogue prose. Stable IDs make reapplication safe.
Usage: python3 scripts/esteros-atmosphere.py FRESH_EXCHANGE OUTPUT
"""
import copy
import json
import sys
from pathlib import Path

PREFIX = 'meshchera-atmosphere-'
PORTRAITS = Path('assets/stories/portraits/esteros-village-voices-v1')
LABELS = {
    'reedFluff': ('Пух у камышей', 'Пух біля очерету'),
    'waterBubbles': ('Пузырьки в затишье', 'Бульбашки у затишку'),
    'gnats': ('Мошкара над водой', 'Мошкара над водою'),
    'roofDrips': ('Редкие капли с крыши', 'Рідкі краплі з даху'),
    'hearthSmoke': ('Дымок над топкой', 'Димок над топкою'),
    'fallingLeaves': ('Листья с ветвей', 'Листя з гілок'),
    'groundLeaves': ('Листья у тропинки', 'Листя біля стежки'),
    'swampMist': ('Дымка над заводью', 'Серпанок над заплавою'),
    'beetles': ('Жуки у сырой древесины', 'Жуки біля сирої деревини'),
}


def fx(key, kind, x, y, size, height, count, opacity, **options):
    ru, uk = LABELS[kind]
    return dict(id=PREFIX+key, kind=kind, name=ru, nameUk=uk, x=x, y=y,
                size=size, height=height, count=count, opacity=opacity,
                speed=0.7, enabled=True, **options)


# Coordinates are in the original scene, not screen or player-camera coordinates.
# Small patches stay on reeds, water and eaves; paths and inspection markers remain clear.
PLACEMENTS = {
    'scene-mvctoydb': [
        fx('shore-fluff', 'reedFluff', 16, 38, 220, 120, 4, .34, particleSize=4),
        fx('shore-gnats', 'gnats', 82, 37, 150, 70, 5, .38, particleSize=2.6),
    ],
    'scene-esteros-food-roots': [
        fx('roots-fluff', 'reedFluff', 88, 50, 170, 120, 4, .36, particleSize=4),
        fx('roots-gnats', 'gnats', 65, 17, 160, 70, 5, .38, particleSize=2.5),
    ],
    'scene-esteros-food-channel': [
        fx('channel-fluff', 'reedFluff', 83, 49, 180, 120, 4, .35, particleSize=4),
        fx('channel-bubbles', 'waterBubbles', 92, 33, 110, 55, 2, .35, particleSize=8),
    ],
    'scene-esteros-food-backwater': [
        fx('backwater-bubbles', 'waterBubbles', 33, 35, 180, 80, 3, .4, particleSize=9),
        fx('backwater-gnats', 'gnats', 45, 49, 130, 65, 6, .4, particleSize=2.8),
        fx('backwater-fluff', 'reedFluff', 18, 63, 180, 110, 3, .3, particleSize=4),
    ],
    'scene-esteros-route-quarantine': [
        fx('quarantine-fluff', 'reedFluff', 84, 60, 190, 120, 4, .33, particleSize=4),
    ],
    'scene-esteros-route-reeds': [
        fx('reeds-fluff', 'reedFluff', 20, 42, 210, 140, 5, .4, particleSize=4.5),
        fx('reeds-gnats', 'gnats', 86, 61, 150, 70, 5, .4, particleSize=2.7),
    ],
    'scene-esteros-route-whisper-wood': [
        fx('grove-bubbles', 'waterBubbles', 85, 65, 110, 60, 2, .24, particleSize=8),
    ],
    'scene-esteros-route-village-path': [
        fx('bridge-fluff', 'reedFluff', 19, 52, 180, 110, 4, .34, particleSize=4),
        fx('bridge-gnats', 'gnats', 80, 44, 140, 65, 5, .38, particleSize=2.7),
    ],
    'scene-esteros-gnilushino': [
        fx('entrance-drips', 'roofDrips', 32, 32, 100, 70, 2, .32, particleSize=3),
        fx('entrance-bubbles', 'waterBubbles', 13, 65, 160, 70, 2, .36, particleSize=8),
        fx('entrance-fluff', 'reedFluff', 86, 69, 160, 100, 3, .32, particleSize=4),
    ],
    'scene-esteros-village-well': [
        fx('well-gnats', 'gnats', 88, 78, 135, 60, 5, .38, particleSize=2.6),
        fx('well-drips', 'roofDrips', 14, 32.8, 45, 75, 2, .34, particleSize=3.5),
        fx('well-fluff', 'reedFluff', 91, 60, 150, 90, 3, .3, particleSize=4),
    ],
    'scene-esteros-village-outskirts': [
        fx('outskirts-bubbles', 'waterBubbles', 23, 64, 180, 90, 3, .4, particleSize=9),
        fx('outskirts-drips', 'roofDrips', 88, 38, 95, 70, 2, .33, particleSize=3),
        fx('outskirts-gnats', 'gnats', 38, 52, 130, 70, 5, .38, particleSize=2.8),
    ],
    'scene-esteros-family-hut': [
        fx('hut-smoke', 'hearthSmoke', 12.4, 24, 65, 140, 3, .13, particleSize=24),
    ],
}

# The daytime/evening yard has the same geography and matching effect positions.
for time in ('day', 'evening'):
    PLACEMENTS['scene-esteros-home-yard-'+time] = [
        fx('yard-'+time+'-leaves', 'fallingLeaves', 88, 38, 220, 230, 5, .5, particleSize=9),
        fx('yard-'+time+'-ground', 'groundLeaves', 57, 72, 200, 100, 4, .48, particleSize=8),
        fx('yard-'+time+'-bubbles', 'waterBubbles', 14, 57, 150, 75, 2, .34, particleSize=9),
        fx('yard-'+time+'-fluff', 'reedFluff', 22, 72, 160, 100, 3, .3, particleSize=4),
    ]
PLACEMENTS['scene-esteros-home-rear'] = [
    fx('rear-leaves', 'fallingLeaves', 86, 37, 200, 240, 4, .4, particleSize=9),
    fx('rear-beetles', 'beetles', 50, 29, 90, 40, 2, .6, particleSize=5),
    fx('rear-bubbles', 'waterBubbles', 82, 30, 130, 60, 2, .3, particleSize=8),
    fx('rear-mist', 'swampMist', 84, 24, 260, 70, 2, .1, particleSize=100),
]


def patch_episode(episode):
    result = copy.deepcopy(episode)
    scenes = {s['id']: s['scene'] for s in result['scenes']}
    missing = set(PLACEMENTS) - set(scenes)
    if missing:
        raise ValueError('Missing expected scenes: '+str(sorted(missing)))
    nodes = {n['id']: n for n in result['nodes']}
    stove = nodes['home-light-stove']
    fire_action = {'type': 'reveal', 'sceneId': 'scene-esteros-family-hut',
                   'kind': 'decorations', 'id': 'home-fire'}
    if fire_action not in stove.get('beforeWorldActions', []):
        raise ValueError('Stove sequence changed; review smoke activation before applying')
    fire = next(d for d in scenes['scene-esteros-family-hut']['story']['decorations'] if d['id'] == 'home-fire')
    for scene_id, additions in PLACEMENTS.items():
        decorations = scenes[scene_id].setdefault('story', {}).setdefault('decorations', [])
        for template in additions:
            # Preserve later manual adjustments to an already-installed effect.
            if any(d['id'] == template['id'] for d in decorations):
                continue
            item = copy.deepcopy(template)
            if item['kind'] == 'hearthSmoke':
                item['enabled'] = fire.get('enabled', True)
            decorations.append(item)
    smoke_action = dict(fire_action, id=PREFIX+'hut-smoke')
    actions = stove['beforeWorldActions']
    if smoke_action not in actions:
        actions.insert(actions.index(fire_action)+1, smoke_action)
    for voice in ('old-voice', 'weak-voice', 'woman-voice', 'rough-voice'):
        filename = PORTRAITS / (voice+'.png')
        if not filename.is_file():
            raise FileNotFoundError(filename)
        speaker = result['speakers']['village-mora-'+voice]
        speaker['portrait'] = filename.as_posix()
    result['scene'] = copy.deepcopy(scenes[result['activeSceneId']])
    return result


if __name__ == '__main__':
    src, dest = map(Path, sys.argv[1:3])
    envelope = json.loads(src.read_text())
    envelope['episode'] = patch_episode(envelope['episode'])
    dest.write_text(json.dumps(envelope, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps({'file': str(dest), 'scenes': len(PLACEMENTS),
                      'effects': sum(map(len, PLACEMENTS.values())), 'portraits': 4}))

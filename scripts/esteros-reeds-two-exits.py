"""Join both reeds paths to one grove, then continue to Martyuk.

Usage: python3 scripts/esteros-reeds-two-exits.py FRESH_EXCHANGE OUTPUT
Preserves authored dialogue, terrain bitmaps, creature settings and other scenes.
Repairs the unreachable grove inspection anchor without changing its appearance.
"""
import copy
import json
import sys
from pathlib import Path

REEDS = 'scene-esteros-route-reeds'
GROVE = 'scene-esteros-route-whisper-wood'
VILLAGE = 'scene-esteros-route-village-path'


def revise(before):
    after = copy.deepcopy(before)
    p = after['episode']
    scenes = {s['id']: s['scene'] for s in p['scenes']}
    reeds, grove = scenes[REEDS]['story'], scenes[GROVE]['story']
    zones = reeds['zones']
    north = next(z for z in zones if z['id'] == 'route-reeds-grove-passage')
    assert north['sceneId'] == GROVE
    left = copy.deepcopy(north)
    left.update(id='route-reeds-grove-left-passage',
                name='Левая тропа к роще', nameUk='Ліва стежка до гаю',
                x=16, y=8, points=[[8, 0], [20, 0], [23, 12], [11, 14]],
                approachPath=[[43, 48], [36, 39], [29, 32], [25, 26],
                              [24, 21], [20, 15], [16, 8]])
    # Share the original warning/once flag. The invisible approach zone covers
    # the other branch; it adds no duplicate skull or new dialogue system.
    notice = copy.deepcopy(next(z for z in zones if z['id'] == 'route-reeds-notice-zone'))
    notice.update(id='route-reeds-left-notice-zone',
                  name='Левая тропа · предупреждение', nameUk='Ліва стежка · застереження',
                  x=28, y=30, points=[[19, 19], [32, 19], [39, 33], [31, 40], [22, 33]],
                  markerVisible=False)
    for zone in [left, notice]:
        zones[:] = [z for z in zones if z['id'] != zone['id']]
        zones.append(zone)
    reeds['forwardOnlyTargets'] = [GROVE]
    grove['forwardOnlyTargets'] = [VILLAGE]
    exit_zone = next(z for z in grove['zones'] if z['id'] == 'route-grove-reeds-passage')
    # Retain its ID, position, icon and safe approach path for saved/editor data.
    exit_zone.update(name='Выйти к дороге', nameUk='Вийти до дороги',
                     sceneId=VILLAGE, entryId='', effect='route-grove-left')
    look = next(t for t in scenes[GROVE]['tokens'] if t['id'] == 'route-point-trunk')
    # The old anchor (70.34, 19.04) is inside the blocked bank, far from the
    # authored approachPath endpoint (49, 29). Inspect from the dry path.
    look.update(x=49, y=26)
    changed_nodes = set()
    for n in p['nodes']:
        if n['id'] in ['route-grove-escape', 'route-grove-leave']:
            for link in n.get('links', []):
                if link.get('sceneId') == REEDS:
                    link.update(sceneId=VILLAGE, to='route-village-martyuk-arrival',
                                label='Выйти к дороге', labelUk='Вийти до дороги')
                    changed_nodes.add(n['id'])
    if p.get('activeSceneId') in [REEDS, GROVE]:
        p['scene'] = copy.deepcopy(scenes[p['activeSceneId']])
    # Exact scope guard: no mass rewriting, no terrain/camera/token changes.
    check = copy.deepcopy(p)
    for row in check['scenes']:
        if row['id'] in [REEDS, GROVE]:
            original = next(s['scene'] for s in before['episode']['scenes'] if s['id'] == row['id'])
            row['scene']['story']['zones'] = copy.deepcopy(original['story']['zones'])
            if row['id'] == GROVE:
                target = next(t for t in row['scene']['tokens'] if t['id'] == 'route-point-trunk')
                old = next(t for t in original['tokens'] if t['id'] == target['id'])
                target['x'], target['y'] = old['x'], old['y']
            if 'forwardOnlyTargets' in original['story']:
                row['scene']['story']['forwardOnlyTargets'] = original['story']['forwardOnlyTargets']
            else:
                row['scene']['story'].pop('forwardOnlyTargets', None)
    for n in check['nodes']:
        if n['id'] in changed_nodes:
            n['links'] = copy.deepcopy(next(old['links'] for old in before['episode']['nodes'] if old['id'] == n['id']))
    check['scene'] = copy.deepcopy(before['episode']['scene'])
    assert check == before['episode'], 'Edit outside the two routes and obsolete return links'
    return after


if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:3])
    destination.parent.mkdir(parents=True, exist_ok=True)
    result = revise(json.loads(source.read_text()))
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print('Prepared two reeds exits, shared warning and onward grove passage; unrelated author data preserved.')

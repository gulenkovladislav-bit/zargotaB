#!/usr/bin/env python3
"""Move the existing warning to a clickable approach marker in a fresh exchange."""
import copy
import json
import sys
from pathlib import Path

source, target = map(Path, sys.argv[1:3])
before = json.loads(source.read_text())
after = copy.deepcopy(before)
episode = after['episode']
scene_id = 'scene-esteros-route-reeds'
scene = next(row['scene'] for row in episode['scenes'] if row['id'] == scene_id)
zone = next(z for z in scene['story']['zones'] if z['id'] == 'route-reeds-notice-zone')
assert zone['entryId'] == 'route-reeds-passage-notice'
assert any(n['id'] == zone['entryId'] for n in episode['nodes'])
# The same event handles a click and physical approach; its existing afterEffect
# hides the marker and prevents another automatic warning on later visits.
zone.update(x=52, y=36, points=[[44, 28], [59, 28], [60, 47], [44, 47]],
            mode='passage', delaySeconds=0, markerVisible=True, marker='☠',
            size=38, once=True, unless='route-grove-noticed')
if episode.get('activeSceneId') == scene_id:
    episode['scene'] = copy.deepcopy(scene)
assert before['episode']['nodes'] == episode['nodes']
for row in before['episode']['scenes']:
    if row['id'] != scene_id:
        assert row == next(r for r in episode['scenes'] if r['id'] == row['id'])
old = next(r['scene'] for r in before['episode']['scenes'] if r['id'] == scene_id)
restored = copy.deepcopy(scene)
restored['story']['zones'] = copy.deepcopy(old['story']['zones'])
assert restored == old, 'Only the warning zone may change'
for z in old['story']['zones']:
    if z['id'] != zone['id']:
        assert z == next(n for n in scene['story']['zones'] if n['id'] == z['id'])
target.write_text(json.dumps(after, ensure_ascii=False, indent=2) + '\n')
print('Prepared one warning marker; dialogue, camera, terrain and other scenes preserved.')

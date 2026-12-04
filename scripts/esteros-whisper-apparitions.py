#!/usr/bin/env python3
"""Apply the author's faint, proximity-only grove encounter to a live snapshot."""
import copy
import json
import sys
from pathlib import Path

source, destination = map(Path, sys.argv[1:3])
before = json.loads(source.read_text())
after = copy.deepcopy(before)
episode = after['episode']
sid = 'scene-esteros-route-whisper-wood'
scene = next(s['scene'] for s in episode['scenes'] if s['id'] == sid)
cfg = scene['story']['dreadEncounter']
cfg.pop('contact', None)
cfg.pop('approach', None)
cfg.pop('staging', None)
cfg['fogLayers'] = True
cfg['apparitions'] = {
    'enabled': True, 'opacityScale': 0.3,
    'fadeInSeconds': 2.4, 'holdSeconds': 16, 'fadeOutSeconds': 1.6,
    'gapSeconds': 1.4, 'warningRadiusCells': 2.8, 'lethalRadiusCells': 1,
    'warningNodeId': 'route-grove-warning-run',
    'poses': [
        {'x': 49, 'y': 19, 'height': 100, 'opacity': 0.4,
         'inPassage': True, 'lookX': 50, 'lookY': 43, 'lookHeight': 24},
        {'x': 37, 'y': 43, 'height': 180, 'opacity': 0.58},
        {'x': 61, 'y': 36, 'height': 150, 'opacity': 0.48},
        {'x': 61, 'y': 62, 'height': 245, 'opacity': 0.72},
        {'x': 43, 'y': 74, 'height': 280, 'opacity': 0.74},
    ],
}
for node in episode['nodes']:
    if node['id'] == 'route-grove-warning-run':
        node['text'] = 'Чем ближе к нему, тем холоднее… Пальцев уже не чувствую. Нет. Дальше нельзя.'
        node['textUk'] = 'Що ближче до нього, то холодніше… Пальців уже не відчуваю. Ні. Далі не можна.'
    # This former timed warning is no longer triggered. Keep the editable node,
    # but remove its obsolete claim of an inexorable approach.
    elif node['id'] == 'route-grove-warning-nearer':
        node['text'] = 'Только что он был у другого дерева. Ни шороха…'
        node['textUk'] = 'Щойно він був біля іншого дерева. Ані шелесту…'
if episode.get('activeSceneId') == sid:
    episode['scene'] = copy.deepcopy(scene)

# Verify the precise scope, including every camera, marker and inspection.
check = copy.deepcopy(episode)
for node in check['nodes']:
    if node['id'] in ['route-grove-warning-run', 'route-grove-warning-nearer']:
        old = next(n for n in before['episode']['nodes'] if n['id'] == node['id'])
        node['text'], node['textUk'] = old['text'], old['textUk']
next(s['scene'] for s in check['scenes'] if s['id'] == sid)['story']['dreadEncounter'] = copy.deepcopy(
    next(s['scene'] for s in before['episode']['scenes'] if s['id'] == sid)['story']['dreadEncounter'])
check['scene'] = copy.deepcopy(before['episode']['scene'])
assert check == before['episode'], 'Unexpected edit outside the encounter'
destination.write_text(json.dumps(after, ensure_ascii=False, indent=2) + '\n')
print('Prepared faint apparitions and one ordinary proximity dialogue; other scene data preserved.')

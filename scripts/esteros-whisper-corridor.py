#!/usr/bin/env python3
"""Restore the author's corridor encounter from a fresh live snapshot."""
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
cfg['approach']['enabled'] = True
cfg['approach']['maxSpeed'] = 1
cfg['fogLayers'] = True

# Remove only the untouched branch authored for the rejected interaction.
# Its exact prior version remains in the task's backup/export.
rejected = json.loads(Path('output/whisper-contact-review/readback.exchange.json').read_text())['episode']
discarded = {n['id']: n for n in rejected['nodes'] if n['id'].startswith('whisper-contact-')}
assert len(discarded) == 13
for n in episode['nodes']:
    if n['id'] in discarded:
        assert n == discarded[n['id']], 'Preserve author edit: ' + n['id']
episode['nodes'] = [n for n in episode['nodes'] if n['id'] not in discarded]
assert episode['speakers']['whisper-contact-voice'] == rejected['speakers']['whisper-contact-voice']
episode['speakers'].pop('whisper-contact-voice')
for n in episode['nodes']:
    if n['id'] == 'route-grove-warning-run':
        n['text'] = 'Он не остановится. Надо уходить. Сейчас.'
        n['textUk'] = 'Він не зупиниться. Треба йти. Зараз.'
if episode.get('activeSceneId') == sid:
    episode['scene'] = copy.deepcopy(scene)

# No terrain, camera, markers, inspection text, other scenes or rewards change.
check = copy.deepcopy(episode)
check['nodes'] = copy.deepcopy(before['episode']['nodes'])
check['speakers'] = copy.deepcopy(before['episode']['speakers'])
next(s['scene'] for s in check['scenes'] if s['id'] == sid)['story']['dreadEncounter'] = copy.deepcopy(
    next(s['scene'] for s in before['episode']['scenes'] if s['id'] == sid)['story']['dreadEncounter'])
check['scene'] = copy.deepcopy(before['episode']['scene'])
assert check == before['episode']
assert all(link.get('to') not in discarded for n in episode['nodes'] for link in n.get('links', []))
destination.write_text(json.dumps(after, ensure_ascii=False, indent=2) + '\n')
print('Prepared corridor approach; 13 untouched experimental nodes removed; original warnings restored.')

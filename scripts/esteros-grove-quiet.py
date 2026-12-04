"""Remove the two continuous rustle loops from a fresh episode exchange."""
import copy
import json
import sys
from pathlib import Path

SID = 'scene-esteros-route-whisper-wood'

def revise(before):
    after = copy.deepcopy(before)
    episode = after['episode']
    scene = next(row['scene'] for row in episode['scenes'] if row['id'] == SID)
    scene['story']['ambience'] = ''
    scene['story']['ambienceLoop'] = False
    for zone in scene['story'].get('zones', []):
        if zone['id'] == 'grove-reed-sound':
            zone['enabled'] = False
    if episode.get('activeSceneId') == SID:
        episode['scene'] = copy.deepcopy(scene)
    return after

if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:3])
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(revise(json.loads(source.read_text())), ensure_ascii=False, indent=2) + '\n')
    print(destination)

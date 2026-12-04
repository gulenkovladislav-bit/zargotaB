"""Make the existing shore stick a visible native object in a fresh exchange snapshot."""
import json
import pathlib
import sys

source, target = map(pathlib.Path, sys.argv[1:])
wrapper = json.loads(source.read_text())
episode = wrapper['episode']
assert episode.get('heroTokenId') == 'esteros-child-viewpoint'
scene_id = 'scene-mvctoydb'
scene = next(s['scene'] for s in episode['scenes'] if s['id'] == scene_id)
stick = next(t for t in scene['tokens'] if t['id'] == 'worm-point-stick')
stick.update(type='object', image='assets/stories/items/esteros/worm-dig-v1/digging-stick.png',
             size=140, rotation=20)
node = next(n for n in episode['nodes'] if n['id'] == 'worm-stick')
node.update(text='Это моя палка.', textUk='Це моя палиця.')
hide = dict(type='hide', sceneId=scene_id, kind='tokens', id=stick['id'])
actions = node.setdefault('afterWorldActions', [])
if hide not in actions:
    actions.append(hide)
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps(wrapper, ensure_ascii=False, indent=2) + '\n')

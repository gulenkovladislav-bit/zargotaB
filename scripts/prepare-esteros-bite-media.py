"""Apply only bite media settings to a fresh exchange envelope."""
import copy
import json
import sys
from pathlib import Path

source, target = map(Path, sys.argv[1:])
original = json.loads(source.read_text())
result = copy.deepcopy(original)
episode = result['episode']
cfg = episode['minigames']['snakeReach']
cfg.update(heartbeatSound='assets/stories/audio/esteros/heartbeat-bite-v1.wav', heartbeatVolume=0.45)
node = next(n for n in episode['nodes'] if n['id'] == cfg['failureNodeId'])
for page in [node] + node.get('slides', []):
    page.update(image='assets/stories/esteros/snake/bitten-palm-v1.png', imageFit='cover', imageMotion='none')
assert not target.exists()
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(target)

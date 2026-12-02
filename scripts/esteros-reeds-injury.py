"""Add only the approved token injury presentation to a fresh reeds snapshot."""
import copy,json,sys
from pathlib import Path
before=json.loads(Path(sys.argv[1]).read_text());after=copy.deepcopy(before)
p=after['episode'];sid='scene-esteros-route-reeds'
s=next(r['scene'] for r in p['scenes'] if r['id']==sid)
s['story']['tokenAmbush']['injury']={
 'portrait':'assets/stories/portraits/esteros-meshchera-v1/06-anxious.png',
 'drops':'assets/stories/esteros/reeds-injury-v1/blood-drops.png',
 'claws':'assets/stories/esteros/reeds-injury-v1/three-claws.png',
 'heartbeat':'assets/stories/audio/esteros/heartbeat-bite-v1.wav'
}
if p['activeSceneId']==sid:p['scene']=copy.deepcopy(s)
assert before['episode']['nodes']==p['nodes']
for row in before['episode']['scenes']:
 if row['id']!=sid:assert row==next(r for r in p['scenes'] if r['id']==row['id'])
Path(sys.argv[2]).write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
print('Prepared reeds injury only; dialogue, positions and other scenes unchanged.')

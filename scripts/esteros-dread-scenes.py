"""Targeted update of a fresh exchange snapshot; preserve unrelated episode edits."""
import json, sys
from pathlib import Path
p=Path(sys.argv[1]); wrapper=json.loads(p.read_text()); e=wrapper['episode']
assets='assets/stories/creatures/esteros-route-v2/'
records={s['id']:s['scene'] for s in e['scenes']}
grove=records['scene-esteros-route-whisper-wood']; reeds=records['scene-esteros-route-reeds']
grove['story']['zones']=[z for z in grove['story']['zones'] if z['id'] not in ['route-grove-sound','route-grove-warning','route-grove-approach']]
grove['story']['dreadEncounter']={'enabled':True,'sprite':assets+'whisperer.png','lookImage':assets+'dark-gap.png','sound':'assets/stories/audio/esteros/route-v1/whispers.wav','x':49,'y':24,'size':185,'riseSeconds':150,'appearSeconds':90}
for t in grove['tokens']:
 if t['id']=='route-point-trunk':
  t.update(entryId='route-grove-look',markerVisible=False,unmarkedLook=True,hideAfterUse=False,once=False,size=125)
 if t['id']=='route-whisper-token': t.update(visible=False,enabled=False)
if not any(n['id']=='route-grove-look' for n in e['nodes']):
 e['nodes'].append({'id':'route-grove-look','kind':'dialogue','title':'Тёмный проход','titleUk':'Темний прохід','encounterLook':True,'text':'','textUk':'','links':[]})
for z in reeds['story']['zones']:
 if z['id']=='route-lurker-trigger':
  z.pop('entryId',None); z['burstEncounter']={'sprite':assets+'lurker.png'}
for t in reeds['tokens']:
 if t['id']=='route-lurker-token':t.update(visible=False,enabled=False)
for item in e['storyItems']:
 m=item.get('travelMap')
 if not m:continue
 m['progressiveReveal']=True
 for d in m['destinations']:
  if d.get('sceneId') and d['id']!='food-shore': d['progressiveRoute']=True
  if d['id']=='danger-1':d['revealAfterScenes']=['scene-esteros-route-reeds']
# The active scene is mirrored in the export schema.
if e.get('activeSceneId') in records:e['scene']=records[e['activeSceneId']]
out=Path(sys.argv[2]);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(wrapper,ensure_ascii=False,indent=2)+'\n')
print(out)

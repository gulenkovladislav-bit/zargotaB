"""Replace the grove's scene exit with the existing map route; tune reeds pressure."""
import copy,json,sys
from pathlib import Path
REEDS='scene-esteros-route-reeds'
GROVE='scene-esteros-route-whisper-wood'

def revise(before):
 after=copy.deepcopy(before);e=after['episode'];scenes={r['id']:r['scene'] for r in e['scenes']}
 g=scenes[GROVE]['story']
 g['zones']=[z for z in g['zones'] if z['id']!='route-grove-reeds-passage']
 # The creature closes ground sooner, while retaining the tested strike timing.
 scenes[REEDS]['story']['tokenAmbush']['advance'].update(step=3.5,pauseSeconds=1.65)
 for item in e.get('storyItems',[])+e.get('player',{}).get('inventoryItems',[]):
  if item.get('itemId')!='esteros-mothers-map':continue
  for d in item.get('travelMap',{}).get('destinations',[]):
   if d['id']=='route-village-path':
    d['revealAfterScenes']=list(dict.fromkeys(d.get('revealAfterScenes',[])+[GROVE]))
 if e.get('activeSceneId') in [REEDS,GROVE]:e['scene']=copy.deepcopy(scenes[e['activeSceneId']])
 check=copy.deepcopy(e);orig=before['episode'];oldscenes={r['id']:r['scene'] for r in orig['scenes']}
 for row in check['scenes']:
  if row['id']==GROVE:row['scene']['story']['zones']=copy.deepcopy(oldscenes[GROVE]['story']['zones'])
  if row['id']==REEDS:row['scene']['story']['tokenAmbush']['advance']=copy.deepcopy(oldscenes[REEDS]['story']['tokenAmbush']['advance'])
 check['storyItems']=orig['storyItems'];check['player']=orig['player'];check['scene']=orig['scene']
 assert check==orig,'unrelated episode data changed'
 # In the two item collections, only the destination reveal condition may change.
 for old,new in zip(orig.get('storyItems',[])+orig.get('player',{}).get('inventoryItems',[]),e.get('storyItems',[])+e.get('player',{}).get('inventoryItems',[])):
  restored=copy.deepcopy(new)
  for d in restored.get('travelMap',{}).get('destinations',[]):
   if d['id']=='route-village-path':d['revealAfterScenes']=next(o for o in old['travelMap']['destinations'] if o['id']==d['id'])['revealAfterScenes']
  assert restored==old,'unrelated inventory data changed'
 return after
if __name__=='__main__':
 src,dst=map(Path,sys.argv[1:3]);dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(json.dumps(revise(json.loads(src.read_text())),ensure_ascii=False,indent=2)+'\n');print(dst)

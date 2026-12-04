#!/usr/bin/env python3
"""Patch only the ambush settings in a fresh editor-exchange snapshot."""
import copy,json,sys
from pathlib import Path
src=Path(sys.argv[1]);dst=Path(sys.argv[2]);doc=json.loads(src.read_text());before=copy.deepcopy(doc['episode']);e=doc['episode']
s=next(s for s in e['scenes'] if s['id']=='scene-esteros-route-reeds')['scene'];c=s['story']['tokenAmbush']
c['attackRadius']=205
c['timing']={**c.get('timing',{}),'reactionSeconds':.65,'windupSeconds':.55,'lungeSeconds':.20,'recoverSeconds':2.6,'sidestepSeconds':.38}
c['advance']['pauseSeconds']=2.35
c['music'].update(sound='assets/stories/audio/esteros/reeds-chase-v1/chase-scene-music-2.mp3',volume=.55,fadeInMs=250)
c['injury']['impact']='assets/stories/audio/esteros/reeds-hit-v1/flesh-impact-v2.wav'
if e.get('activeSceneId')=='scene-esteros-route-reeds':e['scene']=copy.deepcopy(s)
# Prove the scene settings are the only episode changes.
check=copy.deepcopy(e)
next(s for s in check['scenes'] if s['id']=='scene-esteros-route-reeds')['scene']['story']['tokenAmbush']=copy.deepcopy(next(s for s in before['scenes'] if s['id']=='scene-esteros-route-reeds')['scene']['story']['tokenAmbush'])
check['scene']=before['scene']
assert check==before,'unexpected episode changes'
dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n');print(dst)

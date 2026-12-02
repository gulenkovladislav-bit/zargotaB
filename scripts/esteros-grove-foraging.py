"""Narrow guarded patch: one existing grove, optional tactile food search."""
import copy,json,sys
from pathlib import Path
SID='scene-esteros-route-whisper-wood'
def revise(before):
 after=copy.deepcopy(before);e=after['episode'];nodes={n['id']:n for n in e['nodes']}
 scene=next(s['scene'] for s in e['scenes'] if s['id']==SID)
 cfg=scene['story']['dreadEncounter']['respite']
 cfg.update(direction='foraging',calmSeconds=18,calmFallbackSeconds=65,uneaseSeconds=13,
  uneaseBlockedNodeId='route-grove-listen',scrapeSound='assets/stories/audio/surfaces/recorded-v1/dirt-02.wav')
 for encounter in e['minigames']['wormDig']['encounters']:
  if encounter.get('sceneId')==SID:encounter['groveSearch']=True
 changed={'route-grove-presence','worm-route-whisper-wood-1'}
 nodes['route-grove-presence'].update(title='Между деревьями',titleUk='Між деревами',
  text='Он был у другого дерева… Я здесь больше не останусь. К дороге.',
  textUk='Він був біля іншого дерева… Я тут більше не залишусь. До дороги.',slides=[],emotion='worried')
 nodes['worm-route-whisper-wood-1'].update(
  text='Под листьями сыро. Разгребу — может, здесь ещё что-нибудь осталось.',
  textUk='Під листям вогко. Розгребу — може, тут іще щось залишилося.')
 n=copy.deepcopy(nodes['route-grove-catch-breath']);n.update(id='route-grove-listen',title='Прислушаться',titleUk='Прислухатися',
  text='Тихо… Кто здесь?',textUk='Тихо… Хто тут?',emotion='worried',x=1800,y=4800)
 if n['id'] in nodes:nodes[n['id']].update(n)
 else:e['nodes'].append(n)
 if e.get('activeSceneId')==SID:e['scene']=copy.deepcopy(scene)
 # Assert that locations, author edits, inventory/rewards and routing outside this
 # exact patch remain byte-for-byte equivalent as decoded JSON.
 check=copy.deepcopy(e);old=before['episode'];oldnodes={n['id']:n for n in old['nodes']}
 check['nodes']=[copy.deepcopy(oldnodes[n['id']]) if n['id'] in changed else n for n in check['nodes'] if n['id']!='route-grove-listen']
 if 'route-grove-listen' in oldnodes:check['nodes'].append(copy.deepcopy(oldnodes['route-grove-listen']))
 for s in check['scenes']:
  if s['id']==SID:s['scene']=copy.deepcopy(next(x['scene'] for x in old['scenes'] if x['id']==SID))
 check['scene']=copy.deepcopy(old['scene']);check['minigames']['wormDig']=copy.deepcopy(old['minigames']['wormDig'])
 assert check==old,'unrelated episode change'
 return after
if __name__=='__main__':
 src,dst=map(Path,sys.argv[1:3]);dst.parent.mkdir(parents=True,exist_ok=True)
 dst.write_text(json.dumps(revise(json.loads(src.read_text())),ensure_ascii=False,indent=2)+'\n');print(dst)

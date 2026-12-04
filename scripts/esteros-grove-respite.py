"""One-location respite -> unease -> apparition, from a fresh guarded exchange."""
import copy,json,sys
from pathlib import Path
SID='scene-esteros-route-whisper-wood'
PREFIX='assets/stories/audio/esteros/grove-respite-v1/'
def revise(before):
 after=copy.deepcopy(before);e=after['episode'];nodes={n['id']:n for n in e['nodes']}
 scene=next(r['scene'] for r in e['scenes'] if r['id']==SID);st=scene['story']
 # Quiet water is already spatially placed. Repeated rustle Foley sounds like footsteps.
 st.update(ambience='',ambienceLoop=False,volume=.65,ambienceStart=0,ambienceContinue=False,ambienceGroup='esteros-grove-respite')
 for zone in st.get('zones',[]):
  if zone['id']=='grove-reed-sound':zone['enabled']=False
 cfg=st['dreadEncounter'];cfg['respite']={
  'enabled':True,'calmSeconds':25,'calmFallbackSeconds':60,'uneaseSeconds':22,'uneaseFallbackSeconds':45,'revealSeconds':10,
  'readyFlag':'route-grove-ready','leftFlag':'route-grove-left','survivedFlag':'route-whisper-survived',
  'blockedNodeId':'route-grove-catch-breath','revealNodeId':'route-grove-presence',
  'stepSound':PREFIX+'stray-step.wav','breathSound':PREFIX+'breath.wav',
  'activities':[{'dialogue':n} for n in ['route-grove-cloth','route-grove-board','route-grove-trap']]+[{'flag':'worm-dug-route-whisper-wood-'+str(i)} for i in (1,2)]}
 # The first image remains far in the passage; no compulsory close approach.
 cfg['apparitions'].update(fadeInSeconds=4,fadeOutSeconds=3,holdSeconds=20,gapSeconds=3)
 for t in scene['tokens']:
  if t['id']=='route-whisper-token':t.update(name='Шепотник',nameUk='Шепітник')
 changed=set()
 def line(id,ru,uk,emotion='thinking'):
  n=nodes[id];n.update(text=ru,textUk=uk,emotion=emotion,slides=[]);changed.add(id)
 line('route-grove-arrive','Здесь можно отдышаться. Ноги совсем не держат.','Тут можна віддихатися. Ноги зовсім не тримають.','weary')
 line('route-lurker-risk','Не слышно его. Только вода… Дай отдышаться.','Його не чути. Тільки вода… Дай віддихатися.','weary')
 line('route-grove-cloth','Промокла насквозь. Еду в такую не завернёшь.','Промокла наскрізь. Їжу в таку не загорнеш.')
 line('route-grove-board','Зарубки забились мхом. Ничего не разобрать.','Зарубки забилися мохом. Нічого не розібрати.')
 # Keep the familiar window, portraits, interaction IDs and existing rewards.
 template=nodes['route-grove-warning-run']
 for i,(id,title,titleUk,ru,uk,emotion) in enumerate([
  ('route-grove-catch-breath','Перевести дух','Перевести подих','Дай отдышаться… Я больше так не пробегу.','Дай віддихатися… Я більше так не пробіжу.','weary'),
  ('route-grove-presence','Чужой шаг','Чужий крок','Это не мои шаги… Надо к дороге.','Це не мої кроки… Треба до дороги.','worried')]):
  n=copy.deepcopy(template);n.update(id=id,title=title,titleUk=titleUk,text=ru,textUk=uk,emotion=emotion,slides=[],links=[],x=1800,y=4400+i*200)
  n.pop('effect',None);n.pop('musicEvent',None)
  if id in nodes:nodes[id].update(n)
  else:e['nodes'].append(n)
 if e.get('activeSceneId')==SID:e['scene']=copy.deepcopy(scene)
 # Allow only this scene and the four affected arrival/inspection beats.
 old=before['episode'];check=copy.deepcopy(e)
 check['nodes']=[copy.deepcopy(next(n for n in old['nodes'] if n['id']==r['id'])) if r['id'] in changed else r for r in check['nodes'] if r['id'] not in ['route-grove-catch-breath','route-grove-presence']]
 for r in check['scenes']:
  if r['id']==SID:r['scene']=copy.deepcopy(next(o['scene'] for o in old['scenes'] if o['id']==SID))
 check['scene']=copy.deepcopy(old['scene'])
 assert check==old,'unrelated episode change'
 return after
if __name__=='__main__':
 src,dst=map(Path,sys.argv[1:3]);dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(json.dumps(revise(json.loads(src.read_text())),ensure_ascii=False,indent=2)+'\n');print(dst)

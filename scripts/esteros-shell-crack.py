"""Add two independent shell encounters without changing authored scene geometry."""
import copy,json,sys

BASE='assets/stories/esteros/shell-crack/'
def apply(source):
 out=copy.deepcopy(source); e=out['episode']
 def put(seq,value,key='id'):
  for i,old in enumerate(seq):
   if old.get(key)==value[key]:seq[i]=value;return
  seq.append(value)
 encounters=[]
 for site,x,y in [('roots',63,42),('channel',52,32)]:
  sid='scene-esteros-food-'+site; prefix='food-shell-'+site; flag='esteros-shell-'+site+'-taken'
  def node(suffix,ru,uk,emotion='',links=None):
   return dict(id=prefix+'-'+suffix,kind='dialogue',title=ru,titleUk=uk,speaker='esteros-child-thoughts',text=ru,textUk=uk,showPortrait=True,portraitOverride=False,emotion=emotion,textSpeed=43,imageMotion='none',branchOverride=True,editorSceneId=sid,x=2100+(['find','work','take','leave','repeat'].index(suffix)%3)*400,y=(2100 if site=='roots' else 2600)+(['find','work','take','leave','repeat'].index(suffix)//3)*220,links=links or [])
  find=node('find','Ракушка. Створки ещё сомкнуты… Может, не пустая.' if site=='roots' else 'Тяжёлая. Может, внутри ещё что-нибудь осталось.','Мушля. Стулки ще зімкнуті… Може, не порожня.' if site=='roots' else 'Важка. Може, всередині ще щось лишилося.')
  find['links']=[dict(id=prefix+'-crack',to=prefix+'-work',label='Расколоть на камне',labelUk='Розколоти на камені'),dict(id=prefix+'-later',to=prefix+'-leave',label='Пока оставить',labelUk='Поки залишити')]
  find['repeatRoutes']=[dict(requires=flag,to=prefix+'-repeat')]
  take=node('take','Есть немного мяса. Заберу домой.','Є трохи м’яса. Заберу додому.','hopeful')
  take['afterEffect']=flag
  take['resolveEvent']=dict(id='esteros-provisions-for-home',type='hope')
  take['afterWorldActions']=[dict(type='giveItem',itemId='esteros-food-mussel',qty=1,actionId=prefix+'-reward-once',showPickup=True,pickupImage=BASE+'open-meat.png',pickupSound='assets/stories/audio/esteros/root-pull/found.wav',pickupVolume=.3)]
  take['repeatRoutes']=[dict(requires=flag,to=prefix+'-repeat')]
  for n in [find,node('work','Ракушка на камне','Мушля на камені'),take,node('leave','Пока оставлю.','Поки залишу.'),node('repeat','Здесь только пустые створки.','Тут лише порожні стулки.')]:put(e['nodes'],n)
  encounters.append(dict(startNodeId=prefix+'-work',successNodeId=prefix+'-take',abortNodeId=prefix+'-leave',repeatNodeId=prefix+'-repeat',successFlag=prefix+'-opened'))
  token=dict(id=prefix+'-point',type='note',name='Ракушка у воды',nameUk='Мушля біля води',x=x,y=y,size=32,markerSize=22,entryId=prefix+'-find',visible=True,opacity=1,hideAfterInteraction=True)
  scene=next(s for s in e['scenes'] if s['id']==sid)['scene']
  put(scene['tokens'],token)
  if e.get('activeSceneId')==sid:put(e['scene']['tokens'],copy.deepcopy(token))
  quest=next((q for q in e.get('quests',[]) if q['id']=='food-search'),None)
  if quest and take['id'] not in quest.setdefault('dialogueIds',[]):quest['dialogueIds'].append(take['id'])
 cfg=dict(enabled=True,soundEnabled=True,soundVolume=.3,image=BASE+'stone-background.png',wholeImage=BASE+'whole.png',crackedImage=BASE+'cracked.png',openImage=BASE+'open-meat.png',hitSound='assets/stories/audio/esteros/shell-crack/hit.wav',openSound='assets/stories/audio/esteros/shell-crack/open.wav',encounters=encounters)
 e.setdefault('minigames',{})['shellCrack']=cfg
 put(e.setdefault('storyItems',[]),dict(itemId='esteros-food-mussel',name='Мясо моллюска',nameUk='М’ясо молюска',description='Немного мяса из раскрытой речной ракушки. Скудный припас для дома.',descriptionUk='Трохи м’яса з розкритої річкової мушлі. Убогий припас для дому.',image=BASE+'open-meat.png',inspectImage=BASE+'open-meat.png',qty=1,stackable=True,inspectSound='assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',inspectVolume=.09,inspectSpeaker='Эстерос · мысли',inspectSpeakerUk='Естерос · думки',inspectText='Совсем немного. Но и это заберу домой.',inspectTextUk='Зовсім небагато. Але й це заберу додому.'),'itemId')
 # Every pre-existing object and all terrain/camera/audio settings remain exact.
 for old,new in zip(source['episode']['scenes'],e['scenes']):
  a,b=copy.deepcopy(old),copy.deepcopy(new)
  b['scene']['tokens']=[t for t in b['scene']['tokens'] if t['id'] not in ['food-shell-roots-point','food-shell-channel-point']]
  a['scene']['tokens']=[t for t in a['scene']['tokens'] if t['id'] not in ['food-shell-roots-point','food-shell-channel-point']]
  assert a==b
 return out

if __name__=='__main__':
 src,dst=sys.argv[1:];out=apply(json.load(open(src)));open(dst,'w').write(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

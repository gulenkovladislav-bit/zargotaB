"""Targeted root audio and fictional food-rule update; preserve scene/author layout."""
import copy,json,sys

def apply(data):
 out=copy.deepcopy(data);e=out['episode'];nodes={n['id']:n for n in e['nodes']}
 find=nodes['food-roots-find']
 # Preserve the authored opening, add the rule before the player's choice.
 slides=find.setdefault('slides',[])
 old='Мама такие резала совсем тонко. В тарелке казалось больше.'
 for line in slides:
  if line.get('text')==old:
   line.update(text='Мама сначала вываривала их целиком. А потом резала тонко-тонко, чтобы в миске казалось больше.',textUk='Мама спершу виварювала їх цілими. А потім різала тоненько-тоненько, щоб у мисці здавалося більше.')
 rule='Только бы не надорвать. Повреждённый так и останется ядовитым — сколько ни вари.'
 if not any(x.get('text')==rule for x in slides):
  slides.append({'text':rule,'textUk':'Тільки б не надірвати. Пошкоджений так і лишиться отруйним — хоч скільки вари.','emotion':'worried','showPortrait':True,'portraitOverride':False})
 take=nodes['food-roots-take']
 take.update(text='Целые. Дома выварю — будет хоть немного еды.',textUk='Цілі. Удома виварю — буде хоч трохи їжі.')
 for a in take.get('afterWorldActions',[]):
  if a.get('type')=='giveItem' and a.get('itemId')=='esteros-food-roots':
   a.update(showPickup=True,pickupSound='assets/stories/audio/esteros/root-pull/found.wav',pickupVolume=.3)
 broken=nodes['food-roots-broken']
 warning='Даже если выкопаю остаток, в котелок его уже нельзя. Зря только руки в земле.'
 if not any(x.get('text')==warning for x in broken.setdefault('slides',[])):
  broken['slides'].append({'text':warning,'textUk':'Навіть якщо викопаю рештку, до казанка її вже не можна. Даремно тільки руки в землі.','emotion':'sad','showPortrait':True,'portraitOverride':False})
 for item in e.get('storyItems',[])+e.get('player',{}).get('inventoryItems',[]):
  if item.get('itemId')=='esteros-food-roots':
   item.update(description='Несколько целых болотных корней. Сырые ядовиты: перед едой их нужно выварить целиком. Повреждённые непригодны в пищу.',descriptionUk='Кілька цілих болотних коренів. Сирі отруйні: перед їжею їх треба виварити цілими. Пошкоджені непридатні до їжі.')
 cfg=e['minigames']['rootPull'];cfg.update(soundEnabled=True,soundVolume=.3)
 for cue in ['rock','strain','break','release']:cfg[cue+'Sound']='assets/stories/audio/esteros/root-pull/'+cue+'.wav'
 assert e['scenes']==data['episode']['scenes'] and e['scene']==data['episode']['scene']
 return out
if __name__=='__main__':
 src,dst=sys.argv[1:];d=apply(json.load(open(src)));open(dst,'w').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')

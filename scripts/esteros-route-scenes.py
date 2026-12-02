"""Add the author's four route scenes to a fresh exchange wrapper, preserving old scenes."""
import copy
import json
import pathlib
import sys

source = pathlib.Path(sys.argv[1])
target = pathlib.Path(sys.argv[2])
wrapper = json.loads(source.read_text())
e = wrapper['episode']
ART = 'assets/stories/backgrounds/esteros-route-v1/'
AUDIO = 'assets/stories/audio/esteros/route-v1/'
HERO = e['heroTokenId']
THOUGHT = 'esteros-child-thoughts'
MAP = 'esteros-mothers-map'
PREFIX = 'scene-esteros-route-'
new_nodes = []
new_scenes = []

def page(ru, uk, emotion='weary', speaker=THOUGHT):
    return dict(text=ru, textUk=uk, emotion=emotion, speaker=speaker,
                showPortrait=True, portraitOverride=False)

def node(key, title, title_uk, ru, uk, scene, emotion='weary', slides=None, **kw):
    n = dict(id='route-'+key, kind='dialogue', title=title, titleUk=title_uk,
             **page(ru, uk, emotion), textSpeed=43, textAnimation='typewriter',
             imageMotion='none', branchOverride=True, editorSceneId=PREFIX+scene,
             x=360+(len(new_nodes)%4)*380, y=3100+(len(new_nodes)//4)*260,
             links=[], slides=slides or [])
    n.update(kw)
    new_nodes.append(n)
    return n

def link(n, to, ru='Продолжить', uk='Продовжити', **kw):
    n['links'].append(dict(id=n['id']+'-'+str(len(n['links'])), to=to,
                           label=ru, labelUk=uk, **kw))

def zone(key, ru, uk, points=None, **kw):
    z=dict(id='route-'+key, name=ru, nameUk=uk, x=50, y=50, enabled=True,
           markerVisible=False, boardWidth=24, boardHeight=16)
    if points: z['points']=points
    z.update(kw)
    return z

def blocked(key, points):
    return zone(key, 'Граница тропы', 'Межа стежки', points, blocked=True,
                blockedMessage='За тропой вязкая вода и густые заросли.',
                blockedMessageUk='За стежкою в’язка вода й густі зарості.')

def point(key, ru, uk, x, y, entry, radius=1):
    return dict(id='route-point-'+key, type='note', name=ru, nameUk=uk, x=x, y=y,
                size=32, markerSize=22, entryId='route-'+entry, visible=True,
                opacity=1, hideAfterInteraction=True, interactionRadiusScale=radius)

hero_template=next(t for s in e['scenes'] if s['id']=='scene-esteros-food-channel'
                   for t in s['scene']['tokens'] if t['id']==HERO)

def scene(key, ru, uk, spawn, tokens, zones):
    hero=copy.deepcopy(hero_template);hero.update(x=spawn[0],y=spawn[1])
    settings=dict(spawnX=spawn[0],spawnY=spawn[1], cameraZoom=1, cameraFit='cover',
                  movementSpeed=.5, ambience='assets/stories/audio/esteros/the-last-of-us-main-menu.mp3',
                  volume=.8, ambienceStart=8, ambienceLoop=True,
                  ambienceGroup='esteros-food-day', ambienceContinue=True, zones=zones,
                  blockedMessage='Дальше вода и густые заросли.',
                  blockedMessageUk='Далі вода й густі зарості.')
    # Quiet existing surface sounds; contours remain editable with the standard zone tools.
    settings['zones'].insert(0,zone(key+'-steps','Сырая земля','Волога земля',
        [[0,0],[100,0],[100,100],[0,100]],surface='mud',surfaceEffects=False,
        surfaceSoundEnabled=True,surfaceVolume=.11))
    settings['zones'].insert(1,zone(key+'-water','Вода за камышом','Вода за очеретом',
        spatial=True,global_=True,loop=True,x=80,y=50,radiusCells=8,volume=.035,
        sound='assets/stories/audio/esteros/shore-water-soft-loop.wav'))
    settings['zones'][1]['global']=settings['zones'][1].pop('global_')
    record=dict(id=PREFIX+key,name=ru,nameUk=uk,scene=dict(name=ru,nameUk=uk,
        boardWidth=24,boardHeight=16,gridSize=64,
        layers=[dict(id='route-bg-'+key,image=ART+key+'.png',visible=True,opacity=1,fit='cover')],
        tokens=[hero]+tokens,story=settings))
    new_scenes.append(record)
    return record

# Quarantine: the barrier is visible from the path; no new named disease or invented village lore.
n=node('quarantine-sign','Знак на дороге','Знак на дорозі',
    'Два шеста крест-накрест. Значит, и в этой деревне заболели.',
    'Дві жердини навхрест. Отже, і в цьому селі захворіли.', 'quarantine','thinking',
    slides=[page('Верёвку натянули поперёк всей тропы. Даже сбоку не пройти, не ступив в воду.',
                 'Мотузку натягнули впоперек усієї стежки. Навіть збоку не пройти, не ступивши у воду.'),
            page('Я бы и сам не пошёл. Только отчего-то хуже, когда тебе уже запретили.',
                 'Я б і сам не пішов. Тільки чомусь гірше, коли тобі вже заборонили.','sad')],
    effect='route-quarantine-seen')
n=node('quarantine-bowl','Миска у верёвки','Миска біля мотузки',
    'Миску оставили с этой стороны. На дне ничего.',
    'Миску лишили з цього боку. На дні нічого.', 'quarantine',
    slides=[page('Наверное, сюда приносят еду. Надеюсь, за ней ещё выходят.',
                 'Мабуть, сюди приносять їжу. Сподіваюся, по неї ще виходять.','sad')])
scene('quarantine','Перекрытая дорога','Перекрита дорога',(57,87),[
    point('sign','Знак у дороги','Знак біля дороги',62,30,'quarantine-sign'),
    point('bowl','Пустая миска','Порожня миска',57,36,'quarantine-bowl')],[
    blocked('quarantine-left',[[0,0],[36,0],[36,27],[34,39],[38,56],[43,73],[46,100],[0,100]]),
    blocked('quarantine-right',[[71,0],[100,0],[100,100],[70,100],[67,77],[61,62],[58,51],[64,40],[70,30]]),
    zone('quarantine-rope','Карантинная преграда','Карантинна перепона',[[33,0],[73,0],[73,25],[33,25]],
         blocked=True,blockedMessage='Тропа перекрыта. За верёвку я не пойду.',
         blockedMessageUk='Стежку перекрито. За мотузку я не піду.')])

# Reeds: proximity attack, then an authored escape choice, never a surprise damage roll.
node('reeds-net','Порванная сеть','Порвана сітка',
    'Сеть разошлась по самому краю. Кто-то тянул её изо всех сил.',
    'Сітка розійшлася по самому краю. Хтось тягнув її щосили.', 'reeds','thinking',
    slides=[page('Дальше между стеблями есть проход. Он ведёт к тому черепу на маминой карте.',
                 'Далі між стеблами є прохід. Він веде до того черепа на маминій мапі.','worried')],
    effect='route-grove-known')
node('reeds-water','Тихая вода','Тиха вода',
    'Камыш качается, а вода под ним почти стоит. Своих шагов здесь не слышно.',
    'Очерет хитається, а вода під ним майже стоїть. Власних кроків тут не чути.', 'reeds','worried')
n=node('lurker','У воды','Біля води',
    'Не коряга.', 'Не корч.', 'reeds','worried',
    image=ART+'lurker-encounter.png',imageFit='cover',
    effect='route-lurker-met',screenFx=dict(type='shake',intensity=.22,durationMs=650),
    beforeActions=[dict(tokenId='route-lurker-token',points=[[61,44]],durationMs=260)],
    slides=[page('Пальцы в иле. Длинные. А я чуть не нагнулся к этой корзине.',
                 'Пальці в мулі. Довгі. А я ледь не нахилився до цього кошика.','worried')])
link(n,'route-lurker-back','Отступить по сухой тропе','Відступити сухою стежкою')
link(n,'route-lurker-risk','Рвануть мимо корзины','Рвонути повз кошик')
for key,ru,uk,damage in [
 ('lurker-back','Пятка на земле. Ещё шаг. Не к воде.','П’ята на землі. Ще крок. Не до води.',0),
 ('lurker-risk','Зацепило ногу. Штанина мокрая — и под ней жжёт.','Зачепило ногу. Штанина мокра — і під нею пече.',1)]:
    n=node(key,'Отойти от воды','Відійти від води',ru,uk,'reeds','worried',
        image=ART+'lurker-encounter.png',imageFit='cover',effect='route-lurker-escaped',
        afterActions=[dict(tokenId='route-lurker-token',points=[[78,31]],durationMs=700,hide=True)],
        openTravelMap=MAP)
    if damage:n.update(damage=damage,effect='route-lurker-scratched')
scene('reeds','Высокий камыш','Високий очерет',(50,89),[
    point('net','Порванная сеть','Порвана сітка',39,58,'reeds-net'),
    point('pool','Вода под камышом','Вода під очеретом',72,34,'reeds-water',1.8),
    dict(id='route-lurker-token',name='Топяной Уродец',nameUk='Болотяний Виродок',
         x=81,y=30,size=128,image='images/beasts/beast_1775681677163.png',visible=False,opacity=1)
 ],[
    blocked('reeds-left',[[0,0],[34,0],[36,28],[32,41],[31,60],[36,78],[39,100],[0,100]]),
    blocked('reeds-right',[[66,0],[100,0],[100,100],[63,100],[64,76],[65,54],[70,41],[64,30]]),
    zone('lurker-trigger','Уродец в камышах','Виродок в очереті',
         [[53,37],[69,37],[69,53],[53,53]],entryId='route-lurker',once=True,
         unless='route-lurker-met',effect='route-lurker-met',sound=AUDIO+'reeds-rush.wav',volume=.25),
    zone('reeds-fringe','Камыш у тропы','Очерет біля стежки',[[35,38],[43,34],[45,67],[37,79]],
         surface='grass',surfaceVolume=.11,surfaceEffects=True,surfaceSoundEnabled=True)
 ])

# Whisper grove: clock advances only during exploration, not while reading.
node('grove-cloth','Ткань на ветке','Тканина на гілці',
    'Зацепилась за сучок. Край порван совсем недавно.',
    'Зачепилася за сучок. Край порвано зовсім недавно.', 'whisper-wood','thinking',
    slides=[page('Можно было просто зацепиться. Я ведь тоже цепляюсь. Но почему тогда всё время смотрю за спину?',
                 'Можна було просто зачепитися. Я ж теж чіпляюся. Але чому тоді весь час озираюся?','worried')])
node('grove-board','Доска во мху','Дошка в моху',
    'На доске были зарубки. Мох забился в каждую.',
    'На дошці були зарубки. Мох забився в кожну.', 'whisper-wood','thinking',
    slides=[page('Кто-то отмечал дорогу. Я своих следов уже почти не вижу.',
                 'Хтось позначав дорогу. Я своїх слідів уже майже не бачу.','worried')])
node('grove-trap','Старая верша','Стара верша',
    'Прутья мягкие. Такая рассыплется, если поднять.',
    'Прути м’які. Така розсиплеться, якщо підняти.', 'whisper-wood',
    slides=[page('Ничего в ней нет. И ладно. Не придётся лезть туда рукой.',
                 'Нічого в ній немає. І добре. Не доведеться лізти туди рукою.')])
node('grove-trunk','Между корнями','Між корінням',
    'Корни почти сошлись над тропой. Здесь даже днём будто уже вечер.',
    'Коріння майже зійшлося над стежкою. Тут навіть удень наче вже вечір.', 'whisper-wood','weary')
n=node('whisper-distant','Кто-то за деревьями','Хтось за деревами',
    'Кто там?', 'Хто там?', 'whisper-wood','worried',effect='route-whisper-heard',
    beforeActions=[dict(tokenId='route-whisper-token',points=[[49,26]],durationMs=900)],
    slides=[page('Показалось, что меня позвали. Так тихо, что я сам не понял, откуда.',
                 'Здалося, що мене покликали. Так тихо, що я сам не зрозумів, звідки.','worried')])
link(n,'route-grove-leave','Вернуться к тропе','Повернутися до стежки')
link(n,'route-grove-stay','Ещё немного осмотреться','Ще трохи озирнутися')
node('grove-stay','Прислушаться','Прислухатися',
    'Я недолго. Только не потерять дорогу.', 'Я ненадовго. Тільки не загубити дорогу.',
    'whisper-wood','worried',effect='route-whisper-stayed')
n=node('whisper-near','Между стволами','Між стовбурами',
    'Он был дальше.', 'Він був далі.', 'whisper-wood','worried',
    effect='route-whisper-close',image=ART+'whisper-encounter.png',imageFit='cover',
    imageMotion=dict(type='approach',durationMs=12000,intensity=.25),
    beforeActions=[dict(tokenId='route-whisper-token',points=[[49,40]],durationMs=2800)],
    slides=[page('Я не слышал ни одного шага. Только этот голос. Уже словно у самого уха.',
                 'Я не чув жодного кроку. Тільки цей голос. Уже наче біля самого вуха.','worried')])
link(n,'route-grove-escape','Уйти, не отвечая','Піти, не відповідаючи')
link(n,'route-whisper-answer','«Что тебе нужно?»','«Що тобі треба?»')
n=node('whisper-answer','Ответ','Відповідь',
    'Я сказал это вслух. И голос повторил — прямо у меня во рту.',
    'Я сказав це вголос. І голос повторив — просто в мене в роті.', 'whisper-wood','worried',
    image=ART+'whisper-encounter.png',imageFit='cover',damage=2,
    effect='route-whisper-answered',screenFx=dict(type='sleep',intensity=.5,durationMs=2600),
    slides=[page('Колени подогнулись. Дерево перед глазами стало двумя. Не смотреть. Найти ногой тропу.',
                 'Коліна підігнулися. Дерево перед очима стало двома. Не дивитися. Знайти ногою стежку.','worried')])
link(n,'route-grove-escape','Выбраться к камышам','Вибратися до очерету')
n=node('grove-escape','Обратно к свету','Назад до світла',
    'Свет между стеблями. Туда.', 'Світло між стеблами. Туди.', 'whisper-wood','worried',
    effect='route-whisper-survived',musicEvent=dict(action='stop',fadeOutMs=1800))
link(n,'','Выйти из рощи','Вийти з гаю',sceneId=PREFIX+'reeds')
n=node('grove-leave','Не задерживаться','Не затримуватися',
    'Хватит. Я сюда не за этим пришёл.', 'Досить. Я сюди не по це прийшов.',
    'whisper-wood','weary',effect='route-grove-left',musicEvent=dict(action='stop',fadeOutMs=1800))
link(n,'','Назад к камышам','Назад до очерету',sceneId=PREFIX+'reeds')
scene('whisper-wood','Запретная роща','Заборонений гай',(50,90),[
    point('cloth','Ткань на ветке','Тканина на гілці',16,36,'grove-cloth',2.5),
    point('board','Доска во мху','Дошка в моху',56,31,'grove-board'),
    point('trap','Старая верша','Стара верша',76,54,'grove-trap',1.8),
    point('trunk','Сошедшиеся корни','Зімкнуте коріння',49,24,'grove-trunk'),
    dict(id='route-whisper-token',name='Шёпотник',nameUk='Шепотун',x=49,y=24,size=100,
         image='images/beasts/beast_1775681828148.png',visible=False,opacity=1)
 ],[
    blocked('grove-left',[[0,0],[34,0],[32,24],[24,39],[24,57],[34,71],[38,100],[0,100]]),
    blocked('grove-right',[[65,0],[100,0],[100,100],[63,100],[64,71],[73,58],[72,45],[64,29]]),
    zone('grove-sound','Шёпот в роще','Шепіт у гаю',[[0,0],[100,0],[100,100],[0,100]],
         once=True,musicEvent=dict(action='play',sound=AUDIO+'whispers.wav',loop=True,
         volume=.24,fadeInMs=30000,duck=True,duckVolume=0,duckFadeMs=1400,
         fadeOutMs=1800,keep=[],scope='scene')),
    zone('grove-warning','Дальний голос','Далекий голос',[[0,0],[100,0],[100,100],[0,100]],
         delaySeconds=18,entryId='route-whisper-distant',unless='route-whisper-heard',once=True),
    zone('grove-approach','Приближение Шёпотника','Наближення Шепотуна',[[0,0],[100,0],[100,100],[0,100]],
         delaySeconds=25,entryId='route-whisper-near',requires='route-whisper-stayed',
         unless='route-whisper-close',once=True)
 ])

# Village approach: preserve the friend from the childhood source; visual is a draft.
e['speakers']['martyuk-child']=dict(name='Мартюк',nameUk='Мартюк',portrait=ART+'martyuk-portrait.png',
                                  position='50% 50%',zoom=1,emotions={})
e['speakers']['esteros-child-speaking']=copy.deepcopy(e['speakers'][THOUGHT])
e['speakers']['esteros-child-speaking'].update(name='Эстерос',nameUk='Естерос')
n=node('martyuk','У деревни','Біля села',
    'Ну наконец-то. Я тебя у моста искал.', 'Ну нарешті. Я тебе біля мосту шукав.',
    'village-path','',speaker='martyuk-child',effect='route-martyuk-met',
    slides=[page('У того, которого нет?', 'Біля того, якого немає?','speaking-calm','esteros-child-speaking'),
            page('Другого ты себе пока не нашёл.', 'Іншого ти собі поки не знайшов.','','martyuk-child')])
link(n,'route-martyuk-food','«Сегодня кое-что добыл».','«Сьогодні дещо добув».')
link(n,'route-martyuk-tired','«Посиди со мной немного».','«Посидь зі мною трохи».')
n=node('martyuk-food','Непустые руки','Непорожні руки',
    'Покажешь? Я только посмотрю. Честно.', 'Покажеш? Я тільки подивлюся. Чесно.',
    'village-path','',speaker='martyuk-child',
    slides=[page('Тебе показывать — всё равно что сразу поделиться.',
                 'Тобі показувати — однаково що відразу поділитися.','speaking-calm','esteros-child-speaking'),
            page('Тогда не показывай. Садись лучше. Ты опять весь день на ногах.',
                 'Тоді не показуй. Сідай краще. Ти знову весь день на ногах.','','martyuk-child')])
link(n,'route-martyuk-rest')
n=node('martyuk-tired','Рядом','Поруч',
    'Сядем. Только на сухое. Я сегодня уже один раз провалился.',
    'Сядемо. Тільки на сухе. Я сьогодні вже один раз провалився.',
    'village-path','',speaker='martyuk-child',
    slides=[page('Мартюк подвинулся, ещё прежде чем я выбрал место. Ничего не спрашивает. Хорошо.',
                 'Мартюк посунувся, ще перш ніж я вибрав місце. Нічого не питає. Добре.','weary')])
link(n,'route-martyuk-rest')
node('martyuk-rest','Перед домом','Перед домом',
    'До дома рукой подать. Посижу ещё чуть-чуть.',
    'До дому рукою подати. Посиджу ще трішки.', 'village-path','weary',
    effect='route-martyuk-rested')
node('village-bucket','Ведро у мостков','Відро біля містка',
    'Ведро оставили под дождь. На дне плавает один лист.',
    'Відро лишили під дощем. На дні плаває один лист.', 'village-path',
    slides=[page('Надо не забыть свой кувшин у порога. Мама сама за ним не встанет.',
                 'Треба не забути свій глечик біля порога. Мама сама по нього не встане.','sad')])
scene('village-path','Подступы к Гнилушино','Підступи до Гнилушина',(58,88),[
    dict(id='route-martyuk-token',name='Мартюк',nameUk='Мартюк',x=54,y=51,size=128,
         image=ART+'martyuk-portrait.png',visible=True,opacity=1,entryId='route-martyuk',
         hideAfterInteraction=False),
    point('bucket','Ведро у мостков','Відро біля містка',60,40,'village-bucket')],[
    blocked('village-left',[[0,0],[39,0],[39,31],[33,48],[37,68],[44,100],[0,100]]),
    blocked('village-right',[[64,0],[100,0],[100,100],[72,100],[68,70],[67,52],[64,32]]),
    blocked('village-houses',[[38,0],[64,0],[64,23],[38,23]])])
next(n for n in new_nodes if n['id']=='route-martyuk')['repeatRoutes']=[dict(requires='route-martyuk-rested',to='route-martyuk-rest')]

# Map entries are added to both item definitions and the starting inventory copy.
destinations=[]
for key,ru,uk,xy,xyuk,description,description_uk,requires in [
 ('quarantine','Перекрытая дорога','Перекрита дорога',(13,39),(13,43),
  'Тропа к соседней деревне. Здесь ещё недавно ходили с корзинами.',
  'Стежка до сусіднього села. Тут ще недавно ходили з кошиками.','food-planned'),
 ('reeds','Высокий камыш','Високий очерет',(29,21),(29,24),
  'За протокой — высокий камыш. У самой воды иногда оставляют верши.',
  'За протокою — високий очерет. Біля самої води іноді лишають верші.','food-planned'),
 ('village-path','Подступы к Гнилушино','Підступи до Гнилушина',(34,44),(34,49),
  'Можно идти к деревне. Сегодня я возвращаюсь не с пустыми руками.',
  'Можна йти до села. Сьогодні я повертаюся не з порожніми руками.','food-draft-finished')]:
    n=node('map-'+key,ru,uk,description,description_uk,key,'thinking')
    link(n,'','Пойти туда','Піти туди',sceneId=PREFIX+key)
    link(n,'food-map-stay','Остаться у карты','Залишитися біля мапи')
    visited=copy.deepcopy(n);visited.update(id=n['id']+'-visited',text='Я здесь уже был.',textUk='Я тут уже був.',slides=[])
    visited['links']=[dict(a,id=visited['id']+'-'+str(i)) for i,a in enumerate(n['links'])]
    new_nodes.append(visited)
    destinations.append(dict(id='route-'+key,name=ru,nameUk=uk,nodeId=n['id'],
        visitedNodeId=visited['id'],sceneId=PREFIX+key,marker='search',requires=requires,
        x=xy[0],y=xy[1],width=5,height=5,
        geometryUk=dict(x=xyuk[0],y=xyuk[1],width=5,height=5.5)))

danger=next(n for n in e['nodes'] if n['id']=='esteros-map-danger-1')
danger['links']=[dict(id='route-danger-enter',to='route-map-grove',requires='route-grove-known',
                     label='Посмотреть проход за камышами',labelUk='Подивитися прохід за очеретом'),
                 dict(id='route-danger-stay',to='food-map-stay',label='Закрыть отметку',labelUk='Закрити позначку')]
n=node('map-grove','Запретная роща','Заборонений гай',
    'Вот куда ведёт та тропа. Мама не зря поставила здесь череп.',
    'Ось куди веде та стежка. Мама недарма поставила тут череп.', 'whisper-wood','worried')
link(n,'','Всё-таки заглянуть','Усе-таки зазирнути',sceneId=PREFIX+'whisper-wood')
link(n,'food-map-stay','Не идти','Не йти')
v=copy.deepcopy(n);v.update(id='route-map-grove-visited',text='Я здесь уже был.',textUk='Я тут уже був.')
v['links']=[dict(a,id=v['id']+'-'+str(i)) for i,a in enumerate(n['links'])];new_nodes.append(v)

def patch_maps(items):
    for item in items:
        if item.get('itemId')!=MAP:continue
        dest=item['travelMap']['destinations']
        dest[:]=[d for d in dest if d['id'] not in {d['id'] for d in destinations}]+copy.deepcopy(destinations)
        skull=next(d for d in dest if d['id']=='danger-1')
        skull.update(sceneId=PREFIX+'whisper-wood',visitedNodeId='route-map-grove-visited')
        item['travelMap']['refreshOnFlags']=True
patch_maps(e['storyItems']);patch_maps(e['player']['inventoryItems'])

home=next(n for n in e['nodes'] if n['id']=='food-home')
home.pop('complete',None);home['openTravelMap']=MAP
q=next(q for q in e['quests'] if q['id']=='food-return');q['nextId']='route-meet-friend'
e['quests']=[q for q in e['quests'] if q['id']!='route-meet-friend']+[
    dict(id='route-meet-friend',title='Домой',titleUk='Додому',
         objective='Дойти до Гнилушино.',objectiveUk='Дійти до Гнилушина.',
         dialogueId='route-martyuk-rest',flag='route-martyuk-rested')]

ids={n['id'] for n in new_nodes};e['nodes']=[n for n in e['nodes'] if n['id'] not in ids]+new_nodes
ids={s['id'] for s in new_scenes};e['scenes']=[s for s in e['scenes'] if s['id'] not in ids]+new_scenes
active=next((s for s in e['scenes'] if s['id']==e['activeSceneId']),None)
if active:e['scene']=copy.deepcopy(active['scene'])
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text(json.dumps(wrapper,ensure_ascii=False,indent=2)+'\n')
print(f'{len(new_scenes)} scenes, {len(new_nodes)} nodes → {target}')

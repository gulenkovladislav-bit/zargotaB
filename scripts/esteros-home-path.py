"""Dress the existing home route; keep authored positions of collision polygons."""
import copy
import json
import sys
from pathlib import Path

def patch(ep):
    scenes = {r['id']:r['scene'] for r in ep['scenes']}
    def room(suffix): return scenes['scene-esteros-'+suffix]
    day, evening, rear, hut = map(room, ['home-yard-day','home-yard-evening','home-rear','family-hut'])
    nodes = {n['id']:n for n in ep['nodes']}
    def mark(room, key, glyph):
        z=next(z for z in room['story']['zones'] if z['id']==key)
        z.update(mode='click', marker=glyph, markerVisible=True)
    for sc,key,glyph in [(day,'home-day-door-first','?'),(day,'home-day-door-repeat','↗'),
                         (hut,'home-hut-exit-day','↗'),(hut,'home-hut-exit-evening','↗'),
                         (hut,'home-deliver-wood','?')]:
        mark(sc,key,glyph)
    for courtyard in (day,evening):
        courtyard['story'].setdefault('arrivals',{})['scene-esteros-family-hut']=dict(x=53,y=54)
    room('village-outskirts')['story']['arrivals']['scene-esteros-home-yard-day']=dict(x=74,y=42)
    first=nodes['home-door-rag']['links'][0]
    first.update(label='Открыть дверь',labelUk='Відчинити двері')
    def observe(sc,slug,title,uk,x,y,lines):
        assert slug not in nodes
        t=copy.deepcopy(next(t for t in rear['tokens'] if t['id']=='home-wood'))
        t.update(id=slug,entryId=slug,x=x,y=y,name=title,nameUk=uk)
        sc['tokens'].append(t)
        first,*rest=[dict(text=r,textUk=u,emotion=m) for r,u,m in lines]
        template=nodes['home-mother']
        node=dict(id=slug,kind='dialogue',editorSceneId=next(k for k,v in scenes.items() if v is sc),
                  title=title,titleUk=uk,x=template['x']+2100,y=template['y']+sum(n['id'].startswith('yard-look-') for n in ep['nodes'])*240,
                  speaker=template['speaker'],showPortrait=True,textAnimation='typewriter',textSpeed=43,
                  links=[],slides=rest,**first)
        ep['nodes'].append(node)
    observe(day,'yard-look-trough','Старые кормушки','Старі годівниці',35,61,[
       ('Раньше стоило звякнуть ведром — коза уже тянула морду через забор. Один раз съела у меня завязку с рукава.',
        'Колись варто було брязнути відром — коза вже тягнула морду через паркан. Якось зжувала мені зав’язку на рукаві.','thinking'),
       ('В кормушке теперь одна дождевая вода.','У годівниці тепер сама дощова вода.','sad')])
    observe(evening,'yard-look-stump','Под пустым навесом','Під порожнім навісом',72,39,[
       ('Топор весь в рыжих точках. Я ведь просил всего два полена. Два.',
        'Сокира вся в рудих цятках. Я ж просив усього два поліна. Два.','weary'),
       ('Убираю руку. За домом ещё есть колотые. Лишь бы не промокли насквозь.',
        'Забираю руку. За хатою ще є колоті. Аби тільки не промокли наскрізь.','thinking')])
    observe(hut,'yard-look-straw','Лошадка на столике','Коник на столику',63,26,[
       ('У лошадки на боку торчит соломинка. Я бы её обломил. Мама бы смочила пальцы и подоткнула внутрь. У неё хватает терпения.',
        'У коника збоку стирчить соломинка. Я б її відламав. Мама змочила б пальці й заправила всередину. Їй вистачає терпіння.','thinking')])
    evening['story']['firstVisitDialogueId']='home-evening'
    mother=nodes['home-mother']
    mother['slides'].extend([
        dict(text='«Сядь хоть на минутку». Она кивает на табурет, а руку мою так и держит.',
             textUk='«Сядь хоч на хвильку». Вона киває на ослінчик, а мою руку так і тримає.',
             speaker='esteros-child-thoughts',emotion='sad'),
        dict(text='Я тут, мам. Давай подушку повыше подложу.',
             textUk='Я тут, мамо. Давай підкладу подушку трохи вище.',
             speaker='esteros-child-speaking',emotion='speaking-calm')])
    eve=nodes['home-evening']
    eve.update(text='На пороге ещё тянет воском от свечи. Шаг во двор — и уже пахнет мокрым камышом.',
               textUk='На порозі ще пахне воском від свічки. Ступаю надвір — і вже чути мокрий очерет.')
    # The familiar route is known; the axe is only seen when examining the shelter.
    def fx(sc,id,kind,ru,uk,x,y,**settings):
        effects=sc['story'].setdefault('decorations',[])
        assert not any(d['id']==id for d in effects)
        effects.append(dict(id=id,kind=kind,name=ru,nameUk=uk,x=x,y=y,enabled=True,**settings))
    for sc,tag in [(day,'day'),(evening,'eve')]:
        fx(sc,tag+'-rut-leaves','groundLeaves','Листья у калитки','Листя біля хвіртки',62,74,size=220,height=75,count=3,particleSize=5,speed=.68,opacity=.52)
        fx(sc,tag+'-pool','ripples','Вода у камыша','Вода біля очерету',15,61,size=74,height=28,count=1,rippleSize=36,flatness=.38,duration=17,opacity=.32)
    fx(evening,'eve-bank-mist','swampMist','Дымка у воды','Серпанок над водою',8,16,size=155,height=52,count=2,particleSize=63,speed=.55,opacity=.13)
    fx(rear,'rear-fence-leaves','fallingLeaves','Листья за оградой','Листя за огорожею',83,20,size=190,height=98,count=3,particleSize=5,speed=.65,opacity=.48)
    fx(rear,'rear-puddle','ripples','Лужица у тропы','Калюжка біля стежки',43,88,size=62,height=22,count=1,rippleSize=30,flatness=.34,duration=19,opacity=.25)
    for id,x,y in [('table',29,44),('bedside',62,22)]:
        fx(hut,'home-candle-'+id,'lamp','Свет свечи','Світло свічки',x,y,size=35,lightOpacity=.33,
           lightEnabled=True,showTexture=False,duration=2.4 if id=='table' else 3.1)
    if ep['activeSceneId'] in scenes:
        ep['scene']=copy.deepcopy(scenes[ep['activeSceneId']])

if __name__=='__main__':
    src,dst=map(Path,sys.argv[1:])
    data=json.loads(src.read_text());patch(data['episode'])
    dst.write_text(json.dumps(data,ensure_ascii=False,indent=2))

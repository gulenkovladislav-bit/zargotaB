"""Add the home arrival to a fresh exchange envelope without changing existing scenes."""
import copy, json, sys
from pathlib import Path
D='scene-esteros-home-yard-day'; E='scene-esteros-home-yard-evening'; R='scene-esteros-home-rear'; H='scene-esteros-family-hut'; O='scene-esteros-village-outskirts'
BASE='assets/stories/backgrounds/esteros-home-v1/'

def page(ru,uk,emotion='weary',speaker='esteros-child-thoughts'):
    return dict(text=ru,textUk=uk,speaker=speaker,emotion=emotion,showPortrait=True,portraitOverride=False)
def zone(id,ru,uk,x,y,**kw):
    return dict(id=id,name=ru,nameUk=uk,x=x,y=y,enabled=True,markerVisible=True,boardWidth=24,boardHeight=16,points=[[x-3,y-3],[x+3,y-3],[x+3,y+3],[x-3,y+3]],mode='click',once=False,**kw)
def note(id,ru,uk,x,y):
    return dict(id=id,name=ru,nameUk=uk,x=x,y=y,size=32,markerSize=23,entryId=id,type='note',visible=True,opacity=1,hideAfterInteraction=True,interactionRadiusScale=2)
def patch(source):
    out=copy.deepcopy(source); ep=out['episode']; records={s['id']:s for s in ep['scenes']}
    assert D not in records, 'Home already installed; merge manually.'
    assert not records[H]['scene'].get('layers'), 'Hut is no longer empty; preserve author changes.'
    hero=copy.deepcopy(next(t for t in records[O]['scene']['tokens'] if t['id']==ep['heroTokenId']))
    music={k:v for k,v in records[O]['scene']['story'].items() if k.startswith('ambience') or k=='volume'}
    def scene(id,ru,uk,file,x,y,indoors=False):
        tok=copy.deepcopy(hero);tok.update(x=x,y=y)
        s=dict(name=ru,nameUk=uk,boardWidth=24,boardHeight=16,gridSize=64,layers=[dict(id=id+'-background',image=BASE+file,visible=True,opacity=1,fit='cover')],tokens=[tok],story=dict(spawnX=x,spawnY=y,cameraZoom=1,cameraFit='cover',movementSpeed=.5,zones=[],arrivals={},**music))
        if not indoors:
            s['story']['zones'].append(dict(id=id+'-mud',name='Сырая земля',nameUk='Волога земля',x=50,y=50,enabled=True,markerVisible=False,boardWidth=24,boardHeight=16,points=[[0,0],[100,0],[100,100],[0,100]],surface='mud',surfaceSoundEnabled=True,surfaceEffects=False,surfaceVolume=.11))
        rec=dict(id=id,name=ru,nameUk=uk,scene=s)
        if id==H: records[id].update(rec)
        else: ep['scenes'].append(rec);records[id]=rec
        return s
    day=scene(D,'Дом · двор днём','Дім · подвір’я вдень','yard-day.png',65,85)
    eve=scene(E,'Дом · вечерний двор','Дім · вечірнє подвір’я','yard-evening.png',50,48)
    rear=scene(R,'За домом','За хатою','rear-evening.png',74,85)
    hut=scene(H,'Семейная изба','Родинна хата','hut-family-evening.png',50,79,True)
    def block(s,id,points):
        s['story']['zones'].append(dict(id=id,name='Стены и предметы',nameUk='Стіни та предмети',x=50,y=50,enabled=True,markerVisible=False,boardWidth=24,boardHeight=16,points=points,blocked=True))
    for s,p in ((day,D),(eve,E)):
        block(s,p+'-house',[[25,0],[83,0],[83,37],[62,42],[52,40],[44,40],[25,33]])
        block(s,p+'-left-water',[[0,0],[23,0],[24,43],[37,54],[38,100],[0,100]])
        block(s,p+'-right-water',[[100,0],[100,100],[76,100],[74,60],[88,42],[88,0]])
    # Furniture footprints use the existing native polygon editor.
    for i,pts in enumerate(([[2,2],[22,2],[22,32],[2,32]],[[3,40],[18,40],[18,70],[3,70]],[[73,15],[96,15],[96,47],[73,47]],[[78,55],[96,55],[96,83],[78,83]],[[23,40],[40,40],[40,59],[23,59]],[[49,15],[69,15],[69,29],[49,29]])):
        block(hut,H+'-furniture-'+str(i),pts)
    block(rear,R+'-house',[[0,0],[20,0],[20,62],[0,80]])
    block(rear,R+'-reeds',[[40,0],[100,0],[100,100],[90,100],[85,61],[70,43],[40,36]])
    def addnode(id,ru,uk,sc,pages,flag=None,links=None):
        n=dict(id=id,kind='dialogue',title=ru,titleUk=uk,editorSceneId=sc,x=180+(len(ep['nodes'])%3)*430,y=10000+(len(ep['nodes'])//3)*230,textSpeed=43,textAnimation='typewriter',imageMotion='none',branchOverride=True,links=links or [],slides=pages[1:],**pages[0])
        if flag:n['afterEffect']=flag
        ep['nodes'].append(n);return n
    link=lambda id,ru,uk,to='',**kw:dict(id=id,text=ru,textUk=uk,to=to,**kw)
    addnode('home-door-rag','Тряпка на двери','Ганчірка на дверях',D,[
        page('На нашей двери тоже тряпка. Я останавливаюсь раньше, чем успеваю подумать. Сегодня я слишком много видел таких дверей.','На наших дверях теж ганчірка. Я зупиняюся раніше, ніж встигаю подумати. Сьогодні я бачив надто багато таких дверей.','worried'),
        page('Мама давно болеет. Я знаю. Но всё равно смотрю на этот обрывок и не сразу решаюсь взяться за дверь.','Мама давно хворіє. Я знаю. Та все одно дивлюся на цей клапоть і не одразу наважуюся взятися за двері.','sad'),
        page('Надо войти. Поставить воду. Я так устал, что даже испугаться как следует не получается.','Треба зайти. Поставити воду. Я так утомився, що навіть злякатися як слід не виходить.')], 'home-rag-read',[
        link('home-door-enter','Войти','Увійти','home-arrival',sceneId=H)])
    addnode('home-arrival','Дома','Удома',H,[
        page('Мама лежит в своём углу. Я смотрю на одеяло. Оно поднимается. Только теперь замечаю, что сам задержал дыхание.','Мама лежить у своєму кутку. Я дивлюся на ковдру. Вона підіймається. Лише тепер помічаю, що сам затримав подих.','worried'),
        page('Отец за столом. Кружка у самого лица. Он смотрит поверх неё, но не сразу замечает меня.','Батько за столом. Кухоль біля самого обличчя. Він дивиться поверх нього, та не одразу помічає мене.'),
        page('Я дома, мам.','Я вдома, мам.','speaking-calm','esteros-child-speaking')], 'home-entered')
    addnode('home-mother','Мамин уголок','Мамин куточок',H,[
        page('Она поворачивает голову и улыбается. Рядом на столике — недоплетённая лошадка. Одну заднюю ногу мама ещё не успела сделать.','Вона повертає голову й усміхається. Поруч на столику — недоплетений коник. Одну задню ногу мама ще не встигла зробити.','sad'),
        page('Солома цепляется за её рукав. Я снимаю её. Мама накрывает мои пальцы ладонью и немного держит.','Солома чіпляється за її рукав. Я знімаю її. Мама накриває мої пальці долонею й трохи тримає.','sad')], 'home-mother-read')
    addnode('home-father','У стола','Біля столу',H,[
        page('От кружки пахнет кислым. Отец замечает, куда я смотрю, и ставит её подальше от края.','Від кухля пахне кислим. Батько помічає, куди я дивлюся, і ставить його далі від краю.','thinking'),
        page('Поднимает свободную руку: «Пришёл?» Я киваю. Хотел спросить, как мама. Он снова берётся за кружку, и я пока молчу.','Підіймає вільну руку: «Прийшов?» Я киваю. Хотів спитати, як мама. Він знову береться за кухоль, і я поки мовчу.')], 'home-father-read')
    addnode('home-stove','Холодная печь','Холодна піч',H,[
        page('В печи серый пепел. Прикладываю ладонь к глине — холодная. Рядом ни полена.','У печі сірий попіл. Прикладаю долоню до глини — холодна. Поруч ані поліна.','thinking'),
        page('Дрова так и остались за домом. Я смотрю на отца. Он сидит. Мама лежит. Значит, опять идти мне.','Дрова так і лишилися за хатою. Я дивлюся на батька. Він сидить. Мама лежить. Отже, знову йти мені.'),
        page('Я сейчас. Принесу дров.','Я зараз. Принесу дров.','speaking-calm','esteros-child-speaking')], 'home-needs-wood')
    addnode('home-evening','Вечереет','Вечоріє',E,[
        page('Пока я был внутри, во дворе потемнело. Под навесом пусто. Только топор лежит там, где его оставили.','Поки я був усередині, надворі стемніло. Під навісом порожньо. Тільки сокира лежить там, де її залишили.'),
        page('Обойду справа. Там ещё были сухие поленья.','Обійду праворуч. Там ще були сухі поліна.','thinking')], 'home-evening-seen')
    addnode('home-wood','Дрова в дальнем углу','Дрова в дальньому кутку',R,[
        page('Вот они. Верхние сырые. Под ними ещё сухо — щепа цепляется за пальцы.','Ось вони. Верхні вологі. Під ними ще сухо — тріски чіпляються за пальці.','thinking'),
        page('Беру несколько поленьев, прижимаю к себе. Больше сейчас не унесу. Этого хватит, чтобы печь хотя бы начала греться.','Беру кілька полін, притискаю до себе. Більше зараз не донесу. Цього вистачить, щоб піч хоча б почала грітися.')], 'home-wood-collected')
    addnode('home-wood-return','Дрова у печи','Дрова біля печі',H,[
        page('Кладу дрова у печи. С рукава сыплется труха. Теперь нужно растопить.','Кладу дрова біля печі. З рукава сиплеться потерть. Тепер треба розпалити.')], 'home-wood-delivered')
    # Entry, observation and repeat visits remain separate native editor interactions.
    outskirts=records[O]['scene']
    outskirts['story']['zones'].append(zone('outskirts-home','К нашему дому','До нашої хати',80,36,sceneId=D))
    day['story']['zones'] += [zone('home-day-back','К деревне','До села',65,94,sceneId=O),zone('home-day-door-first','Дверь дома','Двері хати',49,44,entryId='home-door-rag',unless='home-rag-read'),zone('home-day-door-repeat','Войти домой','Зайти додому',49,44,sceneId=H,requires='home-rag-read')]
    hut['tokens'] += [note('home-mother','Мама','Мама',70,36),note('home-father','Отец','Батько',43,51),note('home-stove','Печь','Піч',23,34)]
    hut['story']['zones'] += [zone('home-hut-exit-day','Выйти во двор','Вийти надвір',50,89,sceneId=D,unless='home-needs-wood'),zone('home-hut-exit-evening','Выйти за дровами','Вийти по дрова',50,89,sceneId=E,requires='home-needs-wood')]
    eve['story']['zones'] += [zone('home-evening-first','Вечерний двор','Вечірнє подвір’я',50,48,entryId='home-evening',unless='home-evening-seen'),zone('home-evening-door','Войти домой','Зайти додому',49,44,sceneId=H),zone('home-evening-rear','За дом','За хату',85,40,sceneId=R)]
    # Conditional doorway triggers are invisible and fire on approach, avoiding overlapping click markers.
    for sc, ids in ((day, {'home-day-door-first','home-day-door-repeat'}),(hut, {'home-hut-exit-day','home-hut-exit-evening'})):
        for z in sc['story']['zones']:
            if z['id'] in ids:z.update(mode='enter',markerVisible=False)
    eve['story']['zones'][-3].update(mode='enter',once=True,markerVisible=False)
    rear['tokens'].append(note('home-wood','Поленья','Поліна',30,38))
    rear['story']['zones'].append(zone('home-rear-back','К двери дома','До дверей хати',76,90,sceneId=E))
    hut['story']['zones'].append(zone('home-deliver-wood','Положить дрова у печи','Покласти дрова біля печі',23,34,entryId='home-wood-return',requires='home-wood-collected',unless='home-wood-delivered'))
    hut['story']['zones'][-1].update(mode='enter',markerVisible=False,once=True)
    eve['story']['arrivals'][R]=dict(x=81,y=46)
    day['story']['arrivals'][H]=dict(x=50,y=48)
    outskirts['story'].setdefault('arrivals',{})[D]=dict(x=78,y=38)
    # Surface audio continues the existing village music group.
    q=next(q for q in ep['quests'] if q['id']=='route-meet-friend')
    assert not q.get('nextId');q['nextId']='home-arrive'
    ep['quests'] += [dict(id='home-arrive',startSceneId=D,title='Домой',titleUk='Додому',objective='Добраться до своего дома.',objectiveUk='Дістатися своєї хати.',dialogueId='home-arrival',nextId='home-warm'),dict(id='home-warm',title='Холодный дом',titleUk='Холодна хата',objective='Осмотреть печь и принести дрова из-за дома.',objectiveUk='Оглянути піч і принести дрова з-за хати.',dialogueId='home-wood-return')]
    if ep['activeSceneId'] in (O,H):ep['scene']=copy.deepcopy(records[ep['activeSceneId']]['scene'])
    return out
if __name__=='__main__':
    src,dst=sys.argv[1:];result=patch(json.loads(Path(src).read_text()));Path(dst).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

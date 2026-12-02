#!/usr/bin/env python3
"""Guarded first-meadow dialogue patch; never imports or overwrites a snapshot."""
import copy
import json
import sys
from pathlib import Path

PROJECT = 'episode-mvcthpuv-iwom'
HUT = 'scene-esteros-family-hut'
ART = 'assets/stories/esteros/toy-stage-v2/'
THINK = 'esteros-child-thoughts'
MOTHER = 'esteros-mother'
KNIGHT = 'esteros-toy-knight'
WIZARD = 'esteros-toy-wizard'

def page(ru, uk, speaker=THINK, emotion='weary', image=ART+'meadow.png'):
    return dict(text=ru, textUk=uk, speaker=speaker, emotion=emotion,
                showPortrait=True, portraitOverride=False, image=image)

def link(id, to, ru='Продолжить', uk='Продовжити'):
    return dict(id=id, to=to, label=ru, labelUk=uk)

def node(id, title, title_uk, pages, links=None):
    return dict(id=id, kind='dialogue', editorSceneId=HUT, title=title,
                titleUk=title_uk, x=5460, y=45200, textSpeed=36,
                textAnimation='typewriter', imageMotion='none', imageFit='cover',
                branchOverride=True, toyDialogue=True, toyMeadowVersion=1,
                slides=pages[1:], links=links or [], **pages[0])

def introduction(role):
    first = page('Беру рыцаря за плечи. Мама выбирает фигурку с чёрной короной.',
                 'Беру лицаря за плечі. Мама обирає фігурку з чорною короною.') if role=='knight' else page(
                 'Беру фигурку с чёрной короной. Мама придвигает к себе рыцаря.',
                 'Беру фігурку з чорною короною. Мама підсуває до себе лицаря.')
    return [first,
        page('Расправляю складку на мешковине. Между нами ложится тропа; у её края — маленькие фигурки жителей.',
             'Розправляю складку на мішковині. Між нами лягає стежка; біля її краю — маленькі фігурки мешканців.'),
        page('Начнём здесь. Они ещё не дошли до деревни.',
             'Почнемо тут. Вони ще не дісталися села.', MOTHER, 'speaking')]

def install(episode):
    e=copy.deepcopy(episode)
    nodes={n['id']:n for n in e['nodes']}
    if len(nodes)!=len(e['nodes']): raise ValueError('Duplicate node IDs')
    cfg=e.get('minigames',{}).get('strawStory')
    if not cfg or not cfg.get('enabled') or cfg.get('choiceNodeId')!='home-toy-role-choice':
        raise ValueError('Install and inspect the actual mother entrance first')
    if cfg.get('firstStage','meadow')!='meadow' or cfg.get('rulesVersion',1)!=1:
        raise ValueError('Existing stage or rules must be reviewed')
    if not any(s['id']==HUT for s in e['scenes']): raise ValueError('Missing hut')
    for speaker,emotion in [(THINK,'weary'),(MOTHER,'speaking')]:
        if emotion not in e.get('speakers',{}).get(speaker,{}).get('emotions',{}):
            raise ValueError('Missing existing portrait: '+speaker+'/'+emotion)
    for speaker,name,uk,art in [(KNIGHT,'Рыцарь','Лицар','knight'),(WIZARD,'Волшебник','Чарівник','wizard')]:
        value=dict(name=name,nameUk=uk,portrait=ART+art+'.png',position='50% 50%',zoom=1,
                   emotions={'neutral':dict(name='Фигурка',nameUk='Фігурка',portrait=ART+art+'.png',position='50% 50%',zoom=1)})
        if speaker in e['speakers'] and e['speakers'][speaker]!=value: raise ValueError('Authored speaker conflict: '+speaker)
        e['speakers'][speaker]=value
    for role in ['knight','wizard']:
        entry=cfg[role+'NodeId']
        old=nodes.get(entry)
        if not old: raise ValueError('Missing role entry')
        if any(old.get(key) for key in ['beforeWorldActions','afterWorldActions','afterPageActions','beforeActions','afterActions','effect','afterEffect','resolveEvent','damage','complete','musicEvent']):
            raise ValueError('Authored actions on role entry: '+entry)
        new=node(entry,'На поляне','На галявині',introduction(role),
                 [link('toy-meadow-begin-'+role,'home-toy-meadow-'+role,'Начать','Почати')])
        new=dict(old,**new)
        new['x']=old.get('x',new['x']);new['y']=old.get('y',new['y'])
        if old.get('toyMeadowVersion'):
            if old!=new: raise ValueError('Authored introduction conflict: '+entry)
        elif old.get('text') or old.get('textUk') or old.get('slides') or old.get('links'):
            raise ValueError('Role entry no longer empty: '+entry)
        old.clear();old.update(new)
        key=role+'BoardNodeId';dest='home-toy-meadow-'+role
        if key in cfg and cfg[key]!=dest: raise ValueError('Board configuration conflict')
        cfg[key]=dest
        new=node(dest,'Поляна · игра','Галявина · гра',[page('','')])
        if dest in nodes and nodes[dest]!=new: raise ValueError('Authored board conflict')
        if dest not in nodes: e['nodes'].append(new);nodes[dest]=new
    speech=page('Надо перекрыть им пути отхода. Поставлю мертвецов между ними и деревней.',
                'Треба перекрити їм шляхи відступу. Поставлю мерців між ними й селом.', WIZARD, 'neutral')
    speech.pop('image')
    inplay=node('home-toy-meadow-inplay-wizard','Волшебник · перекрыть отход',
                'Чарівник · перекрити відступ',[speech])
    if inplay['id'] not in nodes:
        e['nodes'].append(inplay);nodes[inplay['id']]=inplay
    else:
        actual=nodes[inplay['id']]
        for key in ['kind','text','textUk','speaker','emotion','slides','links']:
            if actual.get(key)!=inplay.get(key): raise ValueError('Authored in-play dialogue conflict: '+key)
    outcomes={
      'all':[
        page('Ты даже не подошёл ко мне.', 'Ти навіть не підійшов до мене.',WIZARD,'neutral'),
        page('Ты смотрел на меня. Им хватило этого.', 'Ти дивився на мене. Їм цього вистачило.',KNIGHT,'neutral'),
        page('Три фигурки стоят за краем тропы. Я всё ещё держу свою.',
             'Три фігурки стоять за краєм стежки. Я досі тримаю свою.')],
      'some':[
        page('Не всех уберёг.', 'Не всіх уберіг.',WIZARD,'neutral'),
        page('Знаю.', 'Знаю.',KNIGHT,'neutral'),
        page('Солома цепляется за нитку. Поправляю упавшую фигурку, но оставляю её лежать.',
             'Солома чіпляється за нитку. Поправляю впалу фігурку, але лишаю її лежати.'),
        page('Остальным ещё идти.', 'Решті ще йти.',KNIGHT,'neutral')],
      'none':[
        page('Теперь некому уходить.', 'Тепер нікому йти.',WIZARD,'neutral'),
        page('Слышно, как потрескивает огонь. Не сразу решаюсь двинуть свою фигурку.',
             'Чутно, як потріскує вогонь. Не відразу наважуюся посунути свою фігурку.'),
        page('Я ещё здесь.', 'Я ще тут.',KNIGHT,'neutral')],
      'unfinished':[
        page('Тропа ещё не пуста. Между фигурками остаётся слишком мало места.',
             'Стежка ще не порожня. Між фігурками лишається надто мало місця.'),
        page('Не торопись. Посмотри, кто ещё может пройти.',
             'Не квапся. Подивись, хто ще може пройти.',MOTHER,'speaking')],
      'overrun':[
        page('Рыцарь лежит на боку. Маленький щит зацепился за шов.',
             'Лицар лежить на боці. Маленький щит зачепився за шов.'),
        page('Хочешь попробовать ещё раз?', 'Хочеш спробувати ще раз?',MOTHER,'speaking')]
    }
    result_ids={}
    for key,pages in outcomes.items():
        id='home-toy-meadow-after-'+key;result_ids[key]=id
        new=node(id,'После поляны','Після галявини',pages)
        if id in nodes and nodes[id]!=new: raise ValueError('Authored result conflict: '+id)
        if id not in nodes: e['nodes'].append(new);nodes[id]=new
    if 'completionNodeIds' in cfg and cfg['completionNodeIds']!=result_ids: raise ValueError('Completion configuration conflict')
    cfg['completionNodeIds']=result_ids
    cfg['firstStage']='meadow';cfg['rulesVersion']=1
    return e

def patch_exchange(exchange):
    if exchange.get('projectId')!=PROJECT or not exchange.get('snapshotId') or not exchange.get('exchangeId'):
        raise ValueError('Expected fresh Esteros exchange')
    patched=copy.deepcopy(exchange);patched['episode']=install(exchange['episode']);return patched

if __name__=='__main__':
    if len(sys.argv)!=3: raise SystemExit('Usage: esteros-toy-meadow.py FRESH_EXCHANGE NEW_OUTPUT')
    src,out=map(Path,sys.argv[1:])
    if out.exists() or src.resolve()==out.resolve(): raise SystemExit('New output path required')
    out.write_text(json.dumps(patch_exchange(json.loads(src.read_text())),ensure_ascii=False,indent=2)+'\n')
    print(str(out))

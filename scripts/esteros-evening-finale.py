#!/usr/bin/env python3
"""Scoped, idempotent cooked-dinner continuation of a fresh exchange.

Dialogue is an episode draft. This script does not apply an editor exchange.
Existing author pages, scene geometry, camera and icon artwork are preserved.
"""
import copy
import json
import sys
from itertools import product
from pathlib import Path

HUT = 'scene-esteros-family-hut'
THINK = 'esteros-child-thoughts'
SAY = 'esteros-child-speaking'
MOTHER = 'esteros-mother'
FATHER = 'esteros-father'


def install(e):
    nodes = {n['id']: n for n in e['nodes']}
    quests = {q['id']: q for q in e['quests']}
    hut = next(s['scene'] for s in e['scenes'] if s['id'] == HUT)
    assert all(i in nodes for i in ['home-meal', 'home-mother', 'home-light-stove'])
    assert 'home-family-meal' in quests
    added = []

    def page(ru, uk, speaker=THINK, emotion='weary', **extra):
        return dict(text=ru, textUk=uk, speaker=speaker, emotion=emotion,
                    showPortrait=True, portraitOverride=False, **extra)

    def link(id, to, ru='Продолжить', uk='Продовжити'):
        return dict(id=id, to=to, label=ru, labelUk=uk)

    def node(id, ru, uk, pages, **extra):
        n = dict(id=id, kind='dialogue', editorSceneId=HUT,
                 x=3660 + (len(added) % 3) * 450, y=41050 + (len(added) // 3) * 280,
                 title=ru, titleUk=uk, textSpeed=43, textAnimation='typewriter',
                 imageMotion='none', branchOverride=True, links=[], slides=pages[1:])
        n.update(pages[0])
        n.update(extra)
        added.append(n)
        return n

    def prepend_routes(n, routes):
        destinations = {r['to'] for r in routes}
        n['repeatRoutes'] = routes + [r for r in n.get('repeatRoutes', []) if r.get('to') not in destinations]

    def move_token(id, points, duration=1500):
        return [dict(type='move', sceneId=HUT, kind='tokens', id=id,
                     points=points, durationMs=duration)]

    # The existing two author pages are deliberately untouched.
    nodes['home-meal']['links'] = [link('home-meal-begin', 'home-meal-cook',
        'Показать отцу припасы', 'Показати батькові припаси')]
    # Let runtime distinguish an unfinished receipt from a completed dinner.
    nodes['home-meal']['repeatRoutes'] = [
        dict(requires='home-meal-prepared', to='home-meal-cook'),
        dict(requires='home-meal-empty-finished', to='home-meal-cook')]
    meal_token = next(t for t in hut['tokens'] if t['id'] == 'home-meal')
    meal_token.update(hideAfterInteraction=False, keepInteractionMarker=True,
                      markerUntilFlag='home-meal-finished', interactionRadiusScale=1,
                      approachPath=[[44, 36], [46, 61], [36, 61]])

    node('home-meal-cook', 'У печи', 'Біля печі', [
        page('Отец смотрит на мою сумку. Я развязываю её и показываю, что осталось.',
             'Батько дивиться на мою сумку. Я розв’язую її й показую, що лишилося.')])
    for id, roots in [('home-meal-cook-ready', False), ('home-meal-cook-roots', True)]:
        boil_id = 'home-meal-boil-roots' if roots else 'home-meal-boil'
        node(id, 'Теперь отец', 'Тепер батько', [
            page('Отец отставляет кружку и протягивает ко мне обе руки.',
                 'Батько відсуває кухоль і простягає до мене обидві руки.'),
            page('Давай. Теперь я.', 'Давай. Тепер я.', FATHER, 'open-hands',
                 speakerName='Отец · жестами', speakerNameUk='Батько · жестами'),
            page('Отдаю ему припасы. Он придвигает к себе котелок.',
                 'Віддаю йому припаси. Він підсуває до себе казанок.')],
            afterWorldActions=move_token('home-father', [[44, 36], [23, 34]]),
            repeatRoutes=[dict(requires='home-meal-cooking-seen', to='home-meal-cook-waiting')],
            links=[link(id + '-boil', boil_id)])
        pages = [page('Он моет добытое и ставит котелок с водой на огонь. Я смотрю, как над краем начинает подниматься пар.',
                      'Він миє здобуте й ставить казанок з водою на вогонь. Я дивлюся, як над краєм починає підійматися пара.')]
        if roots:
            pages.append(page('Корни он кладёт целиком: не ломает, не режет. Я помню — сломанные есть нельзя. Пока не сварятся, к ним не прикасаться.',
                              'Корені він кладе цілими: не ламає, не ріже. Я пам’ятаю — зламаних їсти не можна. Поки не зваряться, до них не торкатися.', THINK, 'thinking'))
        pages.append(page('Отец помешивает варево. Потом пробует с кончика ложки, кивает и снимает котелок.',
                          'Батько помішує вариво. Потім куштує з кінчика ложки, киває й знімає казанок.', THINK, 'thinking'))
        node(boil_id, 'У огня', 'Біля вогню', pages,
             afterWorldActions=move_token('home-father', [[44, 36], [43, 51]]),
             links=[link(boil_id + '-served', 'home-meal-cook-served')])
    node('home-meal-cook-served', 'Готово', 'Готово', [
        page('Отец кладёт на стол сложенную тряпку, а на неё — котелок. Оставляет мне половник. Миски уже рядом.',
             'Батько кладе на стіл складену ганчірку, а на неї — казанок. Залишає мені ополоник. Миски вже поруч.')],
        afterEffect='home-meal-cooking-seen',
        links=[link('home-meal-cooked-serve', 'home-meal-divide', 'Разлить по мискам', 'Розлити по мисках')])
    node('home-meal-cook-waiting', 'Котелок на столе', 'Казанок на столі', [
        page('Котелок ещё тёплый. Беру половник за потемневшую ручку.',
             'Казанок іще теплий. Беру ополоник за потемнілу ручку.')],
        links=[link('home-meal-resume-serve', 'home-meal-divide', 'Разлить по мискам', 'Розлити по мисках')])
    node('home-meal-divide', 'Разделить ужин', 'Поділити вечерю', [
        page('Пододвигаю миски к котелку. Надо разлить ужин на троих.',
             'Підсуваю миски до казанка. Треба розлити вечерю на трьох.')])

    outcomes = {}
    completions = {}
    for mother_fed, self_fed, father_fed in product([True, False], repeat=3):
        key = ('motherFed' if mother_fed else 'motherEmpty') + ('SelfFed' if self_fed else 'SelfEmpty') + ('FatherFed' if father_fed else 'FatherEmpty')
        id = 'home-meal-set-' + ('mother' if mother_fed else 'no-mother') + '-' + ('self' if self_fed else 'no-self') + '-' + ('father' if father_fed else 'no-father')
        outcomes[key] = id
        bedside_id = id + '-bedside'
        completions[key] = bedside_id
        pages = [page('Кладу половник поперёк котелка. На стол капает последняя капля.',
                      'Кладу ополоник упоперек казанка. На стіл падає остання крапля.')]
        if self_fed:
            pages.append(page('Пробую свою порцию. Горячая вода с едва заметным вкусом еды. Проглатываю.',
                              'Куштую свою порцію. Гаряча вода з ледь помітним смаком їжі. Ковтаю.'))
        else:
            pages.append(page('Моя миска пустая. Провожу пальцем по её краю и убираю руку.',
                              'Моя миска порожня. Проводжу пальцем по її краю й забираю руку.'))
        if father_fed:
            pages.append(page('Отец придвигает свою миску. Ест маленькими ложками, не поднимая глаз.',
                              'Батько підсуває свою миску. Їсть маленькими ложками, не підводячи очей.', THINK, 'thinking'))
        else:
            pages.append(page('Отец оставляет свою пустую миску на столе. Складывает тряпку рядом с котелком.',
                              'Батько лишає свою порожню миску на столі. Складає ганчірку біля казанка.', THINK, 'thinking'))
        if mother_fed:
            pages.append(page('Беру мамину миску обеими руками. Край горячий. Только бы не расплескать.',
                              'Беру мамину миску обома руками. Край гарячий. Тільки б не розхлюпати.'))
            bedside_pages = [
                page('Ставлю миску на столик. Мама чуть приподнимает голову; я поправляю подушку за её плечами.',
                     'Ставлю миску на столик. Мама трохи підводить голову; я поправляю подушку за її плечима.'),
                page('Подношу ложку. Она глотает понемногу. Я жду, пока она сама кивнёт: ещё.',
                     'Підношу ложку. Вона ковтає потроху. Я чекаю, поки вона сама кивне: ще.'),
                page('Спасибо. Поставь рядом, я ещё поем.', 'Дякую. Постав поруч, я ще поїм.', MOTHER, 'speaking'),
            ]
        else:
            pages.append(page('Мамина миска осталась пустой. Смотрю в сторону постели. Она встречает мой взгляд, но про ужин не спрашивает.',
                              'Мамина миска лишилася порожньою. Дивлюся в бік постелі. Вона зустрічає мій погляд, але про вечерю не питає.', THINK, 'sad'))
            bedside_pages = [
                page('Останавливаюсь у постели. Мама подвигает ладонь к краю одеяла.',
                     'Зупиняюся біля постелі. Мама підсуває долоню до краю ковдри.', THINK, 'sad'),
            ]
        node(id, 'После ужина', 'Після вечері', pages,
             links=[link(id + '-bedside-link', bedside_id, 'Подойти к маме', 'Підійти до мами')])
        bedside_pages.append(page('Присядешь теперь?', 'Тепер присядеш?', MOTHER, 'speaking'))
        node(bedside_id, 'У маминой постели', 'Біля маминої постелі', bedside_pages,
             beforeWorldActions=move_token(e['heroTokenId'], [[46, 61], [58, 52], [68, 42]], 2300),
             afterEffect='home-meal-finished')
    node('home-meal-set', 'После ужина', 'Після вечері', [
        page('Убираю половник. Мама смотрит на меня от своей постели.',
             'Прибираю ополоник. Мама дивиться на мене зі своєї постелі.')],
        links=[link('home-meal-set-bedside-link', 'home-meal-set-bedside', 'Подойти к маме', 'Підійти до мами')])
    node('home-meal-set-bedside', 'У постели', 'Біля постелі', [
        page('Сажусь рядом. Мама кладёт ладонь мне на плечо.',
             'Сідаю поруч. Мама кладе долоню мені на плече.')],
        beforeWorldActions=move_token(e['heroTokenId'], [[46, 61], [58, 52], [68, 42]], 2300),
        afterEffect='home-meal-finished')
    node('home-meal-repeat', 'У стола', 'Біля столу', [
        page('Я уже разделил ужин. Отец собирает со стола пролитые капли краем тряпки.',
             'Я вже поділив вечерю. Батько витирає зі столу пролиті краплі краєм ганчірки.', THINK, 'thinking')])
    node('home-meal-empty-done', 'Пустой стол', 'Порожній стіл', [
        page('Оставляю миски пустыми. Отец заглядывает в сумку, затем складывает её и протягивает обратно.',
             'Залишаю миски порожніми. Батько зазирає до сумки, тоді складає її й простягає назад.'),
        page('Эстерос. Иди ко мне.', 'Естеросе. Іди до мене.', MOTHER, 'speaking'),
    ], links=[link('home-meal-empty-bedside-link', 'home-meal-empty-bedside', 'Подойти к маме', 'Підійти до мами')])
    node('home-meal-empty-bedside', 'У постели', 'Біля постелі', [
        page('Подхожу и сажусь рядом. Миски остаются на столе.',
             'Підходжу й сідаю поруч. Миски лишаються на столі.', THINK, 'sad'),
    ], beforeWorldActions=move_token(e['heroTokenId'], [[46, 61], [58, 52], [68, 42]], 2300),
       afterEffect='home-meal-finished')
    node('home-meal-empty-repeat', 'Пустые миски', 'Порожні миски', [
        page('Миски остались пустыми. У маминой кровати ещё горит огонёк.',
             'Миски лишилися порожніми. Біля маминої постелі ще горить вогник.')])

    meal_config = e.setdefault('minigames', {}).setdefault('familyMeal', {})
    meal_config.update(cookingEntryNodeId='home-meal-cook', cookingNodeId='home-meal-cook-ready',
                       cookingRootsNodeId='home-meal-cook-roots', successNodeIds=outcomes,
                       completionFlag='home-meal-finished', completionNodeIds=completions,
                       emptyCompletionNodeId='home-meal-empty-bedside')
    quests['home-family-meal'].update(
        objective='Показать отцу добытую еду и разделить приготовленный ужин на троих.',
        objectiveUk='Показати батькові здобуту їжу й поділити приготовану вечерю на трьох.',
        dialogueIds=['home-meal-set-bedside', *completions.values(), 'home-meal-empty-bedside'],
        testPreparation=dict(sceneId=HUT,
            nodeIds=['home-arrival', 'home-wood-return', 'home-light-stove'],
            ingredientIds=['esteros-food-roots', 'esteros-food-eggs', 'esteros-food-mussel', 'esteros-martyuk-berries']))

    quests['home-family-meal'].pop('nextId', None)
    # A short bedside revisit uses the existing mother token, without a new game.
    for id in ['home-mother', 'home-mother-repeat', 'home-mother-informed', 'home-mother-after-stove']:
        prepend_routes(nodes[id], [dict(requires='home-meal-finished', to='home-mother-after-meal')])
    node('home-mother-after-meal', 'Побыть рядом', 'Побути поруч', [
        page('Сажусь у постели. Мама лежит на боку, ладонь у неё на краю одеяла.',
             'Сідаю біля постелі. Мама лежить на боці, долоня в неї на краю ковдри.', THINK, 'weary'),
        page('Побудь ещё немного.', 'Побудь іще трохи.', MOTHER, 'speaking'),
        page('Я здесь.', 'Я тут.', SAY, 'speaking-calm'),
    ])
    # Correct an existing speaker mismatch, preserving every other author page.
    for p in nodes.get('home-mother-informed', {}).get('slides', []):
        p['text'] = p.get('text', '').replace('Нет. Он видел чужих людей. Он не видел маму.',
                                            'Нет. Она видела чужих людей. Она не видела маму.')
        p['textUk'] = p.get('textUk', '').replace('Ні. Він бачив чужих людей. Він не бачив маму.',
                                                'Ні. Вона бачила чужих людей. Вона не бачила маму.')
    for id in ['home-father', 'home-father-after-stove']:
        prepend_routes(nodes[id], [dict(requires='home-meal-finished', to='home-father-after-meal'),
                                  dict(requires='home-meal-cooking-seen', to='home-father-cooking')])
    node('home-father-cooking', 'У котелка', 'Біля казанка', [
        page('Отец кладёт ладонь на стол возле котелка: не торопись. Я и не тороплюсь.',
             'Батько кладе долоню на стіл біля казанка: не квапся. Я й не кваплюся.', FATHER, 'palm-down')])
    node('home-father-after-meal', 'Рядом', 'Поруч', [
        page('Отец показывает на мамину кровать, потом на табуретку. Сам остаётся у стола.',
             'Батько показує на мамину постіль, тоді на табуретку. Сам лишається біля столу.', FATHER, 'pointing')])

    ids = {n['id'] for n in added}
    e['nodes'] = [n for n in e['nodes'] if n['id'] not in ids] + added
    if e.get('activeSceneId') == HUT:
        e['scene'] = copy.deepcopy(hut)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: esteros-evening-finale.py FRESH.exchange.json OUTPUT.exchange.json')
    src, dst = map(Path, sys.argv[1:])
    wrapper = json.loads(src.read_text())
    install(wrapper['episode'])
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(wrapper, ensure_ascii=False, indent=2))

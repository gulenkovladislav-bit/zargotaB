#!/usr/bin/env python3
"""Add the mother's toy-game entrance to a fresh local episode exchange.

The dialogue is an editable episode draft, not new world canon. Only the
specified continuation links and strawStory config are changed. The exchange
is written to a separate file; this script never imports it into the editor.
"""
import copy
import json
import sys
from pathlib import Path

PROJECT = 'episode-mvcthpuv-iwom'
HUT = 'scene-esteros-family-hut'
ENTRY = 'home-mother-after-meal'
INVITATION = 'home-toy-invitation'
CHOICE = 'home-toy-role-choice'
KNIGHT = 'home-toy-start-knight'
WIZARD = 'home-toy-start-wizard'
THINK = 'esteros-child-thoughts'
SAY = 'esteros-child-speaking'
MOTHER = 'esteros-mother'
CONFIG = dict(enabled=True, entryNodeId=ENTRY, choiceNodeId=CHOICE,
              knightNodeId=KNIGHT, wizardNodeId=WIZARD)


def link(id, to, ru='Продолжить', uk='Продовжити'):
    return dict(id=id, to=to, label=ru, labelUk=uk)


def page(ru, uk, speaker=THINK, emotion='weary'):
    return dict(text=ru, textUk=uk, speaker=speaker, emotion=emotion,
                showPortrait=True, portraitOverride=False)


def new_nodes():
    # The scene begins beside the bed after the existing dinner pages. The
    # protagonist has already seen his mother's condition and the village.
    # No diagnosis, cure, additional injury, or new reward is introduced.
    pages = [
        page('Хочу спросить, больно ли ей. Вместо этого смотрю на игрушки у постели.',
             'Хочу спитати, чи їй боляче. Натомість дивлюся на іграшки біля постелі.',
             THINK, 'worried'),
        page('Мам… тебе больно?', 'Мам… тобі боляче?', SAY, 'worried'),
        page('Иногда. Сейчас можно просто посидеть рядом.',
             'Іноді. Зараз можна просто посидіти поруч.', MOTHER, 'speaking'),
        page('Она не отворачивается. А я всё ещё смотрю на солому, хотя спросил не о ней.',
             'Вона не відвертається. А я досі дивлюся на солому, хоча спитав не про неї.',
             THINK, 'sad'),
        page('Достанешь наших? Сыграем немного.',
             'Дістанеш наших? Зіграємо трохи.', MOTHER, 'speaking'),
        page('Какая игра, мам? Там люди лежат на улице. Мёртвые. А мы будем играть?',
             'Яка гра, мам? Там люди лежать на вулиці. Мертві. А ми будемо грати?',
             SAY, 'speaking'),
        page('Я не прошу тебя забыть, что ты видел.',
             'Я не прошу тебе забути те, що ти бачив.', MOTHER, 'sad'),
        page('Тогда зачем?', 'Тоді навіщо?', SAY, 'speaking-calm'),
        page('Я весь день ждала тебя. Хочу ещё немного послушать твои истории.',
             'Я цілий день чекала на тебе. Хочу ще трохи послухати твої історії.',
             MOTHER, 'speaking'),
        page('Она ждёт. Я придвигаю игрушки ближе к нам.',
             'Вона чекає. Я підсуваю іграшки ближче до нас.', THINK, 'weary'),
        page('Как раньше. Выбирай первым.', 'Як раніше. Обирай першим.',
             MOTHER, 'smile'),
    ]

    def node(id, ru, uk, pages, offset, **extra):
        n = dict(id=id, kind='dialogue', editorSceneId=HUT,
                 x=3660 + offset * 450, y=44410,
                 title=ru, titleUk=uk, textSpeed=43, textAnimation='typewriter',
                 imageMotion='none', branchOverride=True, links=[], slides=pages[1:])
        n.update(pages[0])
        n.update(extra)
        return n

    return [
        node(INVITATION, 'Наши игрушки', 'Наші іграшки', pages, 0,
             links=[link('home-toy-look', CHOICE)]),
        node(CHOICE, 'Выбрать фигурку', 'Обрати фігурку', [
            page('Рыцарь и волшебник лежат рядом. Протягиваю руку.',
                 'Лицар і чарівник лежать поруч. Простягаю руку.')], 1,
             kind='choice',
             image='assets/stories/closeups/esteros-home-drama-v1/mothers-table-fantasy-v2.png',
             links=[link('home-toy-take-knight', KNIGHT, 'Взять рыцаря', 'Взяти лицаря'),
                    link('home-toy-take-wizard', WIZARD, 'Взять волшебника', 'Взяти чарівника')]),
        # The existing toy-stage presenter intercepts these two destinations.
        node(KNIGHT, 'Рыцарь', 'Лицар', [page('', '')], 2),
        node(WIZARD, 'Волшебник', 'Чарівник', [page('', '')], 3),
    ]


def install(episode):
    """Return a patched copy, or fail without touching the source on conflict."""
    e = copy.deepcopy(episode)
    nodes = {n['id']: n for n in e['nodes']}
    if len(nodes) != len(e['nodes']):
        raise ValueError('Duplicate node IDs in source')
    if ENTRY not in nodes or 'home-mother' not in nodes:
        raise ValueError('Expected existing mother dialogue is missing')
    if not any(s['id'] == HUT for s in e['scenes']):
        raise ValueError('Expected family hut is missing')
    meal = e.get('minigames', {}).get('familyMeal', {})
    if not meal.get('enabled'):
        raise ValueError('The cooked dinner must already be installed')
    endpoints = set(meal.get('completionNodeIds', {}).values())
    endpoints.update(['home-meal-set-bedside', meal.get('emptyCompletionNodeId')])
    if len(endpoints) != 10 or None in endpoints or not endpoints.issubset(nodes):
        raise ValueError('Expected eight dinner outcomes, legacy and empty endpoints')
    mother_routes = nodes['home-mother'].get('repeatRoutes', [])
    if not any(r.get('requires') == 'home-meal-finished' and r.get('to') == ENTRY
               for r in mother_routes):
        raise ValueError('Expected mother revisit route is missing')
    old_config = e['minigames'].get('strawStory')
    if old_config is not None and old_config != CONFIG:
        raise ValueError('strawStory already has a different configuration; review it')

    def add_continuation(node, value):
        old = node.get('links', [])
        if old not in ([], [value]):
            raise ValueError('Existing continuation must be reviewed: ' + node['id'])
        node['links'] = [value]

    for id in sorted(endpoints):
        add_continuation(nodes[id], link(id + '-stay', ENTRY, 'Побыть рядом', 'Побути поруч'))
    add_continuation(nodes[ENTRY], link('home-mother-after-meal-toys', INVITATION))
    for n in new_nodes():
        if n['id'] in nodes:
            if nodes[n['id']] != n:
                raise ValueError('Authored toy dialogue has changed; preserve it: ' + n['id'])
        else:
            e['nodes'].append(n)
        for p in [n] + n['slides']:
            speaker = e.get('speakers', {}).get(p['speaker'])
            if not speaker or p['emotion'] not in speaker.get('emotions', {}):
                raise ValueError('Missing existing speaker/emotion: ' + p['speaker'] + '/' + p['emotion'])
    e['minigames']['strawStory'] = copy.deepcopy(CONFIG)
    return e


def patch_exchange(exchange):
    if exchange.get('projectId') != PROJECT:
        raise ValueError('This patch is scoped to the Esteros episode')
    if not exchange.get('snapshotId') or not exchange.get('exchangeId'):
        raise ValueError('Use a fresh story-exchange snapshot')
    patched = copy.deepcopy(exchange)
    patched['episode'] = install(exchange['episode'])
    return patched


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: esteros-toy-stage-bridge.py FRESH_EXCHANGE NEW_OUTPUT')
    source, output = map(Path, sys.argv[1:])
    if source.resolve() == output.resolve() or output.exists():
        raise SystemExit('Use a new output path; source snapshots are preserved')
    result = patch_exchange(json.loads(source.read_text()))
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(dict(file=str(output), projectId=PROJECT,
                         config=CONFIG, addedNodes=4, linkedExistingNodes=11), ensure_ascii=False))

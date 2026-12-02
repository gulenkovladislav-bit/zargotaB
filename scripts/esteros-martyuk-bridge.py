#!/usr/bin/env python3
"""Patch only the village arrival and Martyuk's bridge conversation in a fresh export."""
import copy
import json
import pathlib
import sys

ARRIVAL_ID = 'route-village-martyuk-arrival'
SCENE_ID = 'scene-esteros-route-village-path'
THOUGHTS = 'esteros-child-thoughts'
SPEECH = 'esteros-child-speaking'
FRIEND = 'martyuk-child'


def beat(ru, uk, emotion='thinking', speaker=THOUGHTS):
    return dict(text=ru, textUk=uk, emotion=emotion, speaker=speaker,
                showPortrait=True, portraitOverride=False)


ARRIVAL = [
    beat('Мартюк. Стоит у тропы, ждёт меня.', 'Мартюк. Стоїть біля стежки, чекає на мене.'),
    beat('Кривозуб — так его здесь зовут. Скажут и смеются, будто каждый раз придумали заново.',
         'Кривозуб — так його тут звуть. Скажуть і сміються, наче щоразу вигадали наново.', 'sad'),
    beat('Я знаю, откуда у него такие зубы. Отец выбивает.',
         'Я знаю, звідки в нього такі зуби. Батько вибиває.', 'sad'),
    beat('Наверное, смешное прозвище. Если не знать.',
         'Мабуть, смішне прізвисько. Якщо не знати.', 'weary'),
    beat('Для меня он Мартюк. Мой единственный друг. Хорошо, что дождался.',
         'Для мене він Мартюк. Мій єдиний друг. Добре, що дочекався.', 'neutral'),
]

BRIDGE = [
    beat('Ну наконец-то. Я тебя ждал.', 'Ну нарешті. Я тебе чекав.', 'speaking', FRIEND),
    beat('Всё тот же мостик. Не знаю, сколько раз мы приходили сюда вдвоём — под него, на него, просто посидеть рядом.',
         'Усе той самий місток. Не знаю, скільки разів ми приходили сюди вдвох — під нього, на нього, просто посидіти поруч.'),
    beat('Несколько досок через ручей. А в детстве нам казалось, что интереснее места на свете нет.',
         'Кілька дощок через струмок. А в дитинстві нам здавалося, що цікавішого місця у світі немає.'),
    beat('Под ним начинался тоннель. Если пригнуться, за дальним краем уже могло быть совсем другое место.',
         'Під ним починався тунель. Якщо пригнутися, за дальнім краєм уже могло бути зовсім інше місце.'),
    beat('Ручей становился бурной рекой, которую никто не мог перейти. А иногда — началом океана. Мы ещё не знали, какой он большой.',
         'Струмок ставав бурхливою річкою, яку ніхто не міг перейти. А іноді — початком океану. Ми ще не знали, який він великий.'),
    beat('Мост был кораблём. Потом повозкой. Потом домом, куда можно было впустить кого захочешь — и не впустить остальных.',
         'Міст був кораблем. Потім возом. Потім домом, куди можна було впустити кого захочеш — і не впустити решту.', 'sad'),
    beat('Мы придумывали осады, сражения, дальние дороги. Иногда спорили так, будто от нас и правда зависело, кто победит.',
         'Ми вигадували облоги, битви, далекі дороги. Іноді сперечалися так, наче від нас і справді залежало, хто переможе.', 'thinking'),
    beat('Даже когда есть было нечего, сюда всё равно можно было прийти. Голод никуда не девался. Просто иногда мы забывали про него до вечера.',
         'Навіть коли їсти було нічого, сюди однаково можна було прийти. Голод нікуди не зникав. Просто іноді ми забували про нього до вечора.', 'weary'),
    beat('В наших историях тоже случалось плохое. Но там мы могли что-нибудь сделать. Кого-нибудь спасти. Или хотя бы уйти.',
         'У наших історіях теж траплялося лихо. Але там ми могли щось зробити. Когось урятувати. Або хоча б піти.', 'sad'),
    beat('Мы сидели на этих досках, а сами были где угодно. Только не в Мещере.',
         'Ми сиділи на цих дошках, а самі були де завгодно. Тільки не в Мещері.', 'weary'),
    beat('Помнишь наш корабль?', 'Пам’ятаєш наш корабель?', 'speaking-calm', SPEECH),
    beat('Он ещё не утонул.', 'Він іще не затонув.', 'smile', FRIEND),
    beat('Мартюк смотрит на мостик, потом на меня. Чуть улыбается. Похоже, помнит не хуже меня.',
         'Мартюк дивиться на місток, потім на мене. Ледь усміхається. Схоже, пам’ятає не гірше за мене.', 'thinking'),
]


def patch(wrapper):
    result = copy.deepcopy(wrapper)
    e = result.get('episode', result)
    nodes = {n['id']: n for n in e['nodes']}
    scene = next(s['scene'] for s in e['scenes'] if s['id'] == SCENE_ID)
    n = nodes['route-martyuk']
    assert [l['to'] for l in n['links']] == ['route-martyuk-food', 'route-martyuk-tired']
    assert n['editorSceneId'] == SCENE_ID
    for b in ARRIVAL + BRIDGE:
        assert b['emotion'] in e['speakers'][b['speaker']]['emotions']
    n.update(BRIDGE[0])
    n['slides'] = copy.deepcopy(BRIDGE[1:])
    arrival = dict(id=ARRIVAL_ID, kind='dialogue', title='Мартюк ждёт', titleUk='Мартюк чекає',
                   editorSceneId=SCENE_ID, x=350, y=4140, links=[], slides=copy.deepcopy(ARRIVAL[1:]),
                   textSpeed=n.get('textSpeed', 43), textAnimation=n.get('textAnimation', 'typewriter'),
                   imageMotion='none', branchOverride=True, **ARRIVAL[0])
    if ARRIVAL_ID in nodes:
        nodes[ARRIVAL_ID].update(arrival)
    else:
        e['nodes'].append(arrival)
    previous = scene.setdefault('story', {}).get('firstVisitDialogueId', '')
    assert previous in ('', ARRIVAL_ID), f'Existing arrival must be reviewed: {previous}'
    scene['story']['firstVisitDialogueId'] = ARRIVAL_ID
    if e.get('activeSceneId') == SCENE_ID and e.get('scene'):
        e['scene'].setdefault('story', {})['firstVisitDialogueId'] = ARRIVAL_ID
    return result


if __name__ == '__main__':
    src, dst = map(pathlib.Path, sys.argv[1:3])
    result = patch(json.loads(src.read_text()))
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(dst)

#!/usr/bin/env python3
"""Patch a fresh story-exchange envelope; never replace unrelated episode data."""
import copy
import json
import sys

SCENE = 'scene-esteros-route-village-path'
READY = 'route-martyuk-before-bridge'
ZONE = 'route-village-bridge-memories'


def page(ru, uk, emotion='thinking', speaker='esteros-child-thoughts'):
    return dict(text=ru, textUk=uk, emotion=emotion, speaker=speaker,
                showPortrait=True, portraitOverride=False)


def patch(envelope):
    result = copy.deepcopy(envelope)
    ep = result['episode']
    nodes = {n['id']: n for n in ep['nodes']}
    bridge, gift = nodes['route-martyuk'], nodes['route-martyuk-berries']
    assert READY not in nodes, 'Already patched; inspect the fresh episode before editing.'
    assert len(bridge.get('slides', [])) == 11, 'Bridge pages changed; merge author edits manually.'
    assert gift['links'][0]['to'] == 'route-martyuk', 'Meeting flow changed.'
    scene = next(s['scene'] for s in ep['scenes'] if s['id'] == SCENE)
    assert not bridge.get('beforeActions'), 'Preserve existing actor movement manually.'
    assert not any(z['id'] == ZONE for z in scene['story']['zones'])

    # Finish the gift and its existing Hope event before returning control to the player.
    gift['links'][0]['to'] = READY
    for route in gift.get('repeatRoutes', []):
        if route.get('to') == 'route-martyuk':
            route['to'] = READY
    ready = dict(id=READY, kind='dialogue', title='Пойдём к мосту',
                 titleUk='Ходімо до містка', editorSceneId=SCENE,
                 x=740, y=4510, textSpeed=43, textAnimation='typewriter',
                 imageMotion='none', branchOverride=True, links=[],
                 repeatRoutes=[{'requires': 'route-martyuk-rested', 'to': 'route-martyuk-rest'}])
    ready.update(page('Спасибо. Пойдём к мосту? Я бы посидел немного.',
                      'Дякую. Ходімо до містка? Я б трохи посидів.',
                      'speaking-calm', 'esteros-child-speaking'))
    ready['slides'] = [page('Пойдём. Я тоже набегался.',
                           'Ходімо. Я теж набігався.', 'speaking', 'martyuk-child')]
    ep['nodes'].append(ready)

    # Preserve the approved monologue and choices, adding short personal beats.
    additions = {
        1: page('Стоит наступить на доски — и я опять вспоминаю, как мы здесь бегали. Тогда до перил было выше.',
                'Варто ступити на дошки — і я знову згадую, як ми тут бігали. Тоді до поручнів було вище.'),
        3: page('Мы пускали по воде щепки и бежали на другую сторону смотреть, выплывут ли. Если щепка застревала, кто-нибудь непременно лез её спасать.',
                'Ми пускали по воді тріски й бігли на інший бік дивитися, чи випливуть. Якщо тріска застрягала, хтось неодмінно ліз її рятувати.'),
        4: page('В том доме мы сами решали, когда ложиться и кого ждать к ужину. И ужин там был всегда.',
                'У тому домі ми самі вирішували, коли лягати й кого чекати на вечерю. І вечеря там була завжди.', 'sad'),
        5: page('Если Мартюк погибал в бою, я придумывал, как его вернуть. Он сперва спорил. Потом вставал — и мы играли дальше.',
                'Якщо Мартюк гинув у бою, я вигадував, як його повернути. Він спершу сперечався. Потім уставав — і ми грали далі.'),
        6: page('Хуже всего было расходиться. Уже темнело, а мы всё придумывали ещё одно дело, без которого никак нельзя закончить.',
                'Найгірше було розходитися. Уже сутеніло, а ми все вигадували ще одну справу, без якої ніяк не можна закінчити.', 'weary'),
        8: page('Теперь я вижу, какой он маленький. Не понимаю, как в нём всё это помещалось. А Мартюк рядом — и я всё ещё помню, где у нас была палуба.',
                'Тепер я бачу, який він маленький. Не розумію, як у ньому все це вміщалося. А Мартюк поруч — і я досі пам’ятаю, де в нас була палуба.', 'sad'),
    }
    old = bridge['slides']
    expanded = []
    # Index includes the node's first page, which remains untouched.
    for index, item in enumerate(old, 1):
        expanded.append(item)
        if index in additions:
            expanded.append(additions[index])
    bridge['slides'] = expanded
    bridge['title'], bridge['titleUk'] = 'Наш мостик', 'Наш місток'
    bridge['beforeActions'] = [dict(tokenId='route-martyuk-token',
                                    points=[[54, 40], [56, 32]], durationMs=2200, hide=False)]
    # Polygon follows the plank deck, not the approach/NPC interaction area.
    scene['story']['zones'].append(dict(
        id=ZONE, name='Воспоминания на мостике', nameUk='Спогади на містку',
        x=53, y=29, enabled=True, markerVisible=False,
        boardWidth=scene['boardWidth'], boardHeight=scene['boardHeight'],
        points=[[50, 24], [59, 24], [57, 33], [46, 33]],
        mode='enter', entryId='route-martyuk', once=True,
        requires='route-martyuk-berries-received', unless='route-martyuk-met'))
    for node in (ready, bridge):
        for beat in [node] + node.get('slides', []):
            assert beat['text'] and beat['textUk']
            assert beat['emotion'] in ep['speakers'][beat['speaker']]['emotions']
    return result


if __name__ == '__main__':
    source, destination = sys.argv[1:]
    with open(source) as stream:
        data = json.load(stream)
    with open(destination, 'w') as stream:
        json.dump(patch(data), stream, ensure_ascii=False, indent=2)
        stream.write('\n')

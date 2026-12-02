#!/usr/bin/env python3
"""Apply only the root-minigame fragment to a fresh exchange envelope/export."""
import copy
import json
import sys


def apply(envelope):
    result = copy.deepcopy(envelope)
    e = result['episode']
    nodes = {n['id']: n for n in e['nodes']}
    for key in ('food-roots-find', 'food-roots-work', 'food-roots-take', 'food-roots-leave'):
        if key not in nodes:
            raise ValueError('Missing existing root node: ' + key)
    e.setdefault('minigames', {})['rootPull'] = {
        'enabled': True, 'startNodeId': 'food-roots-work',
        'successNodeId': 'food-roots-take', 'failureNodeId': 'food-roots-broken',
        'abortNodeId': 'food-roots-leave', 'repeatNodeId': 'food-roots-take',
        'failureRepeatNodeId': 'food-roots-broken-repeat',
        'successFlag': 'esteros-root-pull-won', 'failureFlag': 'esteros-root-pull-broken',
        'image': 'assets/stories/esteros/root-pull/soil-closeup-v1.png',
        'rootImage': 'assets/stories/esteros/root-pull/root-sprite-v1.png',
    }
    find = nodes['food-roots-find']
    link = next(l for l in find['links'] if l.get('to') == 'food-roots-work')
    link.update(label='Расшатать корень', labelUk='Розхитати корінь')
    routes = find.setdefault('repeatRoutes', [])
    if not any(r.get('requires') == 'esteros-root-pull-broken' for r in routes):
        routes.append({'requires': 'esteros-root-pull-broken', 'to': 'food-roots-broken-repeat'})
    additions = [
        {'id': 'food-roots-broken', 'title': 'Оборвался', 'titleUk': 'Обірвався',
         'text': 'Нет… В руках одна ботва.', 'textUk': 'Ні… У руках саме бадилля.',
         'emotion': 'tense', 'x': 1500, 'y': 1710,
         'slides': [{'text': 'Обломок торчит в земле. Ухватиться уже не за что.',
                     'textUk': 'Уламок стирчить у землі. Вхопитися вже нема за що.',
                     'emotion': 'sad', 'showPortrait': True}]},
        {'id': 'food-roots-broken-repeat', 'title': 'Остался в земле', 'titleUk': 'Лишився в землі',
         'text': 'Он там, под землёй. А вытащить нечем.',
         'textUk': 'Він там, під землею. А витягти нічим.', 'emotion': 'sad',
         'x': 1800, 'y': 1710, 'slides': []},
    ]
    for node in additions:
        # Do not replace subsequent author edits when the fragment is reapplied.
        if node['id'] in nodes:
            continue
        node.update(kind='dialogue', speaker=nodes['food-roots-find']['speaker'],
                    showPortrait=True, textSpeed=43, imageMotion='none',
                    branchOverride=True, editorSceneId='scene-esteros-food-roots', links=[])
        e['nodes'].append(node)
    # The successful dialogue retains its original item, quest, resolve and portrait data.
    assert e['scenes'] == envelope['episode']['scenes']
    assert nodes['food-roots-take'] == next(n for n in envelope['episode']['nodes'] if n['id'] == 'food-roots-take')
    return result


if __name__ == '__main__':
    src, dest = sys.argv[1:]
    with open(src) as f:
        data = apply(json.load(f))
    with open(dest, 'w') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')

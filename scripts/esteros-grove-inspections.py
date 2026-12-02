"""Restore grove inspections and their completion markers without changing the encounter."""
import copy
import json
import sys
from pathlib import Path

SID = 'scene-esteros-route-whisper-wood'
ROUTE = [[50, 90], [50, 78], [49, 67], [47, 57], [44, 49], [42, 41], [45, 34]]


def revise(before):
    after = copy.deepcopy(before)
    episode = after['episode']
    scene = next(s['scene'] for s in episode['scenes'] if s['id'] == SID)
    nodes = {n['id']: n for n in episode['nodes']}
    tokens = {t['id']: t for t in scene['tokens']}
    changed_nodes = set()
    ordinary = ['route-point-cloth', 'route-point-board', 'route-point-trap']

    # Undo only the two prose replacements made in whisper-watch. If the author
    # has edited either node since then, retain that newer wording.
    restored = [
        ('route-grove-cloth', 'Хотел вытереть руки… А она насквозь мокрая.',
         'Зацепилась за сучок. Край порван совсем недавно.',
         'Зачепилася за сучок. Край порвано зовсім недавно.',
         'Можно было просто зацепиться. Я ведь тоже цепляюсь. Но почему тогда всё время смотрю за спину?',
         'Можна було просто зачепитися. Я ж теж чіпляюся. Але чому тоді весь час озираюся?'),
        ('route-grove-board', 'На неё лучше не вставать. Сломается — опять в воде окажусь.',
         'На доске были зарубки. Мох забился в каждую.',
         'На дошці були зарубки. Мох забився в кожну.',
         'Кто-то отмечал дорогу. Я своих следов уже почти не вижу.',
         'Хтось позначав дорогу. Я своїх слідів уже майже не бачу.'),
    ]
    for ident, previous, ru, uk, next_ru, next_uk in restored:
        node = nodes[ident]
        if node['text'] != previous:
            continue
        node.update(text=ru, textUk=uk, emotion='thinking', slides=[dict(
            text=next_ru, textUk=next_uk, emotion='worried',
            speaker='esteros-child-thoughts', showPortrait=True, portraitOverride=False)])
        changed_nodes.add(ident)

    additions = [
        ('roots', 'Сошедшиеся корни', 'Зімкнуте коріння', 43, 20, 1.7,
         ROUTE + [[49, 29]], 'route-grove-trunk', None),
        ('stone', 'Камень у тропы', 'Камінь біля стежки', 38, 87, 1.3,
         ROUTE[:2] + [[43, 84]], 'route-grove-stone', (
             'На камень бы присесть. Но он весь мокрый… Ладно, постою.',
             'Сісти б на камінь. Але він геть мокрий… Нічого, постою.', 'weary')),
        ('fallen-root', 'Корень поперёк тропы', 'Корінь упоперек стежки', 39, 65, 1.2,
         ROUTE[:3] + [[43, 66]], 'route-grove-fallen-root', (
             'Смотри под ноги. Ещё споткнуться здесь не хватало.',
             'Дивись під ноги. Ще спіткнутися тут бракувало.', 'thinking')),
        ('water', 'Вода у берега', 'Вода біля берега', 73, 67, 1.7,
         ROUTE[:3] + [[61, 65]], 'route-grove-water', (
             'Вода опять рядом. Подойти бы, смыть грязь с рук… Нет. Хватит с меня воды.',
             'Вода знову поруч. Підійти б, змити бруд із рук… Ні. Досить із мене води.', 'worried')),
        ('leaves', 'Мокрые листья', 'Мокре листя', 54, 77, 1.1,
         ROUTE[:2] + [[52, 77]], 'route-grove-leaves', (
             'Листья слиплись. Не видно, куда ногу ставить.',
             'Листя злиплося. Не видно, куди ногу ставити.', 'thinking')),
        ('reeds', 'Сухой камыш', 'Сухий очерет', 65, 40, 1.4,
         ROUTE + [[55, 36], [59, 40]], 'route-grove-reeds', (
             'Издалека казалось, за ним ещё одна тропа. Нет, там тоже вода.',
             'Здалеку здавалося, що за ним ще одна стежка. Ні, там теж вода.', 'thinking')),
    ]
    for i, (key, ru, uk, x, y, radius, route, node_id, prose) in enumerate(additions):
        ident = 'route-point-grove-' + key
        if ident not in tokens:
            token = dict(id=ident, type='note', name=ru, nameUk=uk, x=x, y=y,
                         size=32, markerSize=22, entryId=node_id, opacity=1,
                         interactionRadiusScale=radius, approachPath=copy.deepcopy(route))
            scene['tokens'].append(token)
            tokens[ident] = token
        ordinary.append(ident)
        if prose and node_id not in nodes:
            text, text_uk, emotion = prose
            node = copy.deepcopy(nodes['route-grove-trunk'])
            node.update(id=node_id, title=ru, titleUk=uk, text=text, textUk=text_uk,
                        emotion=emotion, slides=[], links=[], x=2200+i*320, y=5400)
            episode['nodes'].append(node)
            nodes[node_id] = node
            changed_nodes.add(node_id)

    for ident in ordinary:
        token = tokens[ident]
        token.update(visible=True, enabled=True, markerVisible=True,
                     hideAfterInteraction=False, keepInteractionMarker=False)
        token.pop('markerUntilFlag', None)
        if ident in episode.get('interactions', {}):
            episode['interactions'][ident]['markerVisible'] = True

    passage = tokens['route-point-trunk']
    passage.update(visible=True, enabled=True, markerVisible=False, unmarkedLook=True,
                   hideAfterInteraction=False, keepInteractionMarker=False,
                   size=160, x=50.5, y=10,
                   approachPath=copy.deepcopy(ROUTE + [[49, 29], [49, 23]]))
    if passage['id'] in episode.get('interactions', {}):
        episode['interactions'][passage['id']]['markerVisible'] = False
    scene['story']['encounterTokenIds'] = ordinary + [passage['id']]
    scene['story']['encounterRevision'] = 'grove-inspections-v5'
    assert len(scene['story']['encounterTokenIds']) == 10
    if episode.get('activeSceneId') == SID:
        episode['scene'] = copy.deepcopy(scene)

    # The atmosphere, injury handoff, routes, map and unrelated authored data
    # remain unchanged. Old digging encounters stay disabled.
    old = before['episode']
    check = copy.deepcopy(episode)
    old_nodes = {n['id']: n for n in old['nodes']}
    check['nodes'] = [copy.deepcopy(old_nodes[n['id']]) if n['id'] in changed_nodes else n
                      for n in check['nodes'] if n['id'] in old_nodes]
    for record in check['scenes']:
        if record['id'] == SID:
            record['scene'] = copy.deepcopy(next(s['scene'] for s in old['scenes'] if s['id'] == SID))
    check['scene'] = copy.deepcopy(old['scene'])
    check['interactions'] = copy.deepcopy(old.get('interactions', {}))
    if 'interactions' not in old:
        check.pop('interactions', None)
    assert check == old, 'unrelated episode change'
    return after


if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:3])
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(revise(json.loads(source.read_text())), ensure_ascii=False, indent=2)+'\n')
    print(destination)

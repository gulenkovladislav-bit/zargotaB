"""Apply the author's explicit exploration branches to a fresh editor snapshot."""
import copy
import json
import sys
from pathlib import Path


def patch(episode):
    e = copy.deepcopy(episode)
    shore = 'scene-mvctoydb'
    roots = 'scene-esteros-food-roots'
    dependencies = {
        'food-shore': [],
        'food-roots': [shore],
        'food-backwater': [roots],
        'food-channel': [roots],
        'route-reeds': [roots],
        'route-quarantine': ['scene-esteros-food-backwater'],
        'route-village-path': ['scene-esteros-food-channel'],
        'danger-1': ['scene-esteros-route-reeds'],
    }
    for items in [e['storyItems'], e.get('player', {}).get('inventoryItems', [])]:
        for item in items:
            if item.get('itemId') != 'esteros-mothers-map' or not item.get('travelMap'):
                continue
            m = item['travelMap']
            m['progressiveReveal'] = False
            m['refreshOnFlags'] = True
            by_id = {d['id']: d for d in m['destinations']}
            assert dependencies.keys() <= by_id.keys(), 'Missing route destination'
            for id, predecessors in dependencies.items():
                d = by_id[id]
                d.pop('progressiveRoute', None)
                d['revealAfterScenes'] = predecessors
                d['requires'] = 'route-grove-known' if id == 'danger-1' else 'food-planned'
            # Above/right of Kochary and below the backwater on both map artworks.
            by_id['route-quarantine'].update(x=24.5, y=34, width=4, height=4,
                geometryUk=dict(x=24.5, y=38, width=4, height=4.5))
    # Visiting the channel opens the road even if the food search was unsuccessful.
    n = next(n for n in e['nodes'] if n['id'] == 'route-map-village-path')
    n['text'] = 'Отсюда уже можно выйти к деревне.'
    n['textUk'] = 'Звідси вже можна вийти до села.'
    return e


if __name__ == '__main__':
    source, target = map(Path, sys.argv[1:3])
    wrapper = json.loads(source.read_text())
    wrapper['episode'] = patch(wrapper['episode'])
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(wrapper, ensure_ascii=False, indent=2) + '\n')
    print(target)

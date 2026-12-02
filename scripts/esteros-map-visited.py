#!/usr/bin/env python3
"""Add explicit, editable revisit replies without rewriting first-visit dialogue."""
import copy
import json
import sys

src, dest = sys.argv[1:]
data = json.load(open(src))
episode = data['episode']
nodes = {n['id']: n for n in episode['nodes']}
row_y = max((n.get('y', 0) for n in episode['nodes']), default=0) + 320
created = 0
count = 0
for item in episode.get('storyItems', []) + episode.get('player', {}).get('inventoryItems', []):
    for place in item.get('travelMap', {}).get('destinations', []):
        if place.get('id') not in {'food-shore', 'food-backwater', 'food-roots', 'food-channel'}:
            continue
        source = nodes[place['nodeId']]
        target = source['id'] + '-visited'
        if target not in nodes:
            # Copy appearance and choices only; opening actions/rewards must not repeat.
            keys = ('speaker', 'showPortrait', 'emotion', 'textSpeed', 'textReveal',
                    'textSize', 'portraitOverride', 'branchOverride', 'editorSceneId',
                    'imageMotion', 'links')
            reply = {k: copy.deepcopy(source[k]) for k in keys if k in source}
            reply.update(id=target, kind='dialogue',
                         title=place['name'] + ' · уже был',
                         titleUk=place['nameUk'] + ' · уже був',
                         text='Я здесь уже был.', textUk='Я тут уже був.', slides=[],
                         x=created * 380, y=row_y)
            for index, link in enumerate(reply.get('links', [])):
                link['id'] = target + '-' + str(index)
            episode['nodes'].append(reply)
            nodes[target] = reply
            created += 1
        place['visitedNodeId'] = target
        count += 1
assert count >= 4, 'Expected four food-search destinations'
with open(dest, 'w') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('Revisit destinations configured:', count)

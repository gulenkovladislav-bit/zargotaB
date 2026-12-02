#!/usr/bin/env python3
"""Add the root inspection without changing scenes, rewards or other items."""
import json
import sys

src, dest = sys.argv[1:]
with open(src) as f:
    data = json.load(f)
e = data['episode']
patch = {
    'inspectImage': 'assets/stories/items/esteros/marsh-roots.png',
    'inspectSound': 'assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',
    'inspectVolume': .09,
    'inspectSpeaker': 'Эстерос · мысли', 'inspectSpeakerUk': 'Естерос · думки',
    'inspectText': 'Немного. Но домой я иду уже не с пустыми руками.',
    'inspectTextUk': 'Небагато. Але додому я йду вже не з порожніми руками.',
}
found = False
for item in e.get('storyItems', []) + e.get('player', {}).get('inventoryItems', []):
    if item.get('itemId') == 'esteros-food-roots':
        item.update(patch)
        found = True
assert found, 'Root item is missing'
with open(dest, 'w') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')

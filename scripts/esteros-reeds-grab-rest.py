"""Guarded narrow episode update: water grab, escape, and an unfinished quiet grove."""
import copy
import json
import sys
from pathlib import Path

REEDS = 'scene-esteros-route-reeds'
GROVE = 'scene-esteros-route-whisper-wood'

def revise(before):
    after = copy.deepcopy(before)
    episode = after['episode']
    scenes = {s['id']: s['scene'] for s in episode['scenes']}
    nodes = {n['id']: n for n in episode['nodes']}
    reeds, grove = scenes[REEDS], scenes[GROVE]
    for scene in (reeds, grove):
        scene['story']['encounterRevision'] = 'reeds-grab-rest-v2'
    ambush = reeds['story']['tokenAmbush']
    ambush.update(attackRadius=220, roadOrigin=copy.deepcopy(ambush['bank']), pursuitSpeedFactor=1.18)
    ambush['advance'].update(directChase=True, stepPixels=120, zigzagPixels=75, pauseSeconds=.42)
    ambush['timing'].update(reactionSeconds=.4, windupSeconds=.36, lungeSeconds=.2,
                            recoverSeconds=1.8, sidestepSeconds=.3)
    ambush['grab'] = dict(enabled=True, everyContacts=2, presses=6, durationSeconds=7,
                         slowSeconds=3, woundSlowSeconds=4.5,
                         slowFactor=.68, recoverySeconds=3.4, failureDamage=1)
    for zone in reeds['story']['zones']:
        if zone['id'] in ('route-reeds-notice-zone', 'route-reeds-left-notice-zone'):
            zone.update(enabled=False, markerVisible=False)
    nodes['route-reeds-road-blocked'].update(
        text='Топяной Уродец… Только не к воде!',
        textUk='Болотяний Виродок… Тільки не до води!', slides=[])

    # Keep authored placement and unused story data intact for the next discussion.
    for token in grove['tokens']:
        if token.get('type') == 'note':
            token.update(enabled=False, visible=False)
    for encounter in episode['minigames']['wormDig']['encounters']:
        if encounter.get('sceneId') == GROVE:
            encounter['groveSearch'] = False
    dread = grove['story']['dreadEncounter']
    dread['enabled'] = True
    dread['apparitions']['enabled'] = False
    dread['respite'] = dict(enabled=True, direction='rest-only', calmSeconds=20,
        lateNodeId='route-grove-strange', blockedNodeId='route-grove-catch-breath',
        readyFlag='route-grove-ready', leftFlag='route-grove-left')
    grove['story']['firstVisitDialogueId'] = 'route-grove-arrive'
    grove['story'].update(ambience='', ambienceLoop=False, ambienceContinue=False)
    nodes['route-lurker-risk'].update(
        text='Фух… Еле убежал.', textUk='Фух… Ледве втік.', emotion='weary',
        slides=[dict(text='Куда я забежал?.. Мама ведь здесь череп на карте поставила.',
                     textUk='Куди я забіг?.. Мама ж тут череп на мапі поставила.',
                     speaker='esteros-child-thoughts', emotion='worried', kind='dialogue'),
                dict(text='Дай отдышаться. Сердце из груди выскакивает.',
                     textUk='Треба віддихатися. Серце з грудей вискакує.',
                     speaker='esteros-child-thoughts', emotion='weary', kind='dialogue')])
    nodes['route-grove-arrive'].update(
        text='Здесь мама череп на карте поставила… Дай хоть отдышаться.',
        textUk='Тут мама череп на мапі поставила… Треба хоч віддихатися.', slides=[])
    late = copy.deepcopy(nodes['route-grove-catch-breath'])
    late.update(id='route-grove-strange', title='Тишина', titleUk='Тиша',
        text='Странное место… Не нравится мне эта тишина.',
        textUk='Дивне місце… Не подобається мені ця тиша.',
        emotion='worried', slides=[], links=[], x=1800, y=4920)
    if late['id'] in nodes:
        nodes[late['id']].update(late)
    else:
        episode['nodes'].append(late)
    if episode.get('activeSceneId') in (REEDS, GROVE):
        episode['scene'] = copy.deepcopy(scenes[episode['activeSceneId']])

    # Unrelated scene geometry, dialogue, inventory, map art and quest edits survive.
    restored = copy.deepcopy(episode)
    old = before['episode']
    touched_nodes = {'route-reeds-road-blocked', 'route-lurker-risk', 'route-grove-arrive', 'route-grove-strange'}
    oldnodes = {n['id']: n for n in old['nodes']}
    restored['nodes'] = [copy.deepcopy(oldnodes[n['id']]) if n['id'] in touched_nodes else n
                        for n in restored['nodes'] if n['id'] in oldnodes]
    for record in restored['scenes']:
        if record['id'] in (REEDS, GROVE):
            record['scene'] = copy.deepcopy(next(s['scene'] for s in old['scenes'] if s['id'] == record['id']))
    restored['scene'] = copy.deepcopy(old['scene'])
    restored['minigames']['wormDig'] = copy.deepcopy(old['minigames']['wormDig'])
    assert restored == old, 'unrelated episode change'
    return after

if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:3])
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(revise(json.loads(src.read_text())), ensure_ascii=False, indent=2) + '\n')
    print(dst)

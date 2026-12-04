"""Guarded grove continuation and injury feedback carried from the reeds."""
import copy
import json
import sys
from pathlib import Path

REEDS = 'scene-esteros-route-reeds'
GROVE = 'scene-esteros-route-whisper-wood'
INTERACTIONS = ['route-point-cloth', 'route-point-board', 'route-point-trunk']
NODES = ['route-grove-cloth', 'route-grove-board', 'route-grove-listen']

def revise(before):
    after = copy.deepcopy(before)
    episode = after['episode']
    scenes = {s['id']: s['scene'] for s in episode['scenes']}
    nodes = {n['id']: n for n in episode['nodes']}
    reeds, grove = scenes[REEDS], scenes[GROVE]
    reeds['story']['encounterRevision'] = 'reeds-injury-carry-v4'
    reeds['story']['tokenAmbush']['injury'].update(
        carryToSceneId=GROVE, carryHoldSeconds=4, carryFadeSeconds=14)
    story = grove['story']
    story['encounterRevision'] = 'grove-whisper-watch-v4'
    story['encounterTokenIds'] = INTERACTIONS[:]
    dread = story['dreadEncounter']
    dread['enabled'] = True
    dread['fogLayers'] = False
    dread['apparitions']['enabled'] = False
    if 'approach' in dread:
        dread['approach']['enabled'] = False
    if 'contact' in dread:
        dread['contact']['enabled'] = False
    dread['respite'] = dict(enabled=True, direction='whisper-watch', calmSeconds=22,
        lateNodeId='route-grove-strange', lateHeardNodeId='route-grove-listen', blockedNodeId='route-grove-catch-breath',
        uneaseBlockedNodeId='route-grove-listen', readyFlag='route-grove-ready',
        leftFlag='route-grove-left')
    dread['watch'] = dict(whisperFadeSeconds=18, appearDelaySeconds=8,
        appearFadeSeconds=18, approachSeconds=75, unlockWatchSeconds=8,
        fallbackSeconds=90, opacity=.12, soundVolume=.10,
        worldFrom=dict(x=50.5,y=11,height=65), worldTo=dict(x=50.5,y=20,height=128),
        lookFrom=dict(x=50,y=42,height=18), lookTo=dict(x=50,y=66,height=43))
    # Silence is intentional; the footsteps of a moving hero still belong to him.
    story.update(ambience='', ambienceLoop=False, ambienceContinue=False)
    for zone in story.get('zones', []):
        if zone['id'] in ('route-whisper-wood-water', 'grove-reed-sound'):
            zone['enabled'] = False
    tokens = {t['id']: t for t in grove['tokens']}
    for token_id in INTERACTIONS:
        tokens[token_id].update(visible=True, enabled=True, markerVisible=True,
            hideAfterInteraction=False, keepInteractionMarker=True)
    tokens['route-point-trunk'].update(
        name='Тёмный проход', nameUk='Темний прохід',
        x=50.5, y=17.5, size=34, markerSize=26,
        interactionRadiusScale=1.6, unmarkedLook=False)
    tokens['route-point-board'].update(x=56,y=27,interactionRadiusScale=1.3)
    # The old food/digging and shifting apparition data stay dormant.
    for token in grove['tokens']:
        if token['id'] == 'route-point-trap' or token['id'].startswith('worm-point-') or token['id'] == 'route-whisper-token':
            token.update(visible=False,enabled=False)
    nodes['route-grove-cloth'].update(
        text='Хотел вытереть руки… А она насквозь мокрая.',
        textUk='Хотів витерти руки… А вона геть мокра.',
        emotion='weary', slides=[])
    nodes['route-grove-board'].update(
        text='На неё лучше не вставать. Сломается — опять в воде окажусь.',
        textUk='На неї краще не ставати. Зламається — знову опинюся у воді.',
        emotion='worried', slides=[])
    listen = copy.deepcopy(nodes.get('route-grove-listen',nodes['route-grove-strange']))
    listen.update(id='route-grove-listen', title='Прислушаться', titleUk='Прислухатися',
        text='Подожди… Там кто-то шепчет.', textUk='Зачекай… Там хтось шепоче.',
        emotion='worried', slides=[], links=[], x=1800,y=5160)
    if listen['id'] in nodes:
        nodes[listen['id']].update(listen)
    else:
        episode['nodes'].append(listen)
    if episode.get('activeSceneId') in (REEDS,GROVE):
        episode['scene'] = copy.deepcopy(scenes[episode['activeSceneId']])

    # Guard the scope: other scenes, dialogue, quests, inventory and map survive.
    restored = copy.deepcopy(episode)
    old = before['episode']
    oldnodes = {n['id']: n for n in old['nodes']}
    restored['nodes'] = [copy.deepcopy(oldnodes[n['id']]) if n['id'] in NODES else n
                        for n in restored['nodes'] if n['id'] in oldnodes]
    for record in restored['scenes']:
        if record['id'] in (REEDS,GROVE):
            record['scene'] = copy.deepcopy(next(s['scene'] for s in old['scenes'] if s['id']==record['id']))
    restored['scene'] = copy.deepcopy(old['scene'])
    assert restored == old, 'unrelated episode change'
    return after

if __name__ == '__main__':
    src,dst = map(Path,sys.argv[1:3])
    dst.parent.mkdir(parents=True,exist_ok=True)
    dst.write_text(json.dumps(revise(json.loads(src.read_text())),ensure_ascii=False,indent=2)+'\n')
    print(dst)

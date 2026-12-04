"""Narrow live-episode revision: immediate first grab, faster pursuit, escape cue."""
import copy
import json
import sys
from pathlib import Path

REEDS = 'scene-esteros-route-reeds'
NODE = 'route-reeds-road-blocked'

def revise(before):
    after = copy.deepcopy(before)
    episode = after['episode']
    scene = next(s['scene'] for s in episode['scenes'] if s['id'] == REEDS)
    scene['story']['encounterRevision'] = 'reeds-immediate-grab-v3'
    ambush = scene['story']['tokenAmbush']
    ambush['advance'].update(stepPixels=170, zigzagPixels=60, pauseSeconds=.24)
    ambush['timing'].update(revealSeconds=.45, reactionSeconds=.2,
                           windupSeconds=.22, lungeSeconds=.16,
                           recoverSeconds=1.05, sidestepSeconds=.22)
    ambush['grab'].update(everyContacts=1, immediateFirstAttack=True, recoverySeconds=1.8)
    node = next(n for n in episode['nodes'] if n['id'] == NODE)
    node.update(text='Топяной Уродец… Вперёд! Надо бежать!',
                textUk='Болотяний Виродок… Уперед! Треба тікати!')
    if episode.get('activeSceneId') == REEDS:
        episode['scene'] = copy.deepcopy(scene)

    # Compare everything outside the explicitly revised scene settings and line.
    restored = copy.deepcopy(episode)
    old = before['episode']
    oldscene = next(s['scene'] for s in old['scenes'] if s['id'] == REEDS)
    restoredscene = next(s['scene'] for s in restored['scenes'] if s['id'] == REEDS)
    restoredscene['story']['tokenAmbush'] = copy.deepcopy(oldscene['story']['tokenAmbush'])
    restoredscene['story']['encounterRevision'] = oldscene['story']['encounterRevision']
    restored['nodes'] = [copy.deepcopy(next(n for n in old['nodes'] if n['id'] == NODE))
                         if n['id'] == NODE else n for n in restored['nodes']]
    restored['scene'] = copy.deepcopy(old['scene'])
    assert restored == old, 'unrelated episode change'
    return after

if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:3])
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(revise(json.loads(src.read_text())), ensure_ascii=False, indent=2) + '\n')
    print(dst)

#!/usr/bin/env python3
"""Guarded first-meadow patch: preserve the episode and validate both role branches."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('meadow', ROOT / 'scripts/esteros-toy-meadow.py')
meadow = importlib.util.module_from_spec(spec)
spec.loader.exec_module(meadow)


def fixture():
    roles = ['home-toy-start-knight', 'home-toy-start-wizard']
    nodes = [dict(id=id, kind='dialogue', title=id, titleUk=id, text='', textUk='',
                  slides=[], links=[], x=4100+i*250, y=44400) for i, id in enumerate(roles)]
    nodes += [
        dict(id='home-toy-role-choice', kind='choice', text='Авторский выбор', textUk='Авторський вибір',
             links=[dict(id='take-'+role, to=id, label=role, labelUk=role) for role, id in zip(['knight', 'wizard'], roles)]),
        dict(id='home-mother-after-meal', text='Сохранить разговор.', textUk='Зберегти розмову.',
             links=[dict(id='author-link', to='home-toy-role-choice')],
             afterWorldActions=[dict(type='move', sceneId=meadow.HUT, id='child', points=[[12, 20], [60, 45]])]),
        dict(id='unrelated', title='Authored', text='Keep every word.', textUk='Зберегти кожне слово.',
             slides=[dict(text='Another page.', textUk='Ще сторінка.', speaker=meadow.MOTHER)],
             resolveEvent=dict(id='earned-day', direction=1), afterEffect='quest-done',
             items=[dict(id='food', count=2)], links=[dict(id='stay', to='unrelated')])
    ]
    return dict(projectId=meadow.PROJECT, exchangeId='read-current', snapshotId='fresh-snapshot', ok=True,
                episode=dict(title='Author', titleUk='Автор', entryId='unrelated', nodes=nodes,
                    scenes=[dict(id=meadow.HUT, scene=dict(tokens=[dict(id='mother', x=72, y=34)],
                        story=dict(cameraZoom=1.4, firstVisitDialogueId='unrelated'))),
                        dict(id='other-scene', scene=dict(audio=['author-ambience'], grid=False))],
                    speakers={meadow.THINK: dict(name='Thoughts', emotions=dict(weary=dict(portrait='child.png'))),
                              meadow.MOTHER: dict(name='Mother', emotions=dict(speaking=dict(portrait='mother.png'))),
                              'another': dict(name='Keep')},
                    minigames=dict(strawStory=dict(enabled=True, entryNodeId='home-mother-after-meal',
                        choiceNodeId='home-toy-role-choice', knightNodeId=roles[0], wizardNodeId=roles[1],
                        authorFutureSetting=dict(retain=True)), familyMeal=dict(enabled=True, totalShares=6)),
                    player=dict(inventory=[dict(id='food', count=3)], health=7),
                    presentation=dict(esterosResolve=dict(initialHope=3, enabled=True)),
                    quests=[dict(id='dinner', text='Keep quest', textUk='Зберегти завдання', active=True)],
                    customAuthorMetadata=dict(retain=['all', 'fields'])))


def verify(exchange):
    before = copy.deepcopy(exchange)
    after = meadow.patch_exchange(exchange)
    assert before == exchange, 'source mutation'
    assert {k: v for k, v in before.items() if k != 'episode'} == {
        k: v for k, v in after.items() if k != 'episode'}, 'fresh-exchange identity changed'
    a, b = before['episode'], after['episode']
    assert {k: v for k, v in a.items() if k not in ['nodes', 'speakers', 'minigames']} == {
        k: v for k, v in b.items() if k not in ['nodes', 'speakers', 'minigames']}, 'scenes, quests, inventory or day presentation changed'
    assert {k: v for k, v in a['minigames'].items() if k != 'strawStory'} == {
        k: v for k, v in b['minigames'].items() if k != 'strawStory'}
    cfg = b['minigames']['strawStory']
    for key, value in a['minigames']['strawStory'].items():
        assert cfg[key] == value, 'authored setting changed: ' + key
    for key, value in a['speakers'].items():
        assert b['speakers'][key] == value, 'existing speaker changed: ' + key
    assert len(b['speakers']) == len(a['speakers']) + 2
    original = {n['id']: n for n in a['nodes']}
    updated = {n['id']: n for n in b['nodes']}
    assert len(updated) == len(b['nodes']), 'duplicate node id'
    role_ids = {cfg['knightNodeId'], cfg['wizardNodeId']}
    for id, old in original.items():
        if id in role_ids:
            assert (old.get('x'), old.get('y')) == (updated[id].get('x'), updated[id].get('y'))
        else:
            assert old == updated[id], 'unrelated node changed: ' + id
    assert set(cfg['completionNodeIds']) == {'all', 'some', 'none', 'overrun', 'unfinished'}
    for role in ['knight', 'wizard']:
        intro = updated[cfg[role+'NodeId']]
        assert intro['links'][0]['to'] == cfg[role+'BoardNodeId']
        assert cfg[role+'BoardNodeId'] in updated
        assert len(intro['slides']) == 2, 'household prelude must stay brief'
        assert all(page['speaker'] in {meadow.THINK, meadow.MOTHER} for page in [intro]+intro['slides']), 'figurines speak before the board opens'
    assert 'Мама выбирает фигурку с чёрной короной' in updated[cfg['knightNodeId']]['text']
    assert 'Мама придвигает к себе рыцаря' in updated[cfg['wizardNodeId']]['text']
    authored = [n for n in b['nodes'] if n['id'] not in original or n['id'] in role_ids]
    for n in authored:
        assert n['title'] and n['titleUk'] and n['editorSceneId'] == meadow.HUT
        assert n.get('toyDialogue') and n.get('toyMeadowVersion') == 1
        for page in [n]+n.get('slides', []):
            assert isinstance(page.get('text'), str) and isinstance(page.get('textUk'), str)
            assert bool(page['text']) == bool(page['textUk']), 'one-sided locale'
            speaker = b['speakers'].get(page['speaker'])
            assert speaker and page['emotion'] in speaker.get('emotions', {}), 'unknown portrait emotion'
            for key in ['resolveEvent', 'afterEffect', 'beforeEffect', 'afterWorldActions', 'beforeWorldActions', 'items']:
                assert not page.get(key), 'unexpected reward or world mutation: '+key
        for link in n.get('links', []):
            assert link['to'] in updated and link['label'] and link['labelUk']
    assert meadow.patch_exchange(after) == after, 'idempotence'
    return after


class MeadowPatchTest(unittest.TestCase):
    def test_preservation_role_handoff_and_bilingual_dialogue(self):
        verify(fixture())

    def test_exchange_must_be_fresh_and_from_esteros(self):
        for key, value in [('projectId', 'elsewhere'), ('snapshotId', ''), ('exchangeId', '')]:
            data = fixture(); data[key] = value
            with self.assertRaises(ValueError): meadow.patch_exchange(data)

    def test_authored_text_links_and_effects_on_role_entry_are_not_discarded(self):
        for key, value in [('textUk', 'Моя нова репліка.'), ('slides', [dict(text='Author')]),
                           ('links', [dict(to='unrelated')]),
                           ('afterWorldActions', [dict(type='move', id='mother', points=[[1, 2], [3, 4]])])]:
            data = fixture(); data['episode']['nodes'][0][key] = value; before = copy.deepcopy(data)
            with self.subTest(key=key):
                with self.assertRaises(ValueError): meadow.patch_exchange(data)
                self.assertEqual(data, before)

    def test_newer_authored_game_config_is_not_reset(self):
        for key, value in [('firstStage', 'village'), ('rulesVersion', 2), ('knightBoardNodeId', 'author-board'),
                           ('completionNodeIds', dict(all='author-result'))]:
            data = fixture(); data['episode']['minigames']['strawStory'][key] = value
            with self.subTest(key=key):
                with self.assertRaises(ValueError): meadow.patch_exchange(data)

    def test_authored_speaker_or_revised_installed_page_is_not_overwritten(self):
        data = fixture(); data['episode']['speakers'][meadow.KNIGHT] = dict(name='Author knight')
        with self.assertRaises(ValueError): meadow.patch_exchange(data)
        data = meadow.patch_exchange(fixture())
        next(n for n in data['episode']['nodes'] if n['id']=='home-toy-meadow-after-some')['textUk'] = 'Авторська зміна.'
        with self.assertRaises(ValueError): meadow.patch_exchange(data)

    def test_missing_existing_portrait_emotion_is_rejected(self):
        for speaker, emotion in [(meadow.THINK, 'weary'), (meadow.MOTHER, 'speaking')]:
            data = fixture(); del data['episode']['speakers'][speaker]['emotions'][emotion]
            with self.assertRaises(ValueError): meadow.patch_exchange(data)

    def test_duplicate_ids_and_missing_existing_gate_are_rejected(self):
        data = fixture(); data['episode']['nodes'].append(copy.deepcopy(data['episode']['nodes'][0]))
        with self.assertRaises(ValueError): meadow.patch_exchange(data)
        data = fixture(); data['episode']['minigames']['strawStory']['enabled'] = False
        with self.assertRaises(ValueError): meadow.patch_exchange(data)


if __name__ == '__main__':
    if len(sys.argv) > 1 and not sys.argv[1].startswith('-'):
        source = Path(sys.argv.pop(1))
        verify(json.loads(source.read_text()))
        print('PASS fresh episode: unrelated nodes, scenes, quests, inventory and day balance preserved; both roles and bilingual pages valid')
    unittest.main()

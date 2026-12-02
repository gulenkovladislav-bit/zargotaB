#!/usr/bin/env python3
"""Pure checks for the scoped dinner -> mother -> toy-role story patch."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('bridge', ROOT / 'scripts/esteros-toy-stage-bridge.py')
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


def fixture():
    completions = {str(i): 'dinner-' + str(i) for i in range(8)}
    base = dict(text='Keep author text', textUk='Зберегти авторський текст', slides=[], links=[])
    nodes = [dict(copy.deepcopy(base), id=id, afterEffect='home-meal-finished')
             for id in [*completions.values(), 'home-meal-set-bedside', 'home-meal-empty-bedside']]
    nodes += [dict(copy.deepcopy(base), id=bridge.ENTRY),
              dict(copy.deepcopy(base), id='home-mother', repeatRoutes=[
                  dict(requires='home-meal-finished', to=bridge.ENTRY)]),
              dict(copy.deepcopy(base), id='unrelated', customAuthorData=['keep'])]
    return dict(projectId=bridge.PROJECT, exchangeId='keep-exchange', snapshotId='keep-snapshot',
                episode=dict(nodes=nodes, scenes=[dict(id=bridge.HUT, scene=dict(
                    tokens=[dict(id='mother', x=72, y=30)], story=dict(cameraZoom=1.4)))],
                speakers={id: dict(emotions={emotion: {} for emotion in
                          ['weary', 'worried', 'sad', 'speaking', 'speaking-calm', 'smile']})
                          for id in [bridge.THINK, bridge.SAY, bridge.MOTHER]},
                minigames=dict(familyMeal=dict(enabled=True, completionNodeIds=completions,
                    emptyCompletionNodeId='home-meal-empty-bedside'), otherGame=dict(enabled=True)),
                presentation=dict(esterosResolve=dict(enabled=True, initialHope=3)),
                quests=[dict(id='existing-quest', trigger='unchanged')]))


def verify(exchange):
    before = copy.deepcopy(exchange)
    result = bridge.patch_exchange(exchange)
    assert exchange == before, 'patch must not mutate its source'
    assert {k: v for k, v in result.items() if k != 'episode'} == {
        k: v for k, v in before.items() if k != 'episode'}, 'exchange identity is preserved'
    a, b = before['episode'], result['episode']
    assert {k: v for k, v in a.items() if k not in ['nodes', 'minigames']} == {
        k: v for k, v in b.items() if k not in ['nodes', 'minigames']}
    assert {k: v for k, v in b['minigames'].items() if k != 'strawStory'} == {
        k: v for k, v in a['minigames'].items() if k != 'strawStory'}
    endpoints = set(a['minigames']['familyMeal']['completionNodeIds'].values())
    endpoints.update(['home-meal-set-bedside', a['minigames']['familyMeal']['emptyCompletionNodeId']])
    changed_ids = endpoints | {bridge.ENTRY}
    by_id = {n['id']: n for n in b['nodes']}
    for n in a['nodes']:
        if n['id'] in changed_ids:
            assert {k: v for k, v in n.items() if k != 'links'} == {
                k: v for k, v in by_id[n['id']].items() if k != 'links'}, n['id']
        else:
            assert n == by_id[n['id']], 'unrelated or authored node changed: ' + n['id']
    assert len(b['nodes']) == len(a['nodes']) + 4
    for id in endpoints:
        assert by_id[id]['links'][0]['to'] == bridge.ENTRY
    assert by_id[bridge.ENTRY]['links'][0]['to'] == bridge.INVITATION
    assert by_id[bridge.INVITATION]['links'][0]['to'] == bridge.CHOICE
    assert {l['to'] for l in by_id[bridge.CHOICE]['links']} == {bridge.KNIGHT, bridge.WIZARD}
    for node in bridge.new_nodes():
        for link in node['links']:
            assert link['to'] in by_id, 'dangling new destination'
            assert link['label'] and link['labelUk']
        for page in [node] + node['slides']:
            assert isinstance(page['text'], str) and isinstance(page['textUk'], str)
            assert len(page['text']) < 190 and len(page['textUk']) < 190
            assert 'resolveEvent' not in page
            assert not page.get('afterEffect') and not page.get('afterWorldActions')
    assert bridge.patch_exchange(result) == result, 'repeat installation must be idempotent'
    return result


class BridgeTest(unittest.TestCase):
    def test_all_dinner_outcomes_and_preservation(self):
        verify(fixture())

    def test_foreign_episode_rejected(self):
        data = fixture()
        data['projectId'] = 'another-project'
        with self.assertRaises(ValueError):
            bridge.patch_exchange(data)

    def test_existing_authored_continuation_is_not_overwritten(self):
        data = fixture()
        data['episode']['nodes'][0]['links'] = [dict(id='author', to='unrelated')]
        original = copy.deepcopy(data)
        with self.assertRaises(ValueError):
            bridge.patch_exchange(data)
        self.assertEqual(data, original)

    def test_later_authored_dialogue_is_not_overwritten(self):
        data = bridge.patch_exchange(fixture())
        next(n for n in data['episode']['nodes'] if n['id'] == bridge.INVITATION)['textUk'] = 'Нова авторська репліка.'
        with self.assertRaises(ValueError):
            bridge.patch_exchange(data)

    def test_missing_portrait_emotion_rejected(self):
        data = fixture()
        del data['episode']['speakers'][bridge.MOTHER]['emotions']['smile']
        with self.assertRaises(ValueError):
            bridge.patch_exchange(data)


if __name__ == '__main__':
    if len(sys.argv) > 1 and not sys.argv[1].startswith('-'):
        path = Path(sys.argv.pop(1))
        verify(json.loads(path.read_text()))
        print('PASS fresh episode: all ten dinner endpoints, bilingual pages, source preservation, idempotence')
    unittest.main()

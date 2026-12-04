#!/usr/bin/env python3
"""Scoped episode-data checks, not a full-day playthrough."""
import copy
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('evening', ROOT / 'scripts/esteros-evening-finale.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
SOURCE = Path(sys.argv.pop(1)) if len(sys.argv) > 1 and sys.argv[1].endswith('.json') else ROOT / 'output/esteros-evening-finale/before.exchange.json'


class EveningDinner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = json.loads(SOURCE.read_text())['episode']
        cls.after = copy.deepcopy(cls.before)
        builder.install(cls.after)
        cls.old_nodes = {n['id']: n for n in cls.before['nodes']}
        cls.nodes = {n['id']: n for n in cls.after['nodes']}
        cls.changed = {id: n for id, n in cls.nodes.items() if n != cls.old_nodes.get(id)}
        cls.hut = next(s['scene'] for s in cls.after['scenes'] if s['id'] == builder.HUT)

    def test_idempotent_and_no_duplicate_ids(self):
        second = copy.deepcopy(self.after)
        builder.install(second)
        self.assertEqual(self.after, second)
        self.assertEqual(len(self.nodes), len(self.after['nodes']))

    def test_no_future_game_or_new_resolve(self):
        self.assertNotIn('familyToys', self.after['minigames'])
        self.assertFalse(any(id.startswith('home-toys-') for id in self.nodes))
        q = next(q for q in self.after['quests'] if q['id'] == 'home-family-meal')
        self.assertNotIn('nextId', q)
        for n in self.changed.values():
            self.assertNotIn('complete', n)
            text = json.dumps(n)
            self.assertNotIn('resolveEvent', text)
            self.assertNotIn('giveItem', text)

    def test_author_meal_pages_and_yards_unchanged(self):
        for key in ['text', 'textUk', 'speaker', 'emotion', 'slides']:
            self.assertEqual(self.old_nodes['home-meal'][key], self.nodes['home-meal'][key])
        for old, new in zip(self.before['scenes'], self.after['scenes']):
            if old['id'] != builder.HUT:
                self.assertEqual(old, new, old['id'])
                continue
            expected = copy.deepcopy(old)
            meal = next(t for t in expected['scene']['tokens'] if t['id'] == 'home-meal')
            actual = next(t for t in new['scene']['tokens'] if t['id'] == 'home-meal')
            for k in ['hideAfterInteraction', 'keepInteractionMarker', 'markerUntilFlag', 'interactionRadiusScale', 'approachPath']:
                meal[k] = actual[k]
            self.assertEqual(expected, new)

    def test_non_home_nodes_unchanged(self):
        for id, n in self.old_nodes.items():
            if not id.startswith('home-'):
                self.assertEqual(n, self.nodes[id], id)

    def test_bilingual_pages_existing_portraits_and_references(self):
        for id, n in self.changed.items():
            self.assertTrue(n.get('title') and n.get('titleUk'), id)
            for p in [n] + n.get('slides', []):
                self.assertTrue(p.get('text') and p.get('textUk'), id)
                speaker = self.after['speakers'][p['speaker']]
                self.assertIn(p['emotion'], speaker.get('emotions', {}), id)
            for l in n.get('links', []):
                self.assertIn(l['to'], self.nodes, id)
                self.assertTrue(l.get('label') and l.get('labelUk'), id)
            for r in n.get('repeatRoutes', []):
                self.assertIn(r['to'], self.nodes, id)

    def test_cooked_and_empty_paths_and_allocation_prose(self):
        meal = self.after['minigames']['familyMeal']
        self.assertEqual(self.nodes['home-meal']['links'][0]['to'], meal['cookingEntryNodeId'])
        for key in ['cookingEntryNodeId', 'cookingNodeId', 'cookingRootsNodeId', 'emptyNodeId']:
            self.assertIn(meal[key], self.nodes)
        roots = json.dumps(self.nodes[self.nodes[meal['cookingRootsNodeId']]['links'][0]['to']], ensure_ascii=False)
        no_roots = json.dumps(self.nodes[self.nodes[meal['cookingNodeId']]['links'][0]['to']], ensure_ascii=False)
        self.assertIn('Корни он кладёт целиком', roots)
        self.assertNotIn('Корни он кладёт целиком', no_roots)
        for key, id in meal['successNodeIds'].items():
            text = json.dumps(self.nodes[id], ensure_ascii=False)
            self.assertEqual('Беру мамину миску' in text, key.startswith('motherFed'), key)
            self.assertEqual('Пробую свою порцию' in text, 'SelfFed' in key, key)
            self.assertEqual('Ест маленькими ложками' in text, key.endswith('FatherFed'), key)
            self.assertNotIn('afterEffect', self.nodes[id])
            completion = self.nodes[meal['completionNodeIds'][key]]
            self.assertEqual(self.nodes[id]['links'][0]['to'], completion['id'])
            self.assertEqual(completion['afterEffect'], 'home-meal-finished')
            self.assertEqual(completion['beforeWorldActions'][0]['id'], self.after['heroTokenId'])
        self.assertNotIn('afterEffect', self.nodes['home-meal-empty-done'])
        self.assertEqual(self.nodes[meal['emptyCompletionNodeId']]['afterEffect'], 'home-meal-finished')

    def test_paths_avoid_existing_furniture(self):
        # Existing hut obstacles are rectangles. Sample the full path, not merely endpoints.
        blocks = [z['points'] for z in self.hut['story']['zones'] if z.get('blocked')]
        def check_path(points):
            for a, b in zip(points, points[1:]):
                for step in range(201):
                    p = [a[i] + (b[i] - a[i]) * step / 200 for i in [0, 1]]
                    for polygon in blocks:
                        xs, ys = list(zip(*polygon))
                        self.assertFalse(min(xs) <= p[0] <= max(xs) and min(ys) <= p[1] <= max(ys), (a, b, p))
        check_path([[43, 51], [44, 36], [23, 34]])
        check_path([[23, 34], [44, 36], [43, 51]])
        for start in [[36, 61], [43, 57], [50, 79]]:
            check_path([start, [46, 61], [58, 52], [68, 42]])
        check_path([[23, 34], [44, 36], [46, 61], [36, 61]])
        meal = next(t for t in self.hut['tokens'] if t['id'] == 'home-meal')
        check_path([[23, 34]] + meal['approachPath'])

    def test_cancel_resume_and_after_dinner_routes(self):
        token = next(t for t in self.hut['tokens'] if t['id'] == 'home-meal')
        self.assertFalse(token['hideAfterInteraction'])
        self.assertTrue(token['keepInteractionMarker'])
        for id in ['home-mother', 'home-mother-repeat', 'home-mother-informed', 'home-mother-after-stove']:
            self.assertEqual(self.nodes[id]['repeatRoutes'][0], dict(requires='home-meal-finished', to='home-mother-after-meal'))
        for id in ['home-meal-cook-ready', 'home-meal-cook-roots']:
            self.assertEqual(self.nodes[id]['repeatRoutes'][0]['to'], 'home-meal-cook-waiting')
        self.assertTrue(all(r['to'] == 'home-meal-cook' for r in self.nodes['home-meal']['repeatRoutes']))
        for id in ['home-meal-repeat', 'home-meal-empty-repeat']:
            self.assertNotIn('afterEffect', self.nodes[id])

    def test_skip_pages_cannot_skip_required_world_actions(self):
        for n in self.changed.values():
            for p in [n] + n.get('slides', []):
                self.assertFalse(p.get('afterPageActions'), n['id'])
        meal = self.after['minigames']['familyMeal']
        def skip_nodes(start, stop):
            # S skips text pages, but finishing a node still runs its world actions.
            trace, id, seen = [], start, set()
            while id != stop:
                self.assertNotIn(id, seen)
                seen.add(id)
                n = self.nodes[id]
                trace.extend(n.get('beforeWorldActions', []))
                trace.extend(n.get('afterWorldActions', []))
                self.assertEqual(len(n['links']), 1, id)
                id = n['links'][0]['to']
            return trace
        for start in [meal['cookingNodeId'], meal['cookingRootsNodeId']]:
            trace = skip_nodes(start, meal['startNodeId'])
            self.assertEqual([(a['id'], a['points'][-1]) for a in trace],
                             [('home-father', [23, 34]), ('home-father', [43, 51])])
        q = next(q for q in self.after['quests'] if q['id'] == 'home-family-meal')
        final_ids = set(q['dialogueIds'])
        self.assertFalse(final_ids.intersection(meal['successNodeIds'].values()))
        self.assertFalse(final_ids.intersection(['home-meal-empty-done', 'home-meal-repeat', 'home-meal-empty-repeat']))
        for id in final_ids:
            n = self.nodes[id]
            self.assertEqual(n['beforeWorldActions'][0]['points'][-1], [68, 42])
            self.assertEqual(n['afterEffect'], meal['completionFlag'])


if __name__ == '__main__':
    unittest.main()

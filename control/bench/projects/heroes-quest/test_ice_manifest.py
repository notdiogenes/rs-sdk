"""Check the generated ice-kit fixtures against the ordered supply declarations."""
from pathlib import Path
import json
import sys
import unittest
from unittest.mock import Mock, patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter
    from suite import plan
finally:
    sys.path.pop(0)


class IceManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.adapter = load_adapter(PROJECT / 'adapter.py')

    def test_isolated_sources_match_the_declared_item_and_order(self):
        rows = plan(self.suite, 'ice-kit', 123)
        targets = {row['id']: row for row in rows if 'supplyTarget' in row}
        self.assertEqual(len(targets), sum('supplyTarget' in row for row in rows))
        for item in self.suite['itemFallbacks']:
            if item['cohort'] != 'ice-kit':
                continue
            earlier = []
            for source in item['sources']:
                with self.subTest(case=source['case']):
                    row = targets.pop(source['case'])
                    fixture = row['fixture']
                    self.assertEqual(row['supplyTarget'], dict(id=item['itemId'],
                                     count=item['count'], source=source['id']))
                    self.assertEqual(fixture['itemId'], item['itemId'])
                    self.assertEqual(fixture['source'], source['id'])
                    self.assertEqual(fixture['force'], source['id'])
                    self.assertTrue(fixture['disableEarlier'])
                    self.assertFalse(fixture['unproven'])
                    if fixture['group'] == 'tool':
                        self.assertEqual(fixture['earlier'], earlier)
                earlier.append(source['id'])
        self.assertFalse(targets)

    def test_binding_coin_options_preserves_the_replay_seeds(self):
        original = json.loads((PROJECT / 'suite.json').read_text())
        coin_ids = set()
        for case in original['cohorts']['ice-kit']['cases']:
            fixture = case.get('fixture', {})
            if fixture.get('group') == 'coins':
                del fixture['pickaxeOptions']
                coin_ids.add(case['id'])
        self.assertEqual(len(coin_ids), 16)
        before = plan(original, 'ice-kit', 151090084698025)
        after = plan(self.suite, 'ice-kit', 151090084698025)
        self.assertEqual([(c['id'], c['seed']) for c in before], [(c['id'], c['seed']) for c in after])
        self.assertEqual({a['id'] for a, b in zip(before, after) if a != b}, coin_ids)

    def test_coin_probe_uses_the_routes_recorded_in_its_fixture(self):
        bench = self.adapter.ice_bench
        expected = bench.pickaxe_cases.pickaxe_for_bob(self.suite)
        coins = [row for row in plan(self.suite, 'ice-kit', 123) if row['fixture']['group'] == 'coins']
        self.assertTrue(coins)
        for row in coins:
            self.assertEqual(row['fixture']['pickaxeOptions'], expected, row['id'])

        # A different route inventory must regenerate the options, even from an existing fixture.
        changed = json.loads((PROJECT / 'suite.json').read_text())
        bronze = next(r for r in changed['itemFallbacks'] if r['cohort'] == 'ice-kit' and r['itemId'] == 1265)
        bronze['sources'] = [s for s in bronze['sources'] if s['id'] != 'bank']
        updated = bench.pickaxe_cases.pickaxe_for_bob(changed)
        self.assertNotEqual(updated, expected)
        generated = {c['id']: c['fixture'] for c in bench.meal_cases.meal_cases(changed)}
        for row in coins:
            self.assertEqual(generated[row['id']]['pickaxeOptions'], updated, row['id'])

        # Stop at dispatch, before a world or controller is launched.
        row = next(c for c in coins if c['id'] == 'i995-inventory')
        case = dict(row, fixture=generated[row['id']])
        data = bench.seed(case)
        before = dict(tile=[data['position'][k] for k in ('x', 'z', 'level')], worn=[])
        initial = dict(inventory=data['inventory'] + [dict(id=995, count=data['coins'])])
        game = Mock()
        game.start_script.side_effect = StopIteration
        with patch.object(bench, 'inspect', return_value=before), self.assertRaises(StopIteration):
            bench.exercise(game, case, initial)
        launch = game.start_script.call_args.kwargs
        self.assertEqual(json.loads(launch['env']['RS_HEROES_PICKAXE_OPTIONS']), updated)
        self.assertIn(PROJECT / 'pickaxe-probe.ts', launch['preload'])

    def test_each_starting_save_matches_the_entry_stage(self):
        for cohort, stage in [('ice-kit', 1), ('accept--ice-kit', 0)]:
            for row in plan(self.suite, cohort, 123):
                with self.subTest(cohort=cohort, case=row['id']):
                    config = self.adapter.seed_config(row)
                    self.assertEqual(config['varps'].get(188, 0), stage)

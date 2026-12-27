"""Check the primary Death Plateau planner against each isolated fallback fixture."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'script-project'))
from main import load_adapter
from suite import load_suite, plan

PROJECT = load_suite(HERE / 'suite.json')
ADAPTER = load_adapter(HERE / 'adapter.py')


def selected(name):
    return plan(PROJECT, 'supplies', 228, only=name)


class PrimarySupplyPlan(unittest.TestCase):
    def test_targets_and_variants(self):
        expected = {
            'bank-trout': (333, 10, 'bank'), 'bank-iron': (2351, 1, 'bank'), 'bank-bread': (2309, 10, 'bank'),
            'raw-cook': (333, 10, 'raw-cook'), 'catch': (333, 10, 'catch'), 'smelt': (2351, 1, 'smelt'),
            'bread-shop': (2309, 10, 'baker'), 'rod-shop': (309, 1, 'rod-shop'), 'feathers': (314, 3, 'feathers')
        }
        sources = [s['case'] for item in PROJECT['itemFallbacks'] if item['cohort'] == 'supplies'
                   for s in item['sources'] if 'case' in s]
        self.assertCountEqual(sources, expected.keys())
        for name, (item, count, source) in expected.items():
            cases = selected(name)
            levels = ['ready', 'train'] if name in ('raw-cook', 'catch') else [None]
            self.assertCountEqual([case['values'].get('training') for case in cases], levels)
            for case in cases:
                self.assertEqual(case['supplyTarget'], dict(id=item, count=count, source=source))
                config = ADAPTER.seed_config(case)
                self.assertEqual(config['varps'], {314: 10, 315: 1, 316: 100 << 9})
                self.assertLess(ADAPTER.dt.counts(config['inventory'])[item], count)
                self.assertEqual(ADAPTER.dt.counts(config['bank'])[item], int(source == 'bank'))

    def test_controller_matches_isolated_seed_and_checks(self):
        probes = {'raw-cook': 'cook', 'catch': 'fish', 'training-stocked': 'clean'}
        for name in ('smelt', 'bread-shop', 'feathers', 'rod-shop', *probes):
            for case in selected(name):
                train = name == 'training-stocked' or case['values'].get('training') == 'train'
                group, isolated = ('training', probes[name]) if train else ('supply', name)
                original = load_suite(HERE / group / 'suite.json')
                probe, = plan(original, 'supplies', 228, only=isolated)
                adapter, variant = ADAPTER.supply_variant(case)
                self.assertIs(adapter, ADAPTER.training if train else ADAPTER.supplies)
                self.assertEqual(variant['fixture'], probe['fixture'])
                self.assertEqual(ADAPTER.seed_config(case), adapter.seed_config(probe))
                self.assertIn('handoff', case['checks'])
                if name in probes:
                    self.assertIn('training', case['checks'])
                self.assertEqual(case['reloadChecks'], probe['reloadChecks'])

    def test_training_variants_do_not_share_a_claim(self):
        for case in selected('catch'):
            provider, fixture = ADAPTER.supply_variant(case)
            trained = case['values']['training'] == 'train'
            stub = {'checks': {'training': {'provider': 'Fishing'}} if trained else {}}
            initial = {'skills': [dict(name=name, baseLevel=99, experience=1000000)
                                  for name in ('Fishing', 'Cooking')]}
            with patch.object(provider, 'exercise', return_value=stub) as run, \
                    patch.object(ADAPTER.dt, 'events', return_value=[]) as events:
                actual = ADAPTER.exercise(None, case, initial)['checks']['training']
                run.assert_called_once_with(None, fixture, initial)
                if trained:
                    self.assertEqual(actual, {'provider': 'Fishing'})
                else:
                    self.assertTrue(actual['skipped'])
                    events.return_value = [dict(name='production-prerequisite')]
                    with self.assertRaisesRegex(ValueError, 'unexpectedly required training'):
                        ADAPTER.exercise(None, case, initial)

    def test_primary_scopes_cover_both_observers(self):
        for path in ('supply/adapter.py', 'supply/boundary.mjs', 'training/adapter.py', 'training/boundary.mjs'):
            self.assertIn(path, PROJECT['adapterFiles'])
            self.assertIn(path, PROJECT['dependencyScopes']['stages']['supplies'])
        self.assertIn('control/tasks/supply-freshness.ts', PROJECT['checksumFiles'])

    def test_training_only_at_supplies_and_correct_source(self):
        case = next(c for c in selected('catch') if c['values']['training'] == 'train')
        with self.assertRaisesRegex(ValueError, 'supplies boundary'):
            ADAPTER.seed_config(dict(case, steps=['supplies', 'path']))
        with self.assertRaisesRegex(ValueError, 'trout source'):
            ADAPTER.seed_config(dict(case, supplyTarget=dict(case['supplyTarget'], source='raw-cook')))

    def test_open_coverage_prevents_unfiltered_gate(self):
        if any(v is None for v in PROJECT['cohorts']['supplies']['coverage'].values()):
            with self.assertRaisesRegex(ValueError, 'unresolved applicability'):
                plan(PROJECT, 'supplies', 228)


if __name__ == '__main__':
    unittest.main()

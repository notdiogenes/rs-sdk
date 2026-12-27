"""Verify the six primary capacity registrations against the exercised fixtures."""
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
ROOT = HERE / 'projects/death-plateau'
sys.path.insert(0, str(HERE / 'script-project'))
import main
import scopes
import suite


class DeathPlateauCapacity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = suite.load_suite(ROOT / 'suite.json')
        cls.adapter = main.load_adapter(ROOT / 'adapter.py')

    def primary(self, step, name, origin, receipt):
        row, = suite.plan(self.spec, step, 228, only='capacity-' + name)
        source, = suite.plan(suite.load_suite(ROOT / origin / 'suite.json'), step, 228, only=name)
        self.assertEqual(row, dict(source, id='capacity-' + name, fixture=dict(source['fixture'], capacity=True)))
        self.assertEqual(receipt['case'], source)
        main.verify_outcome(receipt['observation'], row)
        main.checks(receipt['reloadChecks'], row['reloadChecks'], 'reload')
        config = self.adapter.seed_config(row)
        self.assertEqual(receipt['initial']['inventory'], self.counts(config['inventory']))
        # Historical diagnostics isolated capacity. Current starts must also
        # preserve Harold's purse before the wager or its settled result after.
        prior = 'supplies' if step == 'supplies' else 'equipment'
        evidence = ROOT / f'evidence/{prior}/228-stocked-start/quest-state.json'
        saved = json.loads(evidence.read_text())['checkpoint']['varps']
        self.assertEqual(config['varps'][316], saved['316'])
        return row

    def counts(self, items):
        return {str(k): v for k, v in self.adapter.dt.counts(items).items()}

    def test_exact_supply_boundaries_and_block(self):
        for name, free, release in [('full', 0, [440, 1519, 1511, 556]), ('one-short', 3, [556]),
                                    ('exact', 4, []), ('one-extra', 5, []), ('protected', 0, [])]:
            with self.subTest(case=name):
                receipt = json.loads((ROOT / f'capacity/evidence/{name}.json').read_text())
                row = self.primary('supplies', name, 'capacity', receipt)
                self.assertIs(self.adapter.capacity_adapter(row), self.adapter.supply_capacity)
                self.assertEqual(28 - len(self.adapter.seed_config(row)['inventory']), free)
                stores, released = self.adapter.supply_capacity.expected(row)
                self.assertEqual([i['id'] for i in released], release)
                self.assertEqual(stores[2][556], 57 if release else 7)
                for key, store in zip(('inventory', 'equipment', 'bank'), stores):
                    self.assertEqual(receipt['reloadChecks']['saved-checkpoint'][key],
                                     {str(k): v for k, v in store.items()})
                if name == 'protected':
                    self.assertEqual(row['outcome'], 'block')
                    self.assertEqual(receipt['audit']['failures'][0]['message'], row['reason'])
                    self.assertFalse(receipt['observation']['checks']['capacity']['deposits'])

    def test_full_report_two_invocations_and_two_saves(self):
        receipt = json.loads((ROOT / 'capacity/report/evidence/full-report/receipt.json').read_text())
        row = self.primary('report', 'full-report', 'capacity/report', receipt)
        self.assertIs(self.adapter.capacity_adapter(row), self.adapter.report_capacity)
        self.assertEqual(len(self.adapter.seed_config(row)['inventory']), 28)
        self.assertEqual(receipt['scriptExits'], [0, 0])
        self.assertEqual(receipt['actionsByInvocation'][1], [])
        first = receipt['observation']['checks']['first-save']
        second = receipt['reloadChecks']['saved-checkpoint']
        for key in ('inventory', 'equipment', 'bank', 'tile', 'attack', 'points'):
            self.assertEqual(first[key], second[key])
        self.assertEqual(second['inventory'].get('3097'), 1)
        self.assertFalse({'3102', '3104'} & second['inventory'].keys())
        self.assertEqual(second['points'], 1)

    def test_replacements_keep_wager_and_only_the_other_document_flag(self):
        evidence = ROOT / 'evidence/equipment/228-stocked-start/quest-state.json'
        saved = json.loads(evidence.read_text())['checkpoint']['varps']
        for name, bit, missing in [('replace-map', 27, 3104), ('replace-combination', 26, 3102)]:
            with self.subTest(case=name):
                row, = suite.plan(self.spec, 'report', 228, only=name)
                config = self.adapter.seed_config(row)
                self.assertEqual(config['varps'], {314: saved['314'], 315: saved['315'],
                                                   316: saved['316'] | (1 << bit)})
                self.assertEqual(row['supplyTarget']['id'], missing)
                self.assertEqual(config['inventory'], [])
                self.assertEqual(config['bank'], [])

    def test_scope_inputs_and_original_cases(self):
        declared = scopes.checked_paths(ROOT, self.spec['adapterFiles'])
        for stage, files in [('supplies', ['capacity/adapter.py', 'capacity/boundary.mjs', 'boundary.mjs']),
                             ('report', ['capacity/report/adapter.py'])]:
            self.assertTrue(set(files) <= set(self.spec['dependencyScopes']['stages'][stage]) <= declared.keys())
            for case in self.spec['cohorts'][stage]['cases']:
                if not case['id'].startswith('capacity-'):
                    for row in suite.plan(self.spec, stage, 228, only=case['id']):
                        self.assertIsNone(self.adapter.capacity_adapter(row))
        row, = suite.plan(self.spec, 'supplies', 228, only='capacity-full')
        with self.assertRaises(ValueError):
            self.adapter.capacity_adapter(dict(row, steps=['supplies', 'path']))


if __name__ == '__main__':
    unittest.main()

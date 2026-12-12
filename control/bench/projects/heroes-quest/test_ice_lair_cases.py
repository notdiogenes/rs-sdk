"""Check the J1 ladder plans without running an engine or controller."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
finally:
    sys.path.pop(0)

import ice_lair_cases

SOLO, PAIR = 'ice-lair', 'rockslide--ice-lair'
EAST, WEST = [2840, 3516, 0], [2837, 3517, 0]


class IceLairManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.plans = {key: plan(cls.suite, key, 123) for key in (SOLO, PAIR)}
        cls.cases = {k: {r['id']: r for r in rows} for k, rows in cls.plans.items()}

    def test_rebuild_and_handoffs(self):
        self.assertEqual(ice_lair_cases.build(deepcopy(self.suite)), self.suite)
        for key, rows in self.plans.items():
            self.assertEqual(rows, plan(self.suite, key, 123))
            self.assertEqual(len(rows), 33 if key == SOLO else 17)
            self.assertEqual(len(rows), len(self.cases[key]))
            self.assertEqual(len(rows), len({r['seed'] for r in rows}))
            self.assertEqual({r['values']['gang'] for r in rows}, {'phoenix', 'black-arm'})
            self.assertFalse(self.cases[key]['clean']['scenarios'])
            for row in rows:
                with self.subTest(cohort=key, case=row['id']):
                    self.assertEqual(row['steps'], ['ice-lair'] if key == SOLO else ['rockslide', 'ice-lair'])
                    self.assertEqual(row['reloadChecks'], ['saved-checkpoint'])
                    if row['outcome'] == 'pass':
                        self.assertEqual([c for c in row['checks'] if c.startswith('handoff-')],
                                         ['handoff-1'] if key == SOLO else ['handoff-1', 'handoff-2'])
                    if key == PAIR:
                        self.assertEqual(row['fixture']['start'], WEST)

    def test_faults_and_capacity(self):
        for key, cases in self.cases.items():
            expected = {'hidden': ['T01'], 'stale': ['R02'], 'movement': ['N01', 'N02'],
                        'zero': ['A01', 'N02'], 'rejected': ['A01'], 'late': ['Q01']}
            if key == SOLO:
                expected['restart'] = ['R01']
            actual = {r['fixture']['fault']: r['scenarios'] for r in cases.values()
                      if 'fault' in r['fixture'] and r['outcome'] == 'pass'}
            self.assertEqual(actual, expected)
            for slots in (0, 1, 2):
                row = cases[f'lair-room-{slots}']
                self.assertEqual(row['scenarios'], ['I01'])
                self.assertEqual(row['fixture']['slots'], slots)
        reverse = self.cases[SOLO]['room-zero-underground']
        self.assertEqual(reverse['fixture']['start'], [2828, 9910, 0])
        self.assertEqual(reverse['fixture']['slots'], 0)
        self.assertEqual(reverse['scenarios'], ['I01', 'N01'])

    def test_all_leg_and_wrong_branch_resumes(self):
        cases = self.cases[SOLO]
        self.assertEqual(cases['clean']['fixture']['start'], EAST)
        saved = {tuple(r['fixture']['start']): r['scenarios'] for name, r in cases.items()
                 if name.startswith('saved-')}
        ladders = [(2848, 3513), (2824, 9907), (2827, 3510), (2857, 9917), (2859, 3519)]
        expected = {(x + 1, z + (6400 if z < 6400 else -6400), 0): ['N01', 'Q01'] for x, z in ladders}
        for x, z in ((2845, 9916), (2848, 9919), (2823, 9913)):
            expected[x + 1, z, 0] = ['N01']
        self.assertEqual(saved, expected)

    def test_ranked_routes_and_isolated_recovery(self):
        for key, cases in self.cases.items():
            items = [item for item in self.suite['itemFallbacks'] if item['cohort'] == key]
            self.assertEqual(len(items), 1)
            expected = ['pack', 'worn', 'bank']
            if key == SOLO:
                expected.extend(['ground', 'teleport-bank'])
            self.assertEqual([s['id'] for s in items[0]['sources']], expected)
            for source in expected:
                row = cases['lair-' + source]
                self.assertEqual(row['supplyTarget'], dict(id=1275, count=1, source=source))
                self.assertEqual(row['fixture']['source'], source)
                self.assertEqual(row['fixture']['pick'], 1275)
                self.assertIn('I02', row['scenarios'])
            self.assertEqual(cases['lair-bank']['fixture']['start'], WEST)
        self.assertEqual(self.cases[SOLO]['lair-ground']['fixture']['start'], EAST)
        self.assertEqual(self.cases[SOLO]['lair-teleport-bank']['fixture']['start'], [2828, 9910, 0])

    def test_death_modes(self):
        for key, rows in self.plans.items():
            losses = [r for r in rows if r['fixture']['group'] == 'death']
            self.assertEqual(len(losses), 4)
            self.assertEqual({(r['fixture']['skull'], r['fixture']['banked']) for r in losses},
                             {(False, False), (False, True), (True, False), (True, True)})
            for row in losses:
                fixture = row['fixture']
                self.assertEqual(row['scenarios'], ['C01', 'I02'])
                self.assertEqual(row['outcome'], 'pass')
                self.assertEqual(fixture['deaths'], 2 if fixture['skull'] and fixture['banked'] else 1)
                self.assertEqual(fixture['start'], EAST if key == SOLO else WEST)

    def test_blocks_never_count_as_sources_or_handoffs(self):
        self.assertTrue(all(r['outcome'] == 'pass' for r in self.plans[PAIR]))
        blocked = [r for r in self.plans[SOLO] if r['outcome'] == 'block']
        self.assertEqual({r['fixture']['fault'] for r in blocked}, {'low', 'prayer', 'protected', 'no-pick'})
        for row in blocked:
            self.assertEqual(row['checks'], ['blocked'])
            self.assertNotIn('supplyTarget', row)
            self.assertTrue(row['reason'])
        self.assertIsNone(self.cases[SOLO]['lair-no-exit']['fixture']['pick'])
        self.assertEqual(self.cases[SOLO]['lair-protected']['fixture']['slots'], 0)

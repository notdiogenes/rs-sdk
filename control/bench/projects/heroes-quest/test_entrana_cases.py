"""Check the Entrana plans and their starting saves without launching a world."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import ice_bench
    import ice_gloves
finally:
    sys.path.pop(0)

import entrana_cases as manifest
from ice_death import items, pack

SOLO, PAIR, KIT = 'entrana', 'ice-gloves--entrana', 'ice-kit--entrana'
GUILD = [2904, 3510, 0]
WEST, CAVERN = [2837, 3518, 0], [2866, 9954, 0]
DECK, SHORE = [2834, 3331, 1], [2834, 3335, 0]


class EntranaManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.plans = {key: plan(cls.suite, key, 193) for key in (SOLO, PAIR, KIT)}
        cls.cases = {key: {r['id']: r for r in rows} for key, rows in cls.plans.items()}

    def test_rebuild_plans_and_handoffs(self):
        rebuilt = manifest.build(deepcopy(self.suite))
        self.assertEqual(rebuilt, self.suite)
        self.assertEqual(manifest.build(rebuilt), self.suite)
        for key, rows in self.plans.items():
            self.assertEqual(rows, plan(self.suite, key, 193))
            self.assertEqual(len(rows), {SOLO: 25, PAIR: 12, KIT: 16}[key])
            self.assertEqual(len(rows), len(self.cases[key]))
            self.assertEqual(len(rows), len({r['seed'] for r in rows}))
            self.assertEqual({r['values']['gang'] for r in rows}, {'phoenix', 'black-arm'})
            self.assertEqual([r['id'] for r in rows if not r['scenarios']], ['clean'])
            for row in rows:
                with self.subTest(cohort=key, case=row['id']):
                    self.assertEqual(row['steps'], key.split('--'))
                    self.assertEqual(row['reloadChecks'], ['saved-checkpoint'])
                    if row['outcome'] == 'block':
                        self.assertEqual(key, SOLO)
                        self.assertEqual(row['checks'], ['blocked'])
                        self.assertNotIn('supplyTarget', row)
                    else:
                        self.assertEqual([c for c in row['checks'] if c.startswith('handoff-')],
                                         ['handoff-1'] if key == SOLO else ['handoff-1', 'handoff-2'])

    def test_probes_and_applicability(self):
        for key, rows in self.plans.items():
            expected = {'plank': ['N01', 'N02'], 'target': ['T01'], 'dialog': ['D01'],
                        'zero': ['A01'], 'rejected': ['A01'], 'stale': ['R02'], 'death': ['C01', 'I02']}
            if key == SOLO:
                expected['restart'] = ['R01']
            self.assertEqual({r['fixture']['fault']: r['scenarios'] for r in rows if 'fault' in r['fixture']},
                             expected)
            applicable = {code for codes in expected.values() for code in codes} | {'Q01', 'I01'}
            self.assertEqual({code for r in rows for code in r['scenarios']}, applicable)
            coverage = self.suite['cohorts'][key]['coverage']
            self.assertEqual({code for code, status in coverage.items() if status == 'apply'}, applicable)
            self.assertEqual({code for code, status in coverage.items() if status != 'apply'},
                             {'H01', 'H02', 'V01', 'S01'} | ({'R01'} if key != SOLO else set()))

    def test_clean_entries_and_cavern_continuity(self):
        for key, rows in self.plans.items():
            for row in rows:
                with self.subTest(cohort=key, case=row['id']):
                    f = row['fixture']
                    data = manifest.seed(row)
                    self.assertEqual(f['group'], 'entrana')
                    self.assertEqual([data['position'][k] for k in ('x', 'z', 'level')], f['start'])
                    self.assertEqual(data['varps'][188], 1)
                    kit_control = key == KIT and 'supplyTarget' in row
                    self.assertEqual(data['skills']['Prayer'], 43 if kit_control else 99)
                    self.assertLessEqual(len(data['inventory']), 28)
                    self.assertEqual(len(data['equipment']), len({r['slot'] for r in data['equipment']}))
                    self.assertFalse(pack(data)[1583] or items(data['bank'])[1583])
                    if key != PAIR:
                        if row['id'] == 'clean':
                            self.assertEqual(f['start'], GUILD if key == KIT else WEST)
                            self.assertEqual(pack(data), {379: 8, 2149: 1, 1584: 1, 1265: 1, 1580: 1})
                            self.assertFalse(data['bank'] or data['equipment'])
                        continue
                    self.assertEqual(f['start'], CAVERN)
                    self.assertFalse(data['bank'] or pack(data)[1580])
                    self.assertEqual((pack(data)[1265], pack(data)[379]), (1, 8))
                    first = manifest.glove_case(row)
                    self.assertEqual(first['steps'], ['ice-gloves'])
                    self.assertEqual(first['fixture']['group'], 'gloves')
                    self.assertFalse({'fault', 'deaths', 'source'} & first['fixture'].keys())
                    if 'C01' not in row['scenarios']:
                        self.assertEqual(data, ice_gloves.seed(first))

    def test_guild_pair_reuses_ice_kit_glove_starts(self):
        self.assertEqual(manifest.KIT_START, GUILD)
        self.assertIn(['ice-kit', 'entrana'], manifest.STEPS)
        kit = {r['id']: r for r in plan(self.suite, 'ice-kit', 193)}
        variants = {'worn': 'worn', 'pack': 'carried', 'bank': 'banked'}
        for row in self.plans[KIT]:
            with self.subTest(case=row['id']):
                data = manifest.seed(row)
                self.assertEqual(row['fixture']['start'], GUILD)
                self.assertEqual(row['outcome'], 'pass')
                source = row['fixture']['source']
                self.assertEqual(tuple(items(data[k])[1580] for k in ('equipment', 'inventory', 'bank')),
                                 tuple(int(source == name) for name in ('worn', 'pack', 'bank')))
                if 'supplyTarget' in row:
                    original = kit['gloves-' + variants[source]]
                    self.assertEqual(original['fixture']['next'], 'entrana')
                    self.assertEqual(data, ice_bench.seed(original))

    def test_ranked_glove_sources(self):
        for key, rows in self.plans.items():
            route, = [item for item in self.suite['itemFallbacks'] if item['cohort'] == key]
            self.assertEqual((route['itemId'], route['count']), (1580, 1))
            expected = {SOLO: ['worn', 'pack', 'bank', 'queen-again'], PAIR: ['queen'],
                        KIT: ['worn', 'pack', 'bank']}[key]
            self.assertEqual([s['id'] for s in route['sources']], expected)
            targets = {r['id']: r for r in rows if 'supplyTarget' in r}
            for source in route['sources']:
                name = source['id']
                row = targets.pop(source['case'])
                self.assertEqual(row['fixture']['source'], name)
                self.assertEqual(row['supplyTarget'], dict(id=1580, count=1, source=name))
                self.assertEqual(row['outcome'], 'pass')
                self.assertIn('I02', row['scenarios'])
                self.assertTrue({'source-' + name, 'required-items'} <= set(row['checks']))
                data = manifest.seed(row)
                actual = tuple(items(data[k])[1580] for k in ('equipment', 'inventory', 'bank'))
                self.assertEqual(actual, {'worn': (1, 0, 0), 'pack': (0, 1, 0), 'bank': (0, 0, 1),
                                          'queen': (0, 0, 0), 'queen-again': (1, 0, 0)}[name])
                if actual[0]:
                    self.assertIn(dict(id=1580, count=1, slot=9), data['equipment'])
                if name == 'queen-again':
                    self.assertIn('C01', row['scenarios'])
                    self.assertTrue(row['fixture']['skull'])
                    self.assertFalse(data['bank'])
            self.assertFalse(targets)

    def test_capacity_gear_and_refusals(self):
        for key, rows in self.plans.items():
            boundary = [r for r in rows if 'I01' in r['scenarios'] and r['outcome'] == 'pass']
            self.assertEqual(sorted(r['fixture']['slots'] for r in boundary), [0, 1, 2])
            for row in boundary:
                data = manifest.seed(row)
                free = row['fixture']['slots']
                self.assertEqual(28 - len(data['inventory']), free)
                if key != PAIR:
                    self.assertEqual(items(data['inventory']), {1511: 25-free, 2149: 1, 1584: 1, 995: 12})
                    self.assertEqual(items(data['equipment']), {1580: 1})
        cases = self.cases[SOLO]
        carried = manifest.seed(cases['entrana-armour-pack'])
        worn = manifest.seed(cases['entrana-armour-worn'])
        self.assertFalse(carried['equipment'])
        self.assertEqual({r['slot']: r['id'] for r in worn['equipment']}, {0: 1165, 3: 1265, 4: 1125, 7: 1077})
        self.assertEqual(pack(worn), pack(carried))
        blocked = {r['id']: r['reason'] for r in cases.values() if r['outcome'] == 'block'}
        mainland = 'Entrana preparation requires a mainland bank.'
        self.assertEqual(blocked, {'entrana-protected': 'No safe item to bank for the fire feather.',
                                   'entrana-deck-restricted': mainland, 'entrana-shore-full': mainland})
        self.assertEqual(items(manifest.seed(cases['entrana-protected'])['inventory']), {2149: 28})
        for case, tile, bag in [('entrana-deck', DECK, {}), ('entrana-shore', SHORE, {}),
                                ('entrana-deck-restricted', DECK, {1265: 1}),
                                ('entrana-shore-full', SHORE, {1511: 28})]:
            self.assertEqual(cases[case]['fixture']['start'], tile)
            data = manifest.seed(cases[case])
            self.assertEqual(items(data['inventory']), bag)
            self.assertEqual(items(data['equipment']), {1580: 1})

    def test_post_search_death_stock(self):
        for key, rows in self.plans.items():
            losses = [r for r in rows if 'C01' in r['scenarios']]
            expected = {(False, False), (True, False), (False, True), (True, True)}
            if key != SOLO:
                expected = {(False, False)}
            self.assertEqual(len(losses), len(expected))
            self.assertEqual({(r['fixture']['skull'], r['fixture']['banked']) for r in losses}, expected)
            for row in losses:
                f = row['fixture']
                self.assertEqual(row['scenarios'], ['C01', 'I02'])
                self.assertEqual(f['fault'], 'death')
                self.assertEqual(f['deaths'], 2 if f['skull'] and f['banked'] else 1)
                data = manifest.seed(row)
                self.assertEqual(items(data['bank']), {1580: f['deaths']} if f['banked'] else {})
                self.assertEqual(pack(data), {379: 8, 1580: 1} if key != PAIR else {379: 8, 1265: 1})
                self.assertEqual(bool(data['equipment']), f['worn'])

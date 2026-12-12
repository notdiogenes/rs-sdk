"""Check the four feather plans and seeded inventories without launching a game."""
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

import entrana_cases
import feather_cases as manifest
from heroes_seeds import make_seed
from ice_death import items, pack

BIRD, RETURN = 'fire-feather', 'sarim-return'
INBOUND, OUTBOUND = 'entrana--fire-feather', 'fire-feather--sarim-return'
COUNTS = {BIRD: (15, 3), RETURN: (21, 1), INBOUND: (13, 0), OUTBOUND: (17, 0)}
WEST, SHORE, NEST = [2837, 3518, 0], [2834, 3335, 0], [2846, 3386, 0]


class FeatherManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.plans = {key: plan(cls.suite, key, 193) for key in COUNTS}
        cls.rows = {key: {r['id']: r for r in rows} for key, rows in cls.plans.items()}

    def test_scopes_cover_both_stages_and_the_local_imports(self):
        stages = self.suite['dependencyScopes']['stages']
        required = {'heroes_feather.py', 'feather_cases.py', 'feather_probes.py',
                    'feather-engine.ts', 'feather-faults.ts'}
        self.assertTrue(required <= set(self.suite['adapterFiles']))
        for stage in (BIRD, RETURN):
            self.assertTrue(required <= set(stages[stage]))
            self.assertTrue(set(stages[stage]) <= set(self.suite['adapterFiles']))
        for filename in (BIRD, RETURN, 'quest-credit'):
            self.assertIn(f'control/tasks/quests/heroes-quest/{filename}.ts', self.suite['checksumFiles'])

    def test_rebuild_and_handoffs(self):
        self.assertEqual(manifest.build(deepcopy(self.suite)), self.suite)
        self.assertEqual(entrana_cases.build(deepcopy(self.suite)), self.suite)
        self.assertEqual(manifest.STEPS, tuple(k.split('--') for k in COUNTS))
        for key, rows in self.plans.items():
            self.assertEqual(rows, plan(self.suite, key, 193))
            self.assertEqual(tuple(sum(r['outcome'] == kind for r in rows) for kind in ('pass', 'block')),
                             COUNTS[key])
            self.assertEqual(len(rows), len(self.rows[key]))
            self.assertEqual(len(rows), len({r['seed'] for r in rows}))
            self.assertEqual({r['values']['gang'] for r in rows}, {'phoenix', 'black-arm'})
            self.assertEqual([r['id'] for r in rows if not r['scenarios']], ['clean'])
            for row in rows:
                with self.subTest(cohort=key, case=row['id']):
                    self.assertEqual(row['steps'], key.split('--'))
                    self.assertEqual(row['reloadChecks'], ['saved-checkpoint'])
                    if row['outcome'] == 'block':
                        self.assertNotIn('supplyTarget', row)
                        self.assertEqual(row['checks'], ['blocked'])
                    else:
                        handoffs = [c for c in row['checks'] if c.startswith('handoff-')]
                        self.assertEqual(handoffs, ['handoff-1', 'handoff-2'] if '--' in key else ['handoff-1'])

    def test_stage_starts_and_saved_progress(self):
        for key, rows in self.plans.items():
            starts = {BIRD: NEST, RETURN: SHORE, INBOUND: WEST, OUTBOUND: NEST}
            self.assertEqual(self.rows[key]['clean']['fixture']['start'], starts[key])
            for row in rows:
                with self.subTest(cohort=key, case=row['id']):
                    f, data = row['fixture'], manifest.seed(row)
                    self.assertEqual(f['group'], 'feather')
                    self.assertEqual(f['start'], [data['position'][k] for k in ('x', 'z', 'level')])
                    self.assertEqual(data['varps'], {**make_seed(row['values']['gang'])['varps'], 188: 1})
                    self.assertEqual(pack(data)[1583], int(key == RETURN))
                    self.assertEqual(items(data['bank'])[1583], int(f.get('bankItem') == 1583))
                    self.assertLessEqual(len(data['inventory']), 28)
                    self.assertTrue(all(i['count'] > 0 for k in ('inventory', 'bank', 'equipment') for i in data[k]))
                    if key == INBOUND:
                        self.assertEqual(f['start'], WEST)
                        first = manifest.entrana_case(row)
                        self.assertEqual(first['steps'], ['entrana'])
                        self.assertNotIn('fault', first['fixture'])
                        self.assertEqual(data, entrana_cases.seed(first))
                        self.assertEqual(pack(data)[1580], 1)
                    else:
                        expected = [] if f.get('missingGloves') else [dict(id=1580, count=1, slot=9)]
                        self.assertEqual(data['equipment'], expected)
        self.assertEqual(self.rows[RETURN]['return-deck']['fixture']['start'], [3048, 3231, 1])
        self.assertEqual(self.rows[RETURN]['return-shore']['fixture']['start'], [3048, 3234, 0])
        self.assertEqual(self.rows[RETURN]['return-inbound-deck']['fixture']['start'], [2834, 3331, 1])
        self.assertEqual(self.rows[RETURN]['return-target']['fixture']['start'], NEST)
        self.assertEqual(self.rows[BIRD]['bird-walk']['fixture']['start'], SHORE)
        self.assertEqual(manifest.seed(self.rows[INBOUND]['clean']), entrana_cases.seed(
            next(r for r in plan(self.suite, 'entrana', 193) if r['id'] == 'clean')))

    def test_probe_coverage(self):
        bird = {'bird-absent': ['I02', 'T01'], 'replace-feather': ['I02'], 'bird-walk': ['N01', 'N02'],
                'bird-rejected': ['A01'], 'bird-zero': ['A01'], 'bird-stale': ['R02'],
                'bird-death': ['C01', 'I02']}
        voyage = {'return-zero': ['A01'], 'return-rejected': ['A01'], 'return-target': ['T01'],
                  'return-dialog': ['D01'], 'return-plank': ['N01', 'N02'], 'return-stale': ['R02']}
        for key, rows in self.plans.items():
            probes = {BIRD: {**bird, 'bird-restart': ['R01']},
                      RETURN: {**voyage, 'return-restart': ['R01'], 'return-loss': ['I02'],
                               'return-death': ['C01', 'I02']},
                      INBOUND: {**bird, 'entry-dialog': ['D01']},
                      OUTBOUND: {**bird, **voyage}}[key]
            self.assertEqual({r['fixture']['fault']: r['scenarios'] for r in rows if 'fault' in r['fixture']},
                             probes)
            coverage = self.suite['cohorts'][key]['coverage']
            applicable = {code for codes in probes.values() for code in codes} | {'I01', 'Q01'}
            self.assertEqual({code for code, status in coverage.items() if status == 'apply'}, applicable)
            self.assertEqual({code for r in rows for code in r['scenarios']}, applicable)

    def test_fallbacks_and_loss(self):
        for key, rows in self.plans.items():
            fallback, = [item for item in self.suite['itemFallbacks'] if item['cohort'] == key]
            self.assertEqual((fallback['itemId'], fallback['count']), (1583, 1))
            expected = ['held', 'bank', 'fire-bird'] if key == RETURN else ['fire-bird', 'replace-feather']
            self.assertEqual([s['id'] for s in fallback['sources']], expected)
            targets = {r['id']: r for r in rows if 'supplyTarget' in r}
            for source in fallback['sources']:
                name = source['id']
                row = targets.pop(source['case'])
                self.assertEqual(row['outcome'], 'pass')
                self.assertIn('I02', row['scenarios'])
                self.assertEqual(row['supplyTarget'], dict(id=1583, count=1, source=name))
                self.assertEqual(row['fixture']['source'], name)
                self.assertTrue({'source-' + name, 'required-items'} <= set(row['checks']))
                mode = row['fixture'].get('fault')
                if key == RETURN:
                    self.assertEqual(mode, {'held': None, 'bank': 'return-death', 'fire-bird': 'return-loss'}[name])
                else:
                    self.assertEqual(mode, 'bird-absent' if name == 'fire-bird' else 'replace-feather')
                self.assertEqual(items(manifest.seed(row)['bank'])[1583], int(name == 'bank'))
            self.assertFalse(targets)

    def test_pack_limits_and_blocks(self):
        for key, rows in self.plans.items():
            boundary = [r for r in rows if 'I01' in r['scenarios'] and not r['fixture'].get('protected')]
            self.assertEqual(sorted(r['fixture']['slots'] for r in boundary), [1, 2] if key == OUTBOUND else [0, 1, 2])
            for row in boundary:
                data, slots = manifest.seed(row), row['fixture']['slots']
                self.assertEqual(28 - len(data['inventory']), slots)
                self.assertEqual(pack(data)[995], 12)
                self.assertEqual(pack(data)[2149], 1)
                self.assertEqual(row['outcome'] == 'block', key == BIRD and slots == 0)
        blocked = {r['id']: r['reason'] for rows in self.plans.values() for r in rows if r['outcome'] == 'block'}
        self.assertEqual(blocked, {'bird-no-gloves': 'Missing equipped ice gloves on Entrana.',
                                   'bird-protected': 'Need one free slot for the fire feather.',
                                   'feather-room-0': 'Need one free slot for the fire feather.',
                                   'return-inbound-deck': 'Unexpected location for the Port Sarim return.'})
        self.assertFalse(pack(manifest.seed(self.rows[BIRD]['bird-no-gloves']))[1580])
        self.assertEqual(items(manifest.seed(self.rows[BIRD]['bird-protected'])['inventory']), {2149: 28})
        self.assertEqual(items(manifest.seed(self.rows[RETURN]['return-protected'])['inventory']), {1583: 1, 2149: 27})

    def test_recovery_stock(self):
        for key, rows in self.plans.items():
            losses = [r for r in rows if 'C01' in r['scenarios']]
            states = {(False, False)} if '--' in key else {(False, True), (False, False), (True, True), (True, False)}
            self.assertEqual(len(losses), len(states))
            self.assertEqual({(r['fixture']['skull'], r['fixture']['banked']) for r in losses}, states)
            for row in losses:
                data, f = manifest.seed(row), row['fixture']
                self.assertEqual(row['scenarios'], ['C01', 'I02'])
                self.assertEqual(f['deaths'], 2 if f['banked'] and f['skull'] else 1)
                self.assertEqual(items(data['inventory']), {379: 8, 1583: 1} if key == RETURN else {379: 8})
                self.assertEqual(data['equipment'], [dict(id=1580, count=1, slot=9)])
                spare = 1583 if key == RETURN and not f['skull'] else 1580
                self.assertEqual(f['bankItem'], spare if f['banked'] else None)
                self.assertEqual(items(data['bank']), {spare: f['deaths']} if f['banked'] else {})

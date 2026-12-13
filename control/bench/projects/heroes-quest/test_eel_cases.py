"""Offline coverage of the eel preparation seeds, not gameplay qualification."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import load_suite, plan
finally:
    sys.path.pop(0)

import eel_cases as eel
import feather_cases
from ice_death import items, pack

KIT, OIL, ROD = 'eel-kit', 'eel-oil', 'eel-rod'
RETURN, MIX, SKIP, COAT = 'sarim-return--eel-kit', 'eel-kit--eel-oil', 'eel-kit--eel-rod', 'eel-oil--eel-rod'


class EelCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = json.loads((PROJECT / 'suite.json').read_text())
        cls.waiting = eel.pending(cls.spec)
        cls.plans = {k: plan(cls.spec, k, 193) for k in eel.COHORTS}
        cls.active = {k: [r for r in rows if r['id'] not in cls.waiting[k]] for k, rows in cls.plans.items()}
        cls.seeds = {k: {r['id']: eel.seed(r) for r in rows} for k, rows in cls.active.items()}

    def test_rebuild_and_unreachable_edge(self):
        self.assertEqual(eel.build(deepcopy(self.spec)), self.spec)
        self.assertEqual(feather_cases.build(deepcopy(self.spec)), self.spec)
        self.assertEqual(eel.COHORTS, (KIT, OIL, ROD, RETURN, MIX, SKIP, COAT))
        self.assertNotIn(['accept', KIT], eel.STEPS)
        self.assertNotIn('accept--eel-kit', self.spec['cohorts'])
        acceptance = next(s for s in self.spec['checkpoints'] if s['id'] == 'accept')
        self.assertEqual(acceptance['next'], ['ice-kit'])
        self.assertIn('sarim-return--eel-kit', self.spec['cohorts'])
        for key, rows in self.plans.items():
            self.assertEqual(rows, plan(self.spec, key, 193))
            self.assertEqual(len(rows), len({r['seed'] for r in rows}))
            self.assertEqual(len(rows), len({r['id'] for r in rows}))
            self.assertGreaterEqual(sum(r['outcome']=='pass' for r in self.active[key]), 10)
            self.assertEqual([r['id'] for r in rows if not r['scenarios']], ['clean'])

    def test_stage_dependencies_cover_normal_and_recovery_paths(self):
        stages = self.spec['dependencyScopes']['stages']
        for key in (KIT, OIL, ROD):
            self.assertIn('control/tasks/quests/heroes-quest/'+key+'.ts', self.spec['checksumFiles'])
            self.assertTrue(set(stages['sarim-return']).issubset(stages[key]))
            self.assertTrue({'eel-engine.ts','eel-kit-faults.ts','eel-faults.ts','eel_cases.py',
                             'eel_probes.py','heroes_eel.py'}.issubset(stages[key]))
            self.assertTrue(set(stages[key]).issubset(self.spec['adapterFiles']))

    def test_only_solo_empty_bank_oil_death_cases_stop_at_recovery_funding(self):
        focused = {row['id'] for rows in self.active.values() for row in rows
                   if eel.stops_at_recovery_funding(row)}
        self.assertEqual(focused, {'oil-death-partial-empty', 'oil-death-total-empty'})

    def test_actual_starts_and_pair_inputs(self):
        expected = {KIT: [], OIL: [1581,255,227], ROD: [1582,307,313], RETURN: [379]*8,
                    MIX: [255,227], SKIP: [1582,307,313], COAT: [1581,255,227,307,313]}
        for key, rows in self.active.items():
            self.assertEqual(items(self.seeds[key]['clean']['inventory']), Counter([1583, *expected[key]]))
            self.assertEqual({r['values']['gang'] for r in rows}, {'phoenix', 'black-arm'})
            for row in rows:
                f, cfg = row['fixture'], self.seeds[key][row['id']]
                self.assertEqual(row['steps'], key.split('--'))
                self.assertEqual(cfg['varps'][188], 1)
                self.assertNotIn(101, cfg['varps'])
                self.assertEqual(pack(cfg)[1583], 1)
                self.assertEqual(list(cfg['position'].values()), f['start'])
                self.assertLessEqual(len(cfg['inventory']), 28)
                self.assertEqual(row['reloadChecks'], ['saved-checkpoint'])
                if row['outcome'] == 'pass':
                    self.assertIn('handoff-1', row['checks'])
                    self.assertEqual('handoff-2' in row['checks'], '--' in key)
                if key == RETURN:
                    self.assertEqual(f['start'], [2834,3335,0])
                    self.assertEqual(cfg['equipment'], [dict(id=1580, count=1, slot=9)])
                    self.assertEqual(pack(cfg)[379], 8)
                    self.assertFalse(pack(cfg)[2149] or pack(cfg)[1584])
                if key in (MIX, COAT):
                    self.assertFalse(pack(cfg)[1582] or pack(cfg)[1585])
                if key == SKIP:
                    self.assertTrue((items(cfg['bank'])+pack(cfg))[1582] or pack(cfg)[1585])
                self.assertEqual(cfg, eel.seed(row))

    def test_journal_priority_clue_and_eligibility(self):
        starts = self.seeds[KIT]
        self.assertEqual(pack(starts['kit-clue']), Counter({1583:1, 2778:1}))
        for item in (1582, 1585, 2148, 2149):
            held, bank = starts[f'kit-{item}-held'], starts[f'kit-{item}-bank']
            self.assertEqual(pack(held)[item], 1)
            self.assertEqual(items(bank['bank']), Counter({item:1}))
            self.assertEqual(pack(bank), Counter({1581:1, 1583:1}))
        self.assertEqual(pack(starts['kit-1585-held'])[313], 1)
        eligible, denied = starts['kit-canifis'], starts['kit-no-route']
        self.assertEqual(eligible['skills']['Herblore'], 24)
        self.assertEqual(denied['skills']['Herblore'], 24)
        self.assertEqual(eligible['equipment'], [dict(id=2952, count=1, slot=3)])
        self.assertEqual(eligible['varps'][302], 60)
        self.assertNotIn(29, eligible['varps'])
        self.assertNotIn(302, denied['varps'])
        self.assertEqual([r['reason'] for r in self.active[KIT] if r['id']=='kit-no-route'], [eel.LOW])
        for k in (OIL, MIX):
            cfg = self.seeds[k]['oil-priority']
            self.assertEqual(items(cfg['bank']), Counter({97:1}))
            self.assertEqual((pack(cfg)[255],pack(cfg)[227]), (1,1))

    def test_no_credit_for_unisolated_or_mismatched_sources(self):
        for key, rows in self.plans.items():
            for r in rows:
                if 'supplyTarget' not in r:
                    continue
                f, target = r['fixture'], r['supplyTarget']
                if r['id'] in self.waiting[key]:
                    self.assertEqual((f['item'],f['force']), (target['id'],target['source']))
                    with self.assertRaisesRegex(ValueError, 'remains pending'):
                        eel.seed(r)
                    continue
                self.assertEqual((f['itemId'],f['source']), (target['id'],target['source']))
                self.assertIn('source-'+target['source'], r['checks'])
                self.assertIn('required-items', r['checks'])
                self.assertIn('I02', r['scenarios'])
                cfg, item = self.seeds[key][r['id']], target['id']
                self.assertEqual(pack(cfg)[item], int(target['source']=='held'))
                self.assertEqual(items(cfg['bank'])[item], int(target['source']=='bank'))
                if target['source'] == 'bank':
                    self.assertTrue(f['fault'].endswith('-bank'))
        self.assertIn('eel-1582-canifis', self.waiting[OIL])
        self.assertIn('eel-313-shop-shilofishingshop', self.waiting[ROD])
        row = next(r for r in self.active[OIL] if r['id']=='eel-255-identify')
        for edit in ({'source':'held'}, {'itemId':205}, {'pack':[1581,255,227]}):
            bad = deepcopy(row)
            bad['fixture'].update(edit)
            with self.assertRaises(AssertionError):
                eel.seed(bad)

    def test_ingredient_and_replacement_starts(self):
        oil, rod = self.seeds[OIL], self.seeds[ROD]
        for name, inputs in [('97-mix',[1581,255,227]), ('255-identify',[1581,205,227]),
                             ('227-fill',[1581,255,229]), ('1582-brew',[1581,97]),
                             ('229-spawn-m43-52-0-56-15',[1581,255,556,563])]:
            self.assertEqual(pack(oil['eel-'+name]), Counter([1583,*inputs]))
        self.assertEqual(pack(rod['eel-307-spawn-m44-52-0-44-7']),Counter([1583,1582,313]))
        self.assertEqual(pack(rod['eel-1585-recoat']), Counter([1583,1582,307,1582,307]))
        self.assertEqual(items(rod['eel-1585-recoat']['bank']), Counter({313:1}))
        self.assertEqual(pack(self.seeds[MIX]['eel-1582-brew']), Counter([1583,97]))
        for key in (SKIP, COAT, ROD):
            cfg = self.seeds[key]['eel-307-shop-fishingshop']
            self.assertTrue(pack(cfg)[995])
            self.assertFalse(pack(cfg)[307])

    def test_current_oil_plan_seeds_every_representative(self):
        plan_rows = plan(load_suite(PROJECT / 'suite.json'), OIL, 201)
        self.assertEqual(len(plan_rows), 37)
        seeded = {row['id']: eel.seed(row) for row in plan_rows}
        self.assertEqual(items(seeded['eel-1582-canifis']['equipment']), Counter({2952:1}))
        self.assertEqual(pack(seeded['eel-205-drop-man'])[227], 1)
        self.assertEqual(pack(seeded['eel-229-spawn-m43-52-0-57-14'])[563], 1)

    def test_active_scenarios_and_boundary_slots(self):
        for key, rows in self.active.items():
            applied = {code for code, value in self.spec['cohorts'][key]['coverage'].items() if value == 'apply'}
            self.assertEqual({code for r in rows for code in r['scenarios']}, applied)
            modes = {r['fixture'].get('fault') for r in rows}
            prefix = key.split('--')[-1][4:]
            self.assertTrue({prefix+'-'+mode for mode in ('zero','rejected','stale','death')}.issubset(modes))
            self.assertEqual(prefix+'-restart' in modes, '--' not in key)
            for slots in (0, 1, 2):
                cfg = self.seeds[key]['eel-room-'+str(slots)]
                self.assertEqual(len(cfg['inventory']),28-slots)
                self.assertTrue(pack(cfg)[1511] and pack(cfg)[995])
        self.assertEqual(pack(self.seeds[KIT]['kit-protected']), Counter({307:27,1583:1}))

    def test_death_reserves_and_empty_handoffs(self):
        for key, rows in self.active.items():
            death = [r for r in rows if 'C01' in r['scenarios']]
            self.assertEqual(len(death),1 if '--' in key else 4)
            for row in death:
                cfg, f = self.seeds[key][row['id']], row['fixture']
                self.assertEqual(pack(cfg)[379], 8)
                self.assertIn('I02', row['scenarios'])
                if f['banked']:
                    self.assertEqual(items(cfg['bank']), Counter({i:f['deaths'] for i in pack(cfg) if i != 379}))
                    self.assertEqual(f['deaths'],2 if f['skull'] else 1)
                else:
                    self.assertFalse(cfg['bank'])

"""Regression tests for policy identity, selection and the referee."""
import csv
import json
import unittest

import team_referee as ref
from team_study import BASE, CELLS, FIXED, V10, common, rf


class TeamTest(unittest.TestCase):
    def test_selection_and_scorecards(self):
        ref.report()
        ref.report(first=ref.CURRENT)

    def test_schedule_and_policy_identity(self):
        policies = json.loads((BASE/'policies.json').read_text())
        self.assertEqual(FIXED['interceptor'],json.loads(rf.v10.RELEASE.read_text()))
        for mode,models in policies.items():
            self.assertEqual(set(models),set(ref.ARMS))
            self.assertEqual(models['interceptor'],V10)
            self.assertEqual(models['combined'],rf.test_policy(disengage=True,
                             intercept=dict(rf.C,conditional=True,localStep=True)))
            model = models['blue']
            config = model['pressure'].pop('blue')
            self.assertEqual(model,FIXED['combined'])
            self.assertEqual(set(config),{'contact','still','under','guard','behind','ahead','reversal'})
            model['pressure']['blue'] = config
        for cell in CELLS:
            games,_ = ref.schedule('direct',cell,1,1,policies)
            self.assertEqual(len(games),6)
            self.assertEqual({g['side'] for g in games},{0,1})
            for g in games:
                self.assertEqual(g['safety'],50)
                self.assertEqual(g['encounter']['rivalPolicy'],V10)
                self.assertEqual(g['encounter']['successor'],policies[cell[:-2]][g['candidate']])
                self.assertTrue(g['encounter']['recordResources'])
                for kit in g['gear']:
                    self.assertEqual(kit,dict(ref.ix.GOONDELF,deep=True,deathmatch=cell.startswith('deathmatch'),
                                             studyLevel=int(cell[-2:])))

    def test_disjoint_blocks(self):
        seen = set()
        for filename in ('red','blue0','blue1','starts'):
            rows = common.read(BASE,filename+'.csv.gz')
            seeds = {r['seed'] for r in rows}
            self.assertFalse(seen.intersection(seeds))
            seen.update(seeds)
        self.assertEqual(len(rows),11232)
        self.assertEqual(len(seeds),640)
        self.assertEqual({r['seed'] for r in rows}, {s+i for _,_,_,s,n in ref.cases() for i in range(n)})
        self.assertTrue(all(r['foughtBack'] for r in rows if r['panel']=='turn'))
        current = common.read(BASE/'current')
        self.assertEqual(len(current),len(rows))
        new = {r['seed'] for r in current}
        self.assertFalse(seen.intersection(new))
        self.assertEqual(new,{s+i for _,_,_,s,n in ref.cases(ref.CURRENT) for i in range(n)})
        turns = [r for r in current if r['panel']=='turn']
        self.assertTrue(all(r['turned'] for r in turns))
        self.assertEqual([(r['seed'],r['arm'],r['result']) for r in turns if not r['foughtBack']],
                         [(1910100002,'combined','timeout')])
        pilot = common.read(BASE,'pilot.csv.gz')
        self.assertEqual(len(pilot),384)
        self.assertEqual(sum(r['overlap'] and r['result']=='timeout' for r in pilot),31)
        self.assertFalse((seen | new).intersection(r['seed'] for r in pilot))

    def test_training_tamper(self):
        rows = common.read(BASE,'red.csv.gz')
        options = dict.fromkeys(('escape','deathmatch'),FIXED)
        phases = ref.study.blocks(1890100000,12)
        ref.study.check_training(rows,phases,options)
        with self.assertRaisesRegex(ValueError,'Unpaired'):
            ref.study.check_training(rows[1:],phases,options)
        rows[0]['utility'] += 1
        with self.assertRaisesRegex(ValueError,'reward'):
            ref.study.check_training(rows,phases,options)

    def test_timeouts_are_accounted_for(self):
        for directory in (BASE,BASE/'current'):
            starts = common.read(directory)
            key = lambda r:(int(r['seed']),int(r['side']),r['arm'],r['rival'])
            with (directory/'timeouts.csv').open() as src:
                receipts = list(csv.DictReader(src))
            self.assertEqual([key(r) for r in starts if r['result']=='timeout'],[key(r) for r in receipts])
            for r in receipts:
                self.assertEqual(int(r['ticks']),3000)
                self.assertLess(int(r['lastRoll']),int(r['ticks']))

"""Checks for the independent, matched retraining study."""
import csv
import json
import unittest

import blue_referee as br
from blue_referee import BASE, bt, common


class BlueTest(unittest.TestCase):
    def test_selection(self):
        models = bt.fit()
        for mode,choice in [('escape','patient'),('deathmatch','anchor')]:
            self.assertEqual(models[mode],dict(bt.FIXED,prior=bt.OLD[mode]['blue'],blue=bt.OPTIONS[choice]))
        ref = dict(points=30,objective=100,deaths=3,timeouts=0)
        better = dict(ref,objective=101)
        self.assertTrue(bt.qualifies(better,ref))
        for change in [dict(objective=100),dict(points=29),dict(deaths=4),dict(timeouts=1)]:
            self.assertFalse(bt.qualifies(dict(better,**change),ref))

    def test_conditions(self):
        models = json.loads((BASE/'policies.json').read_text())
        for panel,c,b,s,n in br.cases():
            games,_ = br.schedule(panel,c,s,1,models)
            self.assertEqual({g['side'] for g in games},{0,1})
            self.assertEqual({g['candidate'] for g in games},set(br.ARMS))
            for g in games:
                self.assertEqual(g['safety'],50)
                self.assertTrue(g['encounter']['recordResources'])
                self.assertEqual(g['encounter']['successor'],models[c[:-2]][g['candidate']])
                if panel in ('direct','againstCombined'):
                    key = 'combined' if panel=='againstCombined' else 'interceptor'
                    self.assertEqual(g['encounter']['rivalPolicy'],bt.FIXED[key])
                self.assertEqual(g['gear'],[dict(br.ix.GOONDELF,deep=True,deathmatch=c.startswith('deathmatch'),
                                                 studyLevel=int(c[-2:]))]*2)

    def test_replays(self):
        with (BASE/'rescue.csv').open() as src:
            rows = list(csv.DictReader(src))
        self.assertEqual(len({(r['seed'],r['side'],r['rival']) for r in rows}),5)
        self.assertEqual([{k:r[k] for k in old} for r,old in zip(rows,bt.failures(),strict=True)],bt.failures())
        for r in rows:
            self.assertEqual((r['blocked'],r['moves'],r['outcome'],r['blueOutcome']),('20','1','ko','ko'))
            self.assertLessEqual(int(r['nextRoll'])-int(r['moveTick']),2)

    def test_disjoint(self):
        br.audit()
        seen = set()
        for filename,size in [('fit',2112),('validate',2112),('starts',17024)]:
            rows = common.read(BASE,filename+'.csv.gz')
            self.assertEqual(len(rows),size)
            seeds = {r['seed'] for r in rows}
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
        self.assertEqual(seeds,{s+i for _,_,_,s,n in br.cases() for i in range(n)})
        self.assertEqual(len(seeds),896)

    def test_scorecards(self):
        br.report()

    def test_holdout_replay(self):
        with (BASE/'timeouts.csv').open() as src:
            original, = csv.DictReader(src)
        with (BASE/'followup.csv').open() as src:
            replay, = csv.DictReader(src)
        self.assertEqual({k:replay[k] for k in original},original)
        self.assertEqual((replay['arm'],replay['blocked'],replay['moves'],replay['outcome']),
                         ('prior','20','1','ko'))

    def test_deathmatch_fallback(self):
        def key(r):
            return r['seed'],r['rival'],r['side']
        rows = common.read(BASE)
        baseline = {key(r):r for r in rows if r['arm']=='combined'}
        for r in rows:
            if r['cell'].startswith('deathmatch') and r['arm']=='blue':
                other = baseline[key(r)]
                for k,v in r.items():
                    if k!='arm' and not k.startswith(('estimate','remaining','shadow')):
                        self.assertEqual(v,other[k],(key(r),k))

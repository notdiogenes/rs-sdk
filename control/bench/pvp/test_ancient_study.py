"""Rebuild both training stages and the independent Ancient Blue scorecards."""
import json
import unittest

import ancient_referee as ar
from ancient_referee import BASE, common, ice


class AncientTest(unittest.TestCase):
    def test_seeds_and_fixtures(self):
        seen = {s+i for _,_,_,s,n in ar.fr.cases() for i in range(n)}
        seen.update([1990000000,1990000001])
        for file,count in [('fit',2528),('validate',2688),('starts',10368)]:
            rows = common.read(BASE,file+'.csv.gz')
            self.assertEqual(len(rows),count)
            seeds = {r['seed'] for r in rows}
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
        self.assertEqual(len(seeds),288)
        self.assertEqual(seeds,{s+i for _,_,_,s,n in ar.cases() for i in range(n)})
        for r in rows:
            self.assertLessEqual(r['unseenHold'],r['missingGraphic'])
            if r['arm'] in ar.SPELLS:
                self.assertEqual(r['protectedTicks'],r['protectedHolds']*(24 if r['arm']=='blitz' else 32))

    def test_policy_isolation(self):
        models = json.loads((BASE/'policies.json').read_text())
        for mode in ice.bt.MODES:
            for arm in ar.br.ARMS:
                self.assertEqual(models[mode][arm],ice.BLUE[mode][arm])
            for spell in ar.SPELLS:
                policy = models[mode][spell]
                self.assertEqual(policy['pressure']['ice']['spell'],spell)
                self.assertIn(policy,ice.options(mode,spell).values())
        for p,c,_,s,_ in ar.cases():
            games,_ = ar.br.schedule(p,c,s,1,models)
            self.assertEqual({g['side'] for g in games},{0,1})
            self.assertEqual({g['candidate'] for g in games},set(ar.ARMS))
            for g in games:
                self.assertEqual(g['safety'],50)
                self.assertEqual(g['gear'],[dict(ar.ix.GOONDELF,deep=True,deathmatch=c.startswith('deathmatch'),
                                                  studyLevel=int(c[-2:]))]*2)
                self.assertEqual(g['encounter']['successor'],models[c[:-2]][g['candidate']])
                if p=='againstCombined':
                    self.assertEqual(g['encounter']['rivalPolicy'],ar.bt.COMBINED)

    def test_reproduce(self):
        ar.report()

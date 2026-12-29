"""The scorecards reproduce from the compact held-out receipts."""
import json
import unittest

import adaptive_referee as ar
from adaptive_referee import study, BASE, common


class CounterTest(unittest.TestCase):
    def test_reproduce(self):
        ar.report()

    def test_disjoint(self):
        seen=set()
        for name,count,n in [('fit',1920,24),('validation',1536,64),('starts',7680,192)]:
            rows=common.read(BASE,name+'.csv.gz')
            seeds={r['seed'] for r in rows}
            self.assertEqual(len(rows),count)
            self.assertEqual(len(seeds),n)
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)

    def test_frozen(self):
        models=json.loads((BASE/'policies.json').read_text())
        for m,lineup in models.items():
            for name,policy in study.CONTROLS[m].items():
                self.assertEqual(lineup[name],policy)
            self.assertIn(lineup['adaptive'],study.options(m).values())

    def test_pairings_and_inactive_fights(self):
        rows=common.read(BASE)
        seen={(r['seed'],r['side'],r['arm'],r['rival']):r for r in rows}
        self.assertEqual(len(seen),len(rows))
        for r in rows:
            i=r['side']
            k=r['seed']
            if r['arm']=='adaptive':
                b=seen[k,i,'barrage',r['rival']]
                if r['first']==-1:
                    self.assertEqual(dict(r,arm='barrage'),b)
                continue
            opposite=seen[k,1-i,r['rival'],r['arm']]
            self.assertEqual(r['dealt'],opposite['taken'])
            self.assertEqual(r['ticks'],opposite['ticks'])
            self.assertEqual(r['stock'],opposite['rivalStock'])
            self.assertEqual(r['win'],int(opposite['dead'] and not r['dead']))

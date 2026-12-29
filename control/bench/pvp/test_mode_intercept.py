"""Controls, fresh seeds and complete matched fixtures for the pursuit study."""
from copy import deepcopy
import unittest

import mode_intercept_referee as mr
from mode_intercept import ARMS, BASE, GROUPS, MODES, TEST, models, prev


class ModeInterceptTest(unittest.TestCase):
    def test_single_changes(self):
        for mode in MODES:
            policy=deepcopy(models(mode))
            old=prev.models(mode)
            for k in ('adaptive','reserveSplit'):
                self.assertEqual(policy[k],old[k])
            self.assertEqual(policy['byMode'],old['reserve' if mode=='escape' else 'reserveSplit'])
            self.assertIs(policy['complete'].pop('reentry'),True)
            self.assertEqual(policy['complete'],policy['intercept'])
            self.assertIs(policy['intercept']['pressure'].pop('lateIntercept'),True)
            self.assertEqual(policy['intercept'],policy['byMode'])

    def test_rebuild(self):
        mr.report()

    def test_matrix(self):
        rows=mr.common.read(BASE)
        self.assertEqual(len(rows),17280)
        seeds={r['seed'] for r in rows}
        self.assertEqual(len(seeds),192)
        self.assertTrue(seeds.isdisjoint(r['seed'] for r in mr.common.read(prev.BASE)))
        self.assertTrue(seeds.isdisjoint(range(2050000000,2050000005)))
        self.assertEqual(len({(r['seed'],r['side'],r['arm'],r['rival']) for r in rows}),len(rows))
        self.assertEqual({r['rival'] for r in rows},{'adaptive',*mr.RUNNERS,*mr.EXTRA})

    def test_stair_eligibility_and_replay(self):
        rows=mr.common.read(BASE)
        for r in rows:
            if r['reentry']:
                self.assertEqual(r['arm'],'complete')
                self.assertLessEqual(r['reentry'],r['regained'])
                self.assertGreater(r['moved'],0)
            if r['rival']!='late':
                self.assertEqual(r['frozenAtBreak'],0)
            if r['postCross']:
                self.assertGreater(r['stairs'],0)
                self.assertGreaterEqual(r['firstDelay'],0)
        synthetic=dict(sample=dict(breaks=[4]),arm='intercept')
        self.assertEqual(mr.prefix(synthetic),('byMode',4))
        self.assertEqual(mr.prefix(dict(synthetic,arm='complete',stairs=dict(reengage=[8]))),('intercept',8))

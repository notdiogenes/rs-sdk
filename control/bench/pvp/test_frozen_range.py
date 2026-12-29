import unittest

import range_referee as judge
from range_study import fit, BASE, common, learn, options, check, FIT, groups


class FrozenRangeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.training = common.read(BASE,'fit.csv.gz')
        cls.models = fit()
        cls.tests = common.read(BASE)

    def test_no_mixed_contexts_or_unmatched_options(self):
        changed = [dict(r) for r in self.training]
        row = next(r for r in changed if r['choiceTick']>=0)
        row['behind'] = 1-row['behind']
        with self.assertRaises(ValueError):
            check(iter(changed),'fit',FIT,options())

    def test_single_seed_falls_back(self):
        seed = next(r['seed'] for r in self.training if r['choiceTick']>=0 and r['cell']=='escape30')
        rows = [r for r in self.training if r['seed']==seed]
        choices = learn(rows,'escape',[])
        self.assertEqual({o for ctx in choices.values() for o in ctx.values()},{'base'})

    def test_schedule_and_tampered_ledger(self):
        name,spec = next(groups())
        turns = [dict(r) for r in self.tests if r['panel']==name]
        judge.check(turns,name,spec,self.models)
        changed = next(r for r in turns if r['arm']=='range' and r['moves'])
        changed['firstMove'] = changed['choiceTick']-1
        with self.assertRaises(ValueError):
            judge.check(turns,name,spec,self.models)

    def test_regenerate_all_tables(self):
        totals = judge.report()
        self.assertEqual(totals['starts'],7680)
        self.assertEqual(totals['timeouts'],0)
        self.assertEqual(totals['seeds'],576)
        self.assertFalse(set(r['seed'] for r in self.training) & set(r['seed'] for r in self.tests))

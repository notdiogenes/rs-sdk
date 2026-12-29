import csv
import json
import unittest

import sustained as study
import sustained_referee as referee
from sustained import BASE, MODES, common


class SustainedTest(unittest.TestCase):
    def test_frozen_pursuit(self):
        policies = study.fit()
        for mode,models in policies.items():
            self.assertEqual(models['fixed'],study.prior.models(mode)['fixed'])
            for arm in [*study.options(mode).values(),models['sustained']]:
                self.assertIs(arm['pressure']['lateIntercept'], True)
                self.assertIs(arm['reentry'], True)
                ice = arm['pressure']['ice']
                self.assertEqual(ice['counter']['variant'],'reserveSplit')
                changed = dict(models['fixed']['pressure']['ice'])
                for key in ('opener','under','guard','displayTicks'):
                    if key in ice:
                        changed[key] = ice[key]
                self.assertEqual(arm,dict(models['fixed'],pressure=dict(models['fixed']['pressure'],ice=changed)))

    def test_ranking_and_tick_rate(self):
        def sample(arm,taken,stock,damage):
            return dict(cell='escape22',arm=arm,result='ko',ticks=100,damage=damage,
                        taken=taken,stock=stock,utility=9,win=1,dead=0,meals=1)
        rows = [sample('fixed',85,20,120),sample('pressure',90,15,140)]
        ranked = study.rank(rows,'escape',('pressure','fixed'))
        self.assertEqual(ranked[0]['arm'],'pressure')
        self.assertEqual(ranked[0]['dps'],3.5)
        self.assertAlmostEqual(ranked[0]['value'],1.8+0.35+0.075)

    def test_validation_and_field_separation(self):
        for m in MODES:
            roster = study.opponents(m)
            self.assertEqual(len({json.dumps(p,sort_keys=True) for p in roster.values()}),8)
            self.assertEqual(set(roster)-set(study.train_rivals()[m]),{'whipOnly','blue4','adaptive'})
        fit,validation = (common.read(BASE,n+'.csv.gz') for n in ('fit','validation'))
        self.assertEqual((len(fit),len(validation)),(2000,1920))
        self.assertFalse({r['seed'] for r in fit} & {r['seed'] for r in validation})
        for m in MODES:
            arms = {r['arm'] for r in validation if r['cell'].startswith(m)}
            self.assertIn('fixed',arms)
            self.assertEqual(len(arms),4)

    def test_results(self):
        actual = referee.report()
        self.assertEqual(actual,json.loads((BASE/'qualification.json').read_text()))
        self.assertEqual(actual['verificationStarts'],24768)
        self.assertEqual(actual['verificationSeeds'],992)
        self.assertEqual(actual['passed'],all(all(x.values()) for x in actual['cells'].values()))
        with (BASE/'overlap.csv').open() as f:
            pairs = [r for r in csv.DictReader(f) if r['panel']=='revised']
        self.assertEqual(len(pairs),56)
        self.assertTrue(all(int(r['starts'])==384 for r in pairs))

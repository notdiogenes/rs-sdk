"""Paired starts, frozen policy, and guard coverage for the adaptive study."""
import unittest

import adaptive_v9 as v9
import adaptive_v9_report as report
import adaptive_v9_stairs as confirmation


class AdaptiveTest(unittest.TestCase):
    def test_seeds_and_frozen_model(self):
        v9.audit([(s,n) for _,_,_,s,n in confirmation.cases()])
        self.assertEqual(v9.frozen(), dict(delay=True,step=v9.ON,stairs=dict(key='reserve',min=40,below=False)))
        self.assertEqual(confirmation.candidate(), dict(v9.frozen(),reacquire=True))

    def test_safety_and_inputs(self):
        for p,c,b,s,n in [*v9.cases(True),*v9.cases()]:
            if b:
                continue
            games,nets=v9.schedule(p,c,s,1,v9.frozen())
            for g in games:
                self.assertEqual(g['safety'],50)
                self.assertIn(g['side'],(0,1))
                for kit in g['gear']:
                    self.assertEqual(c,('deathmatch' if kit['deathmatch'] else 'escape')+str(kit['studyLevel']))
                if p in ('duel','opening'):
                    self.assertEqual(g['mobile'][0],g['mobile'][1])
                    self.assertEqual(nets['pursuit'],nets[g['candidate']])
                if g['candidate']=='adaptive':
                    self.assertEqual(g['encounter']['successor'],v9.frozen())

    def test_main_scorecard(self):
        report.report(v9.BASE)
        rows=report.common.read(v9.BASE)
        self.assertEqual(len(rows),18976)
        with self.assertRaisesRegex(ValueError,'Unpaired'):
            report.validate(rows[1:],v9.frozen())
        for r in report.outcomes(rows):
            self.assertEqual(r['freezeFights'],r['froze'])
            self.assertLessEqual(r['castKOs'],r['froze'])
            if r['arm']=='adaptive' and r['panel']=='south' and r['cell'] in ('escape30','escape22'):
                self.assertGreater(r['stepStarts'],0)
            if r['arm']=='adaptive' and r['panel']=='stairs':
                self.assertGreater(r['climbApproved'],0)
                self.assertLessEqual(r['climbApproved'],r['climbOrders'])
            if r['panel']=='retreat':
                self.assertEqual(r['postWin'],r['afterWins'])
                self.assertEqual(r['postStart'],r['retreatStarts'])

    def test_reacquisition(self):
        confirmation.report()
        rows=report.common.read(confirmation.BASE)
        self.assertEqual(len(rows),2560)
        original={}
        for r in rows:
            key=(r['seed'],r['rival'],r['side'])
            if r['arm']=='adaptive':
                original[key]=r
            elif r['arm']=='resume':
                before=original.pop(key)
                self.assertEqual(before['climbEligible'],r['climbEligible'])
                if not before['climbApproved']:
                    self.assertEqual(r,dict(before,arm='resume'))
        self.assertFalse(original)

    def test_final_archive(self):
        import adaptive_v9_final as final
        final.report()
        rows=report.common.read(final.BASE)
        self.assertEqual(len(rows),19736)
        self.assertEqual(len({r['seed'] for r in rows}),1168)
        self.assertTrue(final.candidate()['recast'])
        for p,c,b,s,n in final.cases():
            if b:
                continue
            games,_=final.schedule(p,c,s,1)
            for g in games:
                self.assertEqual(g['safety'],50)
                if g['candidate']=='adaptive':
                    self.assertEqual(g['encounter']['successor'],final.candidate())
        for r in report.outcomes(rows):
            if r['arm']!='adaptive':
                continue
            if r['panel']=='south' and r['cell'] in ('escape30','escape22'):
                self.assertGreater(r['firstLegal'],0)
            if r['cell'].endswith('1') or r['cell'].startswith('deathmatch'):
                self.assertFalse(r['stepEligible'])
            if r['panel']=='stairs':
                self.assertLessEqual(r['climbApproved'],r['climbOrders'])

"""Deathmatch selection, parity with Fleet Desk and held-out evidence."""
import json
import unittest

import dm_pressure as trial
from arena import fleet_match, round_policy


class PressureTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.finalists = json.loads((trial.BASE/'confirm/policies.json').read_text())
        cls.model = json.loads((trial.BASE/'policies.json').read_text())

    def test_fleet_opponents_and_control(self):
        names = {'interceptor':'interceptor', 'frozen':'frozen-range'}
        for cell in trial.ix.CELLS:
            dm, mid = cell.startswith('deathmatch'), cell.endswith('22')
            games, nets = trial.match(dict(pressure=self.model,**self.finalists),cell,42,1)
            self.assertEqual(len(games),16)
            for g in games:
                self.assertEqual(g['safety'],50)
                for side, key, opponent in ((1-g['side'],'rivalPolicy',names[g['rival']]),
                                            (g['side'],'successor','frozen-range')):
                    if key=='successor' and dm and g['candidate']!='control':
                        continue
                    _,bot = fleet_match(opponent,50,True,dm,mid)
                    expected = dict(g['mobile'][side],network=nets[g['agents'][side]],
                                    adaptive=g['encounter'][key])
                    self.assertEqual(round_policy(bot['policy'],dm),expected)

    def test_frozen_selection(self):
        self.assertEqual(trial.followup(),self.finalists)
        self.assertEqual(self.finalists['early']['deathmatch'],trial.contact(under=True))
        self.assertEqual(self.finalists['timed']['deathmatch'],trial.contact(4,bait=5,staffTicks=3,under=True))
        self.assertEqual(trial.train(),self.model)
        self.assertEqual(self.model['escape'],trial.MODELS['escape'])
        self.assertEqual(self.model['deathmatch'],trial.contact(4,under=True))

    def test_cooldown_overlap_and_terminal_hit(self):
        fight = dict(side=1,ticks=9,rolls=[
            dict(side=0,tick=0,style='melee'),dict(side=1,tick=2,style='barrage'),
            dict(side=1,tick=6,style='melee')])
        self.assertEqual(trial.coverage(fight),7)

    def test_archived_test_and_escape_regression(self):
        models = dict(pressure=self.model)
        result = trial.report(models,'test')
        self.assertEqual(len(result['scores']),36)
        for change in result['differences']:
            if change['cell'].startswith('escape'):
                self.assertTrue(all(x in (None,0) for k,x in change.items()
                                    if k not in ('cell','panel','reference','rival','candidate')))
        rows = trial.common.read(trial.BASE)
        row = next(r for r in rows if r['arm']=='pressure' and r['cell']=='escape30')
        row['endPrayer'] += 1
        with self.assertRaisesRegex(ValueError,'Escape regression'):
            trial.check(rows,models,'test')


    def test_final_scores_against_every_reference(self):
        data = trial.report(self.finalists,'confirm')
        scores = {(s['cell'],s['rival'],s['arm']):s for s in data['scores']}
        self.assertEqual(len(scores),54)
        self.assertEqual(len(data['paired']),54)
        for delta,paired in zip(data['differences'],data['paired'],strict=True):
            key = delta['cell'],delta['rival']
            candidate = scores[key+(delta['candidate'],)]
            base = scores[key+(delta['reference'],)]
            self.assertEqual(delta['wins'],paired['gained']-paired['lost'])
            for metric in ('dps','damagePerAttack','attacksPerMinute','netStock','cooldownPct'):
                self.assertAlmostEqual(delta[metric],candidate[metric]-base[metric],places=5)
                if delta['cell'].startswith('escape'):
                    self.assertEqual(delta[metric],0)

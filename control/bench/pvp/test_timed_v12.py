"""The Arena and Referee must use the same staff, spellbook policy and combat actor."""
import json
import unittest

import timed_staff
import timed_v12 as trial
from arena import fleet_match, round_policy


class TimedQualificationTest(unittest.TestCase):
    def test_real_gear_and_frozen_policies_in_both_seats(self):
        for cell in trial.ix.CELLS:
            dm, mid = cell.startswith('deathmatch'), cell.endswith('22')
            games,nets = trial.schedule('arena',cell,1,1)
            self.assertEqual(len(games),8)
            for g in games:
                for i, label in ((g['side'],g['candidate']), (1-g['side'],g['rival'])):
                    group = 'interceptor' if label=='interceptor' else 'frozen-range'
                    gear,bot = fleet_match(group,50,True,dm,mid)
                    kit = dict(gear[i],deep=True,deathmatch=dm,studyLevel=int(cell[-2:]))
                    del kit['midReplay']
                    self.assertEqual(g['gear'][i],kit)
                    self.assertEqual(kit['spare'],2415 if group=='interceptor' else 4675)
                    key = 'successor' if i==g['side'] else 'rivalPolicy'
                    actor = dict(g['mobile'][i],network=nets[g['agents'][i]],adaptive=g['encounter'][key])
                    expected = round_policy(bot['policy'],dm)
                    if label=='timed':
                        expected = dict(expected,adaptive=trial.TIMED[cell[:-2]])
                    self.assertEqual(actor,expected)
                    self.assertEqual('ice' in actor['adaptive']['pressure'],group=='frozen-range')

    def test_reject_wrong_staff_and_escape_regression(self):
        rows = trial.common.read(trial.BASE,'arena.csv.gz')
        row = next(r for r in rows if r['arm']=='timed' and r['cell']=='escape30' and r['ancientRolls'])
        row['ancientRolls'] -= 1
        with self.assertRaisesRegex(ValueError,'Invalid outcome'):
            trial.check(rows,'arena')
        row['ancientRolls'] += 1
        row['endPrayer'] += 1
        with self.assertRaisesRegex(ValueError,'Changed Escape'):
            trial.check(rows,'arena')

    def test_qualification_and_replay(self):
        decision = trial.report()
        self.assertEqual(decision,json.loads((trial.BASE/'qualification.json').read_text()))
        self.assertEqual(decision['starts'],16000)
        self.assertFalse(decision['historical']['cells']['deathmatch22']['score'])
        self.assertFalse(decision['passed'])
        field = timed_staff.report()[0]
        self.assertEqual((field['starts'],field['gained'],field['lost']),(576,0,0))

import unittest

from mobile import (OPENINGS, OPTIONS, RISK, TRAIN, SELF, VALID, TEST,
                    RIVALS, paired, outcome, check_row, fit)
from mobile_compare import check_effect


class MobileTest(unittest.TestCase):
    def test_paired_and_disjoint(self):
        splits = [TRAIN, SELF, VALID, TEST]
        self.assertEqual(len(set().union(*splits)), sum(map(len, splits)))
        pairs = list(paired([7], {'test': OPTIONS[0]}, RIVALS))
        self.assertEqual(len(pairs), 2*len(RIVALS))
        for a, b in zip(pairs[::2], pairs[1::2]):
            self.assertEqual(a['mobile'], b['mobile'][::-1])
            self.assertEqual([a['side'], b['side']], [0, 1])

    def test_exit_requires_safe_tile_and_does_not_count_as_win(self):
        row = dict(outcome='exit', hp=[2, 17], dead=[False, False], ticks=32,
                   records=[dict(events=[[32, 3091, 3520, 2]]), dict(events=[[32, 3092, 3522, 17]])])
        with self.assertRaises(ValueError):
            check_row(row)
        row['records'][0]['events'][0][2] = 3519
        check_row(row)
        for i in (0, 1):
            self.assertEqual(outcome(row, i)[:2], (0, 1))
        row['dead'][0] = True
        with self.assertRaises(ValueError):
            check_row(row)
        self.assertEqual(outcome(row, 1)[:2], (1, 1))

    def test_synthetic_two_stage_policy(self):
        scores = {}
        for i in range(len(OPENINGS)):
            for j in range(len(RISK)):
                scores[str(i * len(RISK) + j)] = {
                    0: (int(i == 2 and j == 0), 1, 'ahead'),
                    1: (int(i == 2 and j == 2), 1, 'other'),
                    2: (0, 0, 'terminal'),
                }
        policy = fit(scores, 50)['policy']
        self.assertEqual(policy['eat'], OPENINGS[2][0])
        self.assertEqual(policy['ahead'], list(RISK[0]))
        self.assertEqual(policy['flee'], RISK[2][0])
        scores['1'][1] = (0, 1, 'ahead')
        with self.assertRaises(ValueError):
            fit(scores, 50)

    def test_reject_unconfirmed_effects(self):
        view = dict(weapon=1333, spare=1319, active=[], x=3091, z=3525, food=[1])
        for action in (dict(equip=1319), dict(pray=14), dict(walk=[3091,3519]), dict(eat=1)):
            with self.assertRaises(ValueError):
                check_effect(view, action, view)

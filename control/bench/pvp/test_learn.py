import unittest

from learn import (TRAIN, TEST, SAFETIES, evaluation, exploration, fit, reward,
                   score, paired_interval)


def result(side, win, hp, exposed=0):
    row = dict(dead=[win, win],
               records=[dict(meals=[[3, 30, hp]], exposed=exposed) for _ in range(2)])
    row['dead'][side] = not win
    return row


class LearningTest(unittest.TestCase):
    def test_paired_and_disjoint(self):
        self.assertTrue(set(TRAIN).isdisjoint(TEST))
        for seed in TEST:
            self.assertEqual([(m['seed'], m['safety'], m['side'], m['opponent'])
                              for m in evaluation([seed])],
                             [(seed, s, i, 50) for s in SAFETIES for i in (0, 1)])
        self.assertEqual(paired_interval([0, 0]), [0, 0])

    def test_terminal_result_does_not_use_hp(self):
        row = result(1, True, 45, exposed=10)
        row['hp'] = [1, 35]
        self.assertEqual(score(row, 0), (0, 0, 10))
        self.assertEqual(score(row, 1), (1, 1, 10))
        self.assertGreater(reward(row, 1, 0), reward(row, 1, 100))
        row['dead'] = [True, True]
        self.assertEqual(score(row, 1), (0, 0, 10))

    def test_backward_induction_and_incomplete_samples(self):
        matches = exploration([1, 2])
        rows = []
        for match in matches:
            first, second, _ = match['model']
            low = match['seed'] == 1
            win = first == 46 and second == (18 if low else 74)
            rows.append(result(match['side'], win, 45 if low else -1))
        self.assertEqual(fit(matches, rows, 0)['policy'], [46, 18, 74])
        with self.assertRaises(ValueError):
            fit(matches[:-1], rows[:-1], 0)
        rows[0]['records'][0]['meals'][0][2] = 60
        with self.assertRaises(ValueError):
            fit(matches, rows, 0)

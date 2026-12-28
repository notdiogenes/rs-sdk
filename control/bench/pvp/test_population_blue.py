"""Synthetic Blue population checks. No engine or holdout data required."""
from itertools import product
import json
import unittest

import population_blue as blue


def fights(pool, winner):
    for name, seed, side in product(pool, (1, 2), (0, 1)):
        active = int(pool[name] != blue.baseline())
        yield dict(candidate=name, seed=seed, side=side, cell='escape30', rival='red',
                   dead=[False, name == winner], ticks=100,
                   population=dict(turns=1, changes=0, actions=[1-active, active, 0, 0, 0, 0, 0]))


class BluePopulationTest(unittest.TestCase):
    def test_reproducible_populations_and_archive(self):
        history = []
        for _ in range(3):
            pool = blue.population(history)
            self.assertEqual(pool, blue.population(json.loads(json.dumps(history))))
            self.assertEqual(len(pool), 6)
            for old in history:
                self.assertIn(old['policy'], pool.values())
            for name, policy in pool.items():
                w = policy['weights']
                self.assertEqual(list(map(len, w)), [20]*6)
                self.assertTrue(all(round(v, 5) == v for row in w for v in row))
                if name != 'base':
                    self.assertEqual(w[3:], [[-1.]+[0.]*19 for _ in range(3)])
            rows = list(fights(pool, 'try1'))
            result = blue.select(pool, rows)
            self.assertEqual(result, blue.select(pool, rows[::-1]))
            self.assertEqual(result['policy'], pool['try1'])
            self.assertEqual(result['scores']['try1']['score5'], 36)
            self.assertEqual(result['scores']['base']['score5'], 16)
            history.append(result)
        finals = {f'g{i}': report['policy'] for i, report in enumerate(history)}
        finals['rush'] = blue.baseline()
        result = blue.select(finals, fights(finals, 'rush'))
        self.assertEqual(result['winner'], 'rush')
        self.assertNotEqual(result['champion'], 'rush')
        self.assertNotEqual(result['policy'], blue.baseline())
        self.assertEqual(len(result['elites']), 1)

    def test_seat_balance_breaks_reward_tie(self):
        pool = blue.population([])
        rows = list(fights(pool, None))
        for r in rows:
            if r['candidate'] == 'prior':
                r['dead'] = [False, r['side'] == 0]
            elif r['candidate'] == 'try0':
                r['dead'] = [False, r['seed'] == 1]
        result = blue.select(pool, rows)
        self.assertEqual(result['winner'], 'try0')
        self.assertEqual(result['scores']['try0']['seats5'], [13, 13])
        self.assertEqual(result['scores']['prior']['seats5'], [18, 8])

    def test_missing_unmatched_or_masked(self):
        pool = blue.population([])
        rows = list(fights(pool, 'prior'))
        for bad in (rows[1:], rows[:-1], rows + rows[:1]):
            with self.assertRaises(ValueError):
                blue.select(pool, bad)
        rows[-1]['population']['actions'] = [0, 0, 0, 0, 0, 0, 1]
        with self.assertRaisesRegex(ValueError, 'unmasked'):
            blue.select(pool, rows)

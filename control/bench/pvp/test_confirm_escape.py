import unittest
from collections import Counter

from confirm_escape import COUNT, FIRST, FOCUS, HERE, POLICIES, load, schedule, validate
from isolate import START, EXTENDED


class EscapeConfirmationTest(unittest.TestCase):
    def test_frozen_side_swaps(self):
        self.assertGreater(FIRST, START+EXTENDED)
        trials = iter(schedule())
        delays = Counter()
        for seed in range(FIRST, FIRST+COUNT):
            for side in (0, 1):
                group = [next(trials) for _ in POLICIES]
                self.assertEqual(tuple(k for k, _ in group), POLICIES)
                plans = [m['mobile'][side]['interventions'] for _, m in group]
                self.assertEqual(plans, [[], ['style', 'eat', 'protect', 'freeze', 'dagger'],
                                         ['eat', 'freeze', 'dagger']])
                base = group[0][1]
                for _, m in group:
                    self.assertEqual((m['seed'], m['side'], m['context']), (seed, side, FOCUS))
                    self.assertEqual(m['agents'], base['agents'])
                    self.assertEqual(m['mobile'][1-side], base['mobile'][1-side])
                if side == 0:
                    first = base
                    delays[base['mobile'][1]['reacquire']] += 1
                else:
                    self.assertEqual(first['mobile'], base['mobile'][::-1])
        self.assertIsNone(next(trials, None))
        self.assertEqual(delays, Counter({d: COUNT//4 for d in range(4)}))

    def test_reject_incomplete_panel(self):
        with self.assertRaises(ValueError):
            validate([])

    def test_saved_results(self):
        data = load(HERE/'escape-confirmation.json')
        self.assertEqual(data['rounds'], COUNT*2*len(POLICIES))
        for arm, counts in data['scores'].items():
            self.assertEqual(counts['fights'], COUNT*2)
            for key in ('rivals', 'delays'):
                total = Counter()
                for cell in data[key].values():
                    total.update(cell[arm])
                self.assertEqual(dict(total), counts)
        for pair, results in data['paired'].items():
            a, b = pair.split('-')
            for metric, row in results.items():
                self.assertEqual(row['gained'] - row['lost'],
                                 data['scores'][a][metric] - data['scores'][b][metric])
                lo, hi = row['diffPP95']
                self.assertTrue(-100 <= lo <= hi <= 100)

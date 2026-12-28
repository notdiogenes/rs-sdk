import unittest
from collections import Counter

from walk_rl import ACTORS, ARMS, DELAYS, HERE, STAGES, load, metrics, schedule, score, variant


class WalkTest(unittest.TestCase):
    def test_matches(self):
        seen = set()
        model = load(HERE/'walk-model.json')
        for stage, (start, n) in STAGES.items():
            stream = iter(schedule(stage, model))
            seeds = Counter()
            for a, b in zip(stream, stream, strict=True):
                self.assertEqual(a['seed'], b['seed'])
                self.assertEqual(a['mobile'], b['mobile'][::-1])
                self.assertEqual((a['side'], b['side']), (0, 1))
                seeds[a['seed']] += 1
                self.assertEqual(variant(a, 0, model)['mobile'][0], variant(a, 3, model)['mobile'][0])
            self.assertEqual(seeds, Counter({i: 6 for i in range(start, start+n)}))
            self.assertFalse(seen.intersection(seeds))
            seen.update(seeds)

    def test_window_and_seat(self):
        row = dict(dead=[True, False], records=[{}, {}], freezeLog=dict(pursuit=dict(tick=10)),
                   ticks=40, outcome='ko', stats=[{}, dict(impacts=1)],
                   landed=[[[12, 4]], [[10, 2], [11, 8], [11, 3], [34, 6], [35, 7]]])
        r = metrics(score(dict(side=1), row))
        self.assertEqual((r['post'], r['returns'], r['damage'], r['taken']), (3, 1, 17, 4))
        self.assertEqual((r['hits'], r['received'], r['converted'], r['quick']), (5, 1, 1, 1))

    def test_complete(self):
        for r in load(HERE/'walk-training.json')['stages'].values():
            self.assertEqual(r['trials'], r['adjacent']*len(ARMS)*len(DELAYS))
        report = load(HERE/'walk-results.json')
        self.assertEqual(report['controls'], STAGES['test'][1]*12)
        self.assertEqual(len(report['panels']), 6)
        for a in ACTORS:
            pooled = report['pooled']['scores'][a]
            total = Counter()
            for panel in report['panels'].values():
                tally = Counter()
                for delay in DELAYS:
                    cell = panel['byDelay'][str(delay)][a]
                    self.assertEqual(cell['fights'], STAGES['test'][1]*2)
                    self.assertLessEqual(cell['quick'], cell['converted'])
                    self.assertLessEqual(cell['converted'], cell['impacts'])
                    self.assertLessEqual(cell['wins'], cell['survived'])
                    tally.update(cell)
                self.assertEqual(dict(tally), panel['scores'][a])
                total.update(tally)
            self.assertEqual(dict(total), pooled)

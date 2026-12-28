from collections import Counter
import unittest

from adaptive import ACTORS, DELAYS, HERE, N, STARTS, gain, load, matches, paired, policies


class AdaptiveTest(unittest.TestCase):
    def test_fresh_matched_seats(self):
        seen = set()
        for stage, start in STARTS.items():
            ms = iter(matches(stage))
            counts = Counter()
            for a, b in zip(ms, ms, strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(a['seed'], b['seed'])
                self.assertEqual(a['mobile'], b['mobile'][::-1])
                counts[a['seed']] += 1
            self.assertEqual(counts, Counter({k: 6 for k in range(start, start+N)}))
            self.assertFalse(seen.intersection(counts))
            seen.update(counts)

    def test_cannot_train_on_different_responses(self):
        def example(t, x):
            return dict(walk=dict(readout=dict(tick=t, features=x)))
        with self.assertRaises(ValueError):
            paired(example(10, [1]), example(10, [0]))
        with self.assertRaises(ValueError):
            paired(example(10, [1]), example(11, [1]))
        self.assertEqual(paired(example(10, [1]), example(10, [1])), [1])
        with self.assertRaises(ValueError):
            gain([1], dict(weights=[]))

    def test_saved_counts(self):
        model = load(HERE/'adaptive-model.json')
        self.assertEqual(len(model['weights']), 22)
        self.assertEqual(tuple(policies(model)), ACTORS)
        training = load(HERE/'adaptive-training.json')
        self.assertEqual(training['trials'], training['adjacent']*2*len(DELAYS))
        data = load(HERE/'adaptive-results.json')
        self.assertEqual(data['controls'], N*12)
        pooled = data['pooled']['scores']
        self.assertEqual(data['trials'], pooled['adaptive']['impacts']*len(ACTORS))
        self.assertEqual(pooled['adaptive']['decisions'], pooled['fixed']['decisions'])
        for actor in ACTORS:
            total = Counter()
            for panel in data['panels'].values():
                cells = Counter()
                for d in DELAYS:
                    c = panel['byDelay'][str(d)][actor]
                    self.assertEqual(c['fights'], 2*N)
                    self.assertLessEqual(c['quick'], c['converted'])
                    self.assertLessEqual(c['converted'], c['impacts'])
                    self.assertLessEqual(c['wins'], c['survived'])
                    cells.update(c)
                self.assertEqual(dict(cells), panel['scores'][actor])
                total.update(cells)
            self.assertEqual(dict(total), pooled[actor])

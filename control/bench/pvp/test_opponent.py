import unittest

import numpy as np

from opponent import HERE, PANELS, TARGETS, games, infer, load, targets


class OpponentTest(unittest.TestCase):
    def test_future_windows_and_competing_outcomes(self):
        x = np.zeros((14, 33), dtype=int)
        x[:, 8] = 1
        ref = np.zeros((14, 4), dtype=int)
        ref[:5, 0] = 2
        ref[:6, 1] = 25
        ref[7, 2] = 1
        ref[6, 3] = 1
        x[8, 5] = 3
        retreat, meal, prayer, hit, special = targets(x, ref).T
        self.assertEqual(retreat.tolist(), [1]*6+[-1]*8)
        self.assertEqual(meal[:6].tolist(), [0, 1, 1, 1, 1, 0])
        self.assertEqual(special[1:7].tolist(), [0, 1, 1, 1, 1, 0])
        self.assertEqual(prayer[6], 3)
        self.assertEqual(hit[6:8].tolist(), [1, 0])
        self.assertEqual(hit[-1], -1)
        x[:, 8] = 0
        self.assertTrue(np.all(targets(x, ref)[:, 0] == -1))

    def test_disjoint_schedules(self):
        seen = set()
        for stage, (first, count) in PANELS.items():
            ms = list(games(stage))
            seeds = {m['seed'] for m in ms}
            self.assertEqual(seeds, set(range(first, first+count)))
            self.assertEqual(len(ms), 12*count)
            self.assertFalse(seen.intersection(seeds))
            seen.update(seeds)
            for a, b in zip(ms[::2], ms[1::2], strict=True):
                self.assertEqual(a['mobile'], b['mobile'][::-1])

    def test_checkpoints_and_totals(self):
        models = load(HERE/'opponent-history.json')
        results = load(HERE/'opponent-results.json')
        self.assertEqual(set(TARGETS), set(models))
        for name, nodes in models.items():
            p = infer(nodes, np.zeros((2, 33)))
            self.assertTrue(np.allclose(p.sum(axis=1), 1))
            test = results['forecasts'][name]
            self.assertEqual(test['pooled']['frames'], sum(s['frames'] for s in test['panels'].values()))
            self.assertEqual(sum(test['pooled']['classes']), test['pooled']['frames'])
            self.assertEqual(len(test['panels']), 3 if name == 'retreat' else 6)
        for key, cell in results['combat'].items():
            for actor, counts in cell['scores'].items():
                self.assertEqual(counts['fights'], PANELS['test'][1]*(12 if key == 'pooled' else 2))
                if key.endswith('/1'):
                    self.assertEqual(counts, results['withoutRetreat'][key]['scores'][actor])

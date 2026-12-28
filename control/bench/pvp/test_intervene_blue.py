"""Matched terminal outcomes for the one-attack learner. No engine required."""
import json
import unittest

import intervene_blue as learner


def frame(cue=0):
    return [1, cue] + [0]*16


def examples():
    rows = []
    for seed in range(16):
        for side in (0, 1):
            # Visible cue selects which later opportunity wins. An immediate
            # whip beats Rush, but spends the chance to win at the later tick.
            later = '12/darts' if side else '16/flames'
            for j, arm in enumerate(learner.ARMS):
                n = (j+2)//3 if j else 3
                won = arm == later
                lost = arm not in (later, '8/whip')
                rows.append(dict(seed=seed, side=side, rival='same', candidate=arm,
                                 dead=[lost, won], frames=[frame(side) for _ in range(n)]))
    return rows


class TestIntervention(unittest.TestCase):
    def test_strict_margin_first_tick_and_action(self):
        weights = [[[0.]*18 for _ in range(3)] for _ in range(3)]
        policy = dict(weights=weights, margin=.02)
        weights[0][1][0] = .02
        weights[1][0][0] = weights[1][2][0] = .03
        weights[2][2][0] = 12.
        self.assertEqual(learner.choose(policy, []), 'rush')
        self.assertEqual(learner.choose(policy, [frame()]), 'rush')
        self.assertEqual(learner.choose(policy, [frame()]*3), '12/whip')
        weights[0][1][0] = .04
        self.assertEqual(learner.choose(policy, [frame(), None]), '8/darts')

    def test_backward_induction_and_serialization(self):
        rows = examples()
        report = learner.fit(rows)
        self.assertEqual(report, learner.fit(rows[::-1]))
        self.assertEqual(report, json.loads(json.dumps(report, allow_nan=False)))
        self.assertEqual(report['starts'], 32)
        self.assertEqual(report['seeds'], 16)
        self.assertEqual(report['folds'], 8)
        self.assertEqual(report['reached'], {'8': 32, '12': 32, '16': 32})
        self.assertGreater(report['fixedScore5']['8/whip'], report['fixedScore5']['rush'])
        self.assertEqual(learner.choose(report['policy'], [frame(1)]*3), '12/darts')
        self.assertEqual(learner.choose(report['policy'], [frame(0)]*3), '16/flames')

    def test_no_opening_or_return_difference_defers(self):
        rows = examples()
        for row in rows:
            row['dead'] = [False, False]
            row['frames'] = row['frames'][:row['side']]
        report = learner.fit(rows)
        self.assertEqual(report['reached'], {'8': 16, '12': 0, '16': 0})
        self.assertEqual(report['penalty'], max(learner.PENALTIES))
        self.assertTrue(all(item['choices'] == {'rush': 32} for item in report['validation']))
        self.assertEqual(learner.choose(report['policy'], [frame()]*3), 'rush')
        rows[1]['dead'] = [False, True]
        with self.assertRaisesRegex(ValueError, 'without an opportunity'):
            learner.fit(rows)

    def test_reject_bad_arms_and_features(self):
        rows = examples()
        with self.assertRaisesRegex(ValueError, 'Missing action'):
            learner.fit(rows[:-1])
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            learner.fit(rows+rows[:1])
        rows[1]['frames'][0][1] = 1
        with self.assertRaisesRegex(ValueError, 'Unmatched prefix'):
            learner.fit(rows)
        rows[0]['frames'][0][1] = float('nan')
        with self.assertRaisesRegex(ValueError, 'features'):
            learner.fit(rows)

    def test_seed_is_the_unit_of_validation(self):
        # Only one seed rewards a whip. Neither seat nor another rival on
        # that seed can teach the held-out model about the isolated gain.
        rows = examples()
        for row in rows:
            row['frames'] = [frame()]
            row['dead'] = [False, row['seed'] == 0 and row['candidate'] == '8/whip']
        report = learner.fit(rows + [dict(r, rival='other') for r in rows])
        self.assertEqual(learner.choose(report['policy'], [frame()]), '8/whip')
        self.assertTrue(all(item['wins'] == 0 for item in report['validation']))

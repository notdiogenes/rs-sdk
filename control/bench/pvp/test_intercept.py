import unittest
from collections import Counter

from confirm_escape import COUNT as OLD_COUNT, FIRST
from intercept import (COUNT, FOCUS, HERE, LEARN, POLICIES, RETEST, RETEST_CONTROLS, TEST, TRAIN,
                       check_action, comparison, learn, load, setup, starts, with_policy)


class InterceptTest(unittest.TestCase):
    def test_frozen_opponents_and_separate_seeds(self):
        self.assertGreaterEqual(TRAIN, FIRST+OLD_COUNT)
        self.assertGreaterEqual(TEST, TRAIN+LEARN)
        self.assertGreaterEqual(RETEST, TEST+COUNT)
        for first, count in [(TRAIN, LEARN), (TEST, COUNT), (RETEST, COUNT)]:
            trials = iter(starts(first, count))
            delays = Counter()
            for seed in range(first, first+count):
                a, b = next(trials), next(trials)
                self.assertEqual(a['mobile'], b['mobile'][::-1])
                for side, m in enumerate((a, b)):
                    self.assertEqual((m['seed'], m['side'], m['context']), (seed, side, FOCUS))
                    candidate = with_policy(m, dict(probe='chase'))
                    self.assertEqual(candidate['mobile'][side].pop('intercept'), dict(probe='chase'))
                    self.assertEqual(candidate, setup(m, 'adaptive'))
                    delays[m['mobile'][1-side]['reacquire']] += 1
            self.assertIsNone(next(trials, None))
            self.assertEqual(delays, {d: count//2 for d in range(4)})

    def test_reject_mismatched_decision(self):
        cases = [dict(seed=TRAIN, side=0, arm=a, decision=dict(choice=a, tick=t, features=[1]))
                 for a, t in [('base', 5), ('bind', 6), ('chase', 5)]]
        with self.assertRaisesRegex(ValueError, 'pre-action'):
            learn(iter(cases))

    def test_reject_untriggered_or_wrong_action(self):
        m = load(HERE/'intercept-signal-model.json')
        features = [0]*15
        with self.assertRaisesRegex(ValueError, 'without a retreat'):
            check_action(m, dict(features=features, choice='base'))
        features[4] = 1
        with self.assertRaisesRegex(ValueError, 'diverged'):
            check_action(m, dict(features=features, choice='invalid'))

    def test_comparison_merges_roles(self):
        data = load(HERE/'intercept-results.json')
        for arm in ('latest', data['previous']):
            table = comparison(dict(data, best=arm))
            self.assertIn(('latest' if arm == 'latest' else 'previous')+', best overall', table)
            self.assertEqual(len(table.splitlines()), len(POLICIES)+2)

    def test_saved_results(self):
        self.check_report('intercept', POLICIES, TEST)
        self.check_report('intercept-signal', (*RETEST_CONTROLS, 'latest'), RETEST)

    def check_report(self, name, policies, first):
        data = load(HERE/f'{name}-results.json')
        model = load(HERE/f'{name}-model.json')
        self.assertEqual(data['firstSeed'], first)
        self.assertEqual(model.get('signal', False), first == RETEST)
        if first == RETEST:
            self.assertGreater(data['trainSignals']['south'], 0)
            self.assertEqual(data['previous'], 'early')
        self.assertEqual([len(row) for row in model['weights']], [15, 15])
        self.assertEqual(data['rounds'], COUNT*2*len(policies))
        self.assertEqual(data['trainRounds'], LEARN*6)
        self.assertEqual(sum(data['choices'].values()), COUNT*2)
        interventions = sum(data['choices'][a] for a in ('bind', 'chase'))
        self.assertEqual(sum(data['timing']['latest'].values()), interventions)
        for key in ('bind', 'chase'):
            for arm in policies:
                self.assertEqual(data['effects'][key][arm]['fights'], data['choices'][key])
        for metric in ('wins', 'survived', 'converted', 'impacts'):
            changes = sum(data['effects'][key]['latest'][metric] - data['effects'][key]['adaptive'][metric]
                          for key in ('bind', 'chase'))
            self.assertEqual(changes, data['scores']['latest'][metric]-data['scores']['adaptive'][metric])
        self.assertEqual(data['best'], max(data['utility'], key=data['utility'].get))
        for arm in policies:
            counts = data['scores'][arm]
            self.assertEqual(counts['fights'], COUNT*2)
            self.assertAlmostEqual(data['utility'][arm], (counts['wins']+0.8*counts['survived'])/(COUNT*2))
            for key in ('rivals', 'delays'):
                total = Counter()
                for cell in data[key].values():
                    total.update(cell[arm])
                self.assertEqual(dict(total), counts)
        for pair, results in data['paired'].items():
            a, b = pair.split('-')
            for metric in ('wins', 'survived', 'converted', 'quick'):
                row = results[metric]
                self.assertEqual(row['gained']-row['lost'], data['scores'][a][metric]-data['scores'][b][metric])
                lo, hi = row['diffPP95']
                self.assertTrue(-100 <= lo <= hi <= 100)

import unittest
from collections import Counter

import numpy as np

from postfreeze import TEST as PRIOR, schedule as parent
from release_rl import (COUNT, HERE, LEARN, OLD, PANEL, TEST, TRAIN, exchange, load,
                        ridge, schedule, starts, weight)
from release_report import ARMS, strata
from release_stress import FIRST, COUNT as STRESS, matches


class ReleaseTest(unittest.TestCase):
    def test_seed_and_actor_isolation(self):
        self.assertGreaterEqual(TRAIN, PRIOR+COUNT)
        self.assertGreaterEqual(TEST, TRAIN+LEARN)
        self.assertGreaterEqual(FIRST, TEST+COUNT)
        w = {'weights': [0.]*30}
        for m in list(starts(TRAIN, 384))[:16]:
            for arm, plan in [('previous', 'return'), ('latest', w), ('press', 'press')]:
                trial = schedule(m, arm, w)
                change = trial['mobile'][m['side']]['walkUnder'].pop('release')
                self.assertEqual(change, plan)
                self.assertEqual(trial, parent(m, 'latest', OLD))
            for arm in PANEL[:-2]:
                self.assertEqual(schedule(m, arm), parent(m, 'previous' if arm == 'recovery' else arm))

    def test_retreat_fixture_only_changes_enemy_threshold(self):
        counts = Counter()
        for a, b in zip(starts(FIRST, STRESS), matches(), strict=True):
            s = a['side']
            rows = b['mobile'][1-s]['tickRows']
            threshold = rows[0][2]
            self.assertTrue(all(r[2] == threshold for r in rows))
            counts[s, threshold] += 1
            for x, y in zip(a['mobile'][1-s]['tickRows'], rows, strict=True):
                y[2] = x[2]
            self.assertEqual(a, b)
        self.assertEqual(counts, {(s, h): STRESS//3 for s in (0, 1) for h in (38, 50, 62)})

    def test_damage_and_finish_use_decision_clock(self):
        row = dict(dead=[True, False], ticks=40, landed=[[[10, 8], [34, 2]], [[11, 6], [35, 5]]])
        self.assertEqual(exchange(row, 1, 10), dict(dealt24=6, taken24=2, finish=1))
        self.assertEqual(exchange(row, 1, 9)['finish'], 0)
        self.assertEqual(exchange(row, 0, 10)['finish'], 0)

    def test_subsets_use_only_the_specified_cues(self):
        d = dict(hp=35, features=[1, 1, 1, 1, 0, .15], low=True, retreat=True, south=False, tick=14)
        self.assertEqual(weight(d), 3)
        self.assertEqual(strata(d, 14, False), ['all', 'low', 'retreat', 'both', 'either', 'ordered'])
        self.assertIn('imminent', strata(d, 22, True))
        self.assertNotIn('imminent', strata(d, 23, True))
        with self.assertRaises(ValueError):
            strata(dict(d, hp=None), 12, True)

    def test_importance_moves_unpenalized_intercept(self):
        x = np.ones((2, 1))
        y = np.array([-1., 1.])
        self.assertEqual(ridge(x, y, np.ones(2), 10)[0], 0.)
        self.assertAlmostEqual(ridge(x, y, np.array([1., 3.]), 10)[0], .5)

    def test_published_panels(self):
        main = load(HERE/'release-results.json')
        diagnostic = load(HERE/'release-stress.json')
        training = main['training']
        self.assertEqual((training['firstSeed'], training['seeds']), (TRAIN, LEARN))
        self.assertEqual(training['penalty'],
                         max(training['validation'], key=lambda c: (c['weightedGain'], c['penalty']))['penalty'])
        self.assertEqual(main['best'], max(main['utility'], key=main['utility'].get))
        self.assertEqual(main['previous'], 'previous')
        self.assertEqual(set(main['scores']), set(PANEL))
        prev = main['scores']['previous']
        for arm, c in main['scores'].items():
            self.assertEqual(c['fights'], COUNT*2)
            self.assertEqual(c['survived']+c['deaths'], COUNT*2)
            self.assertAlmostEqual(main['utility'][arm], (c['wins']+.8*c['survived'])/c['fights'])
            self.assertLessEqual(c['quick'], c['converted'])
            self.assertLessEqual(c['converted'], min(c['wins'], c['impacts']))
        for c in (main['scores']['latest'], main['alwaysPress']):
            for k in ('impacts', 'retries', 'bindRolls', 'retryImpacts'):
                self.assertEqual(c[k], prev[k])
        for r, first, size, models, branches in [(main['panel'], TEST, COUNT, len(PANEL), 1),
                                                (diagnostic, FIRST, STRESS, 1, 2)]:
            self.assertEqual((r['firstSeed'], r['seeds']), (first, size))
            g = r['strata']
            n = r['counts']['choices']
            self.assertEqual(r['rounds'], size*2*models+branches*n)
            self.assertEqual(g['all']['previous']['presses'], 0)
            self.assertEqual(g['all']['press']['presses'], n)
            self.assertEqual(g['all']['latest']['presses'], r['counts']['presses'])
            for arm in ARMS:
                a = g['all'][arm]
                self.assertEqual(a['fights'], n)
                self.assertEqual(a['net24'], a['dealt24']-a['taken24'])
                self.assertLessEqual(a['finish'], a['wins'])
                for key in ('wins', 'survived', 'fights', 'net24', 'presses'):
                    self.assertEqual(a[key], sum(g[group][arm].get(key, 0)
                                                 for group in ('lowOnly', 'retreatOnly', 'both', 'neither')))
                self.assertEqual(g['chosen']['latest'], g['chosen']['press'])
                if arm == 'previous':
                    continue
                for key in ('wins', 'survived', 'finish', 'foeExit'):
                    delta = r['contrasts']['all'][arm+'-previous'][key]
                    self.assertEqual(delta['gained']-delta['lost'], a[key]-g['all']['previous'][key])
        for arm, c in [('latest', main['scores']['latest']), ('press', main['alwaysPress'])]:
            g = main['panel']['strata']['all']
            for k in ('wins', 'survived', 'foeExit', 'retreatDraw'):
                self.assertEqual(c[k]-prev[k], g[arm][k]-g['previous'][k])

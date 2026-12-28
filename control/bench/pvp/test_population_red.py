"""Check the Red search against independent synthetic full-duel outcomes."""
import json
import unittest

import numpy as np

import population_red as red


def choose(policy, *features):
    x = [float(f in ('bias', *features)) for f in red.FEATURES]
    action = np.argmax([0., *np.dot(policy['weights'], x)])
    return ('baseline', *red.ACTIONS)[action]


def results(outcomes):
    for name, pair in outcomes.items():
        for seat, end in enumerate(pair):
            yield dict(candidate=name, seed=7, side=seat, cell='escape30', rival='blue',
                       ticks=100, dead={'win': [False, True], 'exit': [False, False],
                                       'loss': [True, False], 'mutual': [True, True]}[end],
                       population=dict(turns=2, changes=int(name != 'base'),
                                       actions=[2, 0, 0, 0, 0, 0, 0] if name == 'base'
                                       else [1, 1, 0, 0, 0, 0, 0]))


class RedPopulationTest(unittest.TestCase):
    def setUp(self):
        self.initial = red.population([])
        self.members = {'base': red.baseline(), **{str(i): self.initial[k] for i, k in
                        enumerate(('show', 'react', 'cast', 'range'))}}

    def test_adaptive_priors_and_action_order(self):
        self.assertEqual(choose(self.initial['show'], 'near', 'whip', 'swing'), 'feint')
        self.assertEqual(choose(self.initial['show'], 'near', 'darts', 'ranged'), 'whip')
        self.assertEqual(choose(self.initial['react'], 'blocked', 'prayerChange'), 'switch')
        self.assertEqual(choose(self.initial['dart'], 'weaponChange', 'foeStaff'), 'darts')
        self.assertEqual(choose(self.initial['range'], 'far'), 'flames')
        self.assertEqual(choose(self.initial['cast'], 'whip', 'blocked'), 'wave')
        self.assertEqual(choose(red.baseline(), *red.FEATURES), 'baseline')

    def test_challenger_is_distinct_even_when_baseline_wins(self):
        rows = list(results({'base': ['win', 'win'], '0': ['win', 'win'], '1': ['win', 'exit'],
                             '2': ['win', 'exit'], '3': ['mutual', 'loss']}))
        selected = red.select(self.members, rows)
        self.assertEqual(selected, red.select(self.members, rows[::-1]))
        self.assertEqual(selected['winner'], 'base')
        self.assertEqual(selected['eliteNames'], ['1', '3'])
        self.assertEqual(selected['policy'], self.members['1'])
        stats = selected['scores']['1']
        self.assertEqual((stats['score5'], stats['changedStarts'], stats['seats5']), (13, 1, [9, 4]))
        self.assertEqual(selected['scores']['3']['score5'], 0)
        self.assertEqual(selected['scores']['base']['score5'], 18)

    def test_four_generations_and_frozen_parent_reentry(self):
        history = []
        for generation in range(4):
            before = json.dumps(history)
            pool = red.population(history)
            self.assertEqual(pool, red.population(json.loads(before)))
            self.assertEqual(before, json.dumps(history))
            self.assertEqual(len(set(map(json.dumps, pool.values()))), 12)
            for policy in pool.values():
                w = np.array(policy['weights'])
                self.assertEqual(w.shape, (6, 20))
                np.testing.assert_array_equal(w, w.round(5))
                self.assertTrue(np.isfinite(w).all())
            if generation:
                self.assertEqual(pool['incumbent'], history[-1]['policy'])
                if generation >= 2:
                    self.assertEqual(pool['alternate'], history[-2]['policy'])
                signed = [np.array(pool[f'm0{sign:+}']['weights']) for sign in (1, -1)]
                np.testing.assert_allclose(sum(signed)/2, pool['incumbent']['weights'], atol=1e-5)
            lead = 'show' if not generation else 'm1+1'
            alt = 'close' if not generation else 'alternate'
            history.append(dict(policy=pool[lead], elites=[pool[lead], pool[alt]]))

    def test_bad_seats_rows_and_histograms_are_rejected(self):
        rows = list(results({name: ['exit', 'win'] for name in self.members}))
        for bad in (rows[1:], rows[:-1], rows + rows[:1], [dict(rows[0], rival='other')] + rows[1:]):
            with self.assertRaises(ValueError):
                red.select(self.members, bad)
        rows[1]['population']['changes'] = 2
        with self.assertRaises(ValueError):
            red.select(self.members, rows)

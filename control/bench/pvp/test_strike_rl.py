import unittest

import numpy as np

from release_rl import HERE, load, schedule as parent, starts
from strike_rl import (CASES, LEADS, PANEL, PREVIOUS, TIMINGS, confirmed, fit, matches,
                       schedule)
from strike_report import ARMS, excursions, labels


class StrikeTest(unittest.TestCase):
    def test_no_seed_reuse_and_rival_only_retreat(self):
        end = 87000768
        for stage, (first, n) in CASES.items():
            self.assertGreaterEqual(first, end)
            end = first+n
            for m, source in zip(matches(stage), starts(first, n), strict=True):
                if stage in ('retreat', 'bound'):
                    self.assertTrue(m['mobile'][1-m['side']].pop('retreatOnBind'))
                self.assertEqual(m, source)

    def test_predecessor_and_isolation(self):
        model = load(HERE/'strike-model.json')
        for i, m in enumerate(matches('test')):
            if i == 16:
                break
            self.assertEqual(schedule(m, 'previous'), parent(m, 'latest', PREVIOUS))
            for a, plan in zip((*TIMINGS, 'latest'), (*LEADS, model), strict=True):
                trial = schedule(m, a, model)
                w = trial['mobile'][m['side']]['walkUnder']
                self.assertEqual(w.pop('strike'), plan)
                w['release'] = PREVIOUS
                self.assertEqual(trial, parent(m, 'latest', PREVIOUS))

    def test_confirm_requires_actual_walk_by_choice(self):
        rows = dict(step=[{}, {'retreatTick': 1}], audit=dict(commands=[[None, None], [None, {'walk': [1, 2]}]]))
        d = dict(tick=0, hp=35, features=[1, 1, 0, .2, 1])
        self.assertEqual(labels(rows, 0, d), ['all', 'low', 'forecast', 'noOrder'])
        d['tick'] = 1
        self.assertEqual(labels(rows, 0, d), ['all', 'low', 'ordered', 'lowOrdered', 'forecast'])
        rows['audit']['commands'][1][1] = {'pray': 12}
        with self.assertRaises(ValueError):
            confirmed(rows, 0, 1)

    def test_fit_prefers_correct_lead_without_order_labels(self):
        x = dict(features=[1]+[0]*18)
        rows = [(i, x, [-1, 1, 0], False) for i in range(10)]
        model, summary = fit(rows)
        self.assertEqual(model, fit([(i, d, y, True) for i, d, y, _ in rows])[0])
        self.assertEqual(np.argmax(np.asarray(model['weights']) @ x['features']), 1)
        self.assertEqual(summary['validation'][0]['choices'], [0, 10, 0])

    def test_one_attack_accepts_terminal_overlap_and_rejects_two_rolls(self):
        trip = dict(out=0, fired=1, back=2)
        d = dict(tick=0, lead=1, features=[1., .5], trips=[trip])
        row = dict(step=[dict(strike=d), {}], ticks=3,
                   audit=dict(frames=[[0, 0, n] for n in [0, 1, 1, 0]],
                              commands=[[{'walk': [1, 1]}, None], [None, None], [{'walk': [2, 1]}, None]],
                              rolls=[dict(side=0, tick=1, style='melee')], window=[[3, 0, 0, 2, 2, 2]]))
        trial = excursions(row, 0)
        self.assertEqual((trial['covered'], trial['coveredWhileFrozen'], trial['melee']), (1, 1, 1))
        row['audit']['rolls'].append(dict(side=0, tick=2, style='flames'))
        with self.assertRaises(ValueError):
            excursions(row, 0)

    def test_published_results(self):
        main = load(HERE/'strike-results.json')
        stress = load(HERE/'strike-retreat.json')
        self.assertEqual(set(main['scores']), set(PANEL))
        self.assertEqual(main['best'], max(main['utility'], key=main['utility'].get))
        train = main['training']
        self.assertEqual(train['penalty'], max(train['validation'],
                                              key=lambda v: (v['gain'], v['penalty']))['penalty'])
        for a, c in main['scores'].items():
            self.assertEqual(c['fights'], 2*CASES['test'][1])
            self.assertEqual(c['survived']+c['deaths'], c['fights'])
            self.assertAlmostEqual(main['utility'][a], (c['wins']+.8*c['survived'])/c['fights'])
            self.assertLessEqual(c['converted'], min(c['wins'], c['impacts']))
        for k in ('impacts', 'retries', 'bindRolls', 'retryImpacts'):
            self.assertEqual(main['scores']['latest'][k], main['scores']['previous'][k])
        for summary, name, models, probes in ((main['panel'], 'test', len(PANEL), 4),
                                               (stress, 'retreat', 1, 6)):
            self.assertEqual((summary['firstSeed'], summary['seeds']), CASES[name])
            self.assertEqual(summary['rounds'], summary['starts']*models+summary['impacts']*probes)
            strata = summary['strata']
            for a in ARMS:
                c = strata['all'][a]
                self.assertEqual(c['fights'], summary['choices'])
                self.assertEqual(c['fights'], strata['ordered'][a]['fights']+strata['noOrder'][a]['fights'])
                self.assertEqual(c['net24'], c['dealt24']-c['taken24'])
                if a == 'latest' or a in TIMINGS:
                    self.assertEqual(c['departures'], c['noRoll']+c['oneRoll']+c['multiple'])
                    self.assertEqual(c['returnOrders'], c['covered']+c.get('missedAfterThaw', 0)
                                     +c.get('missedWhileFrozen', 0))
                    self.assertLessEqual(c['coveredWhileFrozen'], c['covered'])
            self.assertEqual(sum(strata['all']['latest'][k] for k in TIMINGS), summary['choices'])
        self.assertGreater(stress['strata']['ordered']['latest']['fights'], 12)

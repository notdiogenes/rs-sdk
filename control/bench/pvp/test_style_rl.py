"""Guard mode routing, grouped training and separation of rival-only fixtures."""
import unittest

from style_rl import (CANDIDATES, FROZEN, OFFENSE, OPTIONS, PANEL, STAGES, choice, fit,
                      matches, schedule, winner)


class StyleTest(unittest.TestCase):
    def test_cover_and_pressure_have_separate_schedules(self):
        m = next(matches('test'))
        i = m['side']
        base = schedule(m, 'previous')['mobile'][i]
        for a in OPTIONS[1:]:
            actor = schedule(m, a)['mobile'][i]
            self.assertEqual(actor['walkUnder'].pop('cover'), a)
            self.assertEqual(base, actor)
        for a in OFFENSE:
            actor = schedule(m, 'pressure:'+a)['mobile'][i]
            self.assertEqual(actor.pop('offense'), a)
            self.assertEqual(actor, base)
        self.assertEqual(len(PANEL), len(set(PANEL)))
        self.assertTrue(set(PANEL).isdisjoint(FROZEN))
        self.assertEqual(base, schedule(m, 'previous')['mobile'][i])

    def test_stressors_stay_on_rival(self):
        seeds = set()
        for stage, (start, count) in STAGES.items():
            self.assertTrue(seeds.isdisjoint(range(start, start+count)))
            seeds.update(range(start, start+count))
            ms = matches(stage)
            for i in range(2):
                m = next(ms)
                self.assertEqual(m['side'], i)
                self.assertEqual(m['context'], '50/1/0')
                plans = schedule(m, 'previous')['mobile']
                for s, p in enumerate(plans):
                    self.assertEqual(bool(p.get('confirmProtection')), s != i and stage == 'patient')
                    self.assertEqual(bool(p.get('retreatOnBind')), s != i and stage in ('flight', 'retreat'))

    def test_fit_and_selection(self):
        records = [(seed, 'learn', [1]+[0]*25,
                    [dict(wins=int(a == 'whip'), survived=1) for a in OPTIONS], False)
                   for seed in range(10) for _ in range(2)]
        model, fit_log = fit(records)
        self.assertEqual(len(model['weights']), len(OPTIONS))
        self.assertEqual([f['wins'] for f in fit_log['folds']], [20]*5)
        with self.assertRaises(ValueError):
            fit(records[:2])
        plan = dict(offense='feint', cover=model)
        options = [choice(plan, arm) for arm in CANDIDATES]
        self.assertEqual([x['cover'] for x in options], [None, model, 'bait', 'baitOpen'])
        self.assertEqual(winner({'a': dict(wins=4, survived=7), 'b': dict(wins=5, survived=5)}), 'b')
        self.assertEqual(winner({'a': dict(wins=5, survived=7), 'b': dict(wins=5, survived=5)}), 'a')

    def test_published_results(self):
        from style_rl import HERE, load, score
        main = load(HERE/'style-results.json')
        repeat = load(HERE/'style-confirm.json')
        controls = load(HERE/'style-ablation.json')
        selection = main['validation']
        self.assertEqual(selection['selected'], winner(selection['scores']))
        self.assertEqual(load(HERE/'style-champion.json'),
                         choice(load(HERE/'style-model.json'), selection['selected']))
        self.assertEqual(set(main['scores']), set(PANEL))
        self.assertEqual(main['best'], max(main['utility'], key=main['utility'].get))
        self.assertEqual(controls['scores'][selection['selected']], main['scores']['latest'])
        self.assertEqual(controls['scores']['previous'], main['scores']['previous'])
        for a, c in main['scores'].items():
            self.assertAlmostEqual(score(c)/c['fights'], main['utility'][a])
        for a in ('previous', 'latest'):
            for k, value in main['pooled']['scores'][a].items():
                self.assertEqual(value, main['scores'][a].get(k, 0)+repeat['scores'][a].get(k, 0))
        for data in (main, load(HERE/'style-retreat.json')):
            self.assertEqual(data['choices'], data['scores']['previous']['cover'])
            self.assertEqual(data['rounds'], data['starts']*len(data['scores'])+data['choices']*(len(FROZEN)-1))
            for a, c in data['strata']['all'].items():
                self.assertEqual(c['fights'], data['choices'])
                if a.endswith('Open'):
                    self.assertEqual(c.get('returnOrders', 0), 0)
            self.assertEqual(sum(data['options'].values()), data['choices'])

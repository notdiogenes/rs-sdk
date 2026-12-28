import unittest
from collections import Counter

from postfreeze import (COUNT, HERE, MODELS, OPTIONS, PANEL, TEST, TRAIN, load,
                        option_name, schedule, starts)
from postfreeze_report import category, compare_cycles, frozen_ticks, summarize_ticks
from matched import trial
from queue_study import FIRST, schedule as timing


class PostFreezeTest(unittest.TestCase):
    def test_schedules_share_recovery(self):
        self.assertFalse(set(OPTIONS) & set(MODELS))
        self.assertGreaterEqual(TRAIN, FIRST+COUNT)
        self.assertGreaterEqual(TEST, TRAIN+COUNT)
        for m in list(starts(TRAIN, 384))[:16]:
            for arm in (*OPTIONS, 'latest', 'omit'):
                model = {'weights': [[0.]*18 for _ in range(3)]}
                run = schedule(m, arm, model)
                actor = run['mobile'][m['side']]
                if arm == 'omit':
                    self.assertTrue(actor['freeze'].pop('withhold'))
                else:
                    self.assertEqual(actor['walkUnder'].pop('differential'),
                                     model if arm == 'latest' else option_name(arm))
                self.assertEqual(run, timing(m, 'retry'))
            for arm in MODELS:
                other = schedule(m, 'signal' if arm == 'latest' else arm)
                self.assertEqual(other, trial(m, arm))

    def test_ticks_respect_timer_occupancy_and_terminal_boundary(self):
        frames = [[1, 1, 1, 50, 1, 32, 3753, 3753, 0, 0, 50, 0, 0, 0, 0] for _ in range(6)]
        frames[0][11] = 1
        frames[2][2] = 0
        frames[3][2] = 0
        window = [[t, 1, 1, left, x, 3110] for t, (left, x) in
                  enumerate([(0, 3109), (3, 3109), (2, 3110), (1, 3110), (0, 3109), (0, 3109)])]
        commands = [[None, None] for _ in window]
        commands[1][0] = {'walk': [3110, 3753]}
        rolls = [dict(tick=t, side=s) for t, s in [(0, 0), (1, 1), (3, 0), (3, 0), (4, 1)]]
        row = dict(ticks=5, audit=dict(frames=frames, window=window, rolls=rolls, commands=commands))
        active = frozen_ticks(row, 0)
        self.assertEqual(list(active), [1, 2, 3])
        c = summarize_ticks(active)
        self.assertEqual((c['occupied'], c['moving'], c['idle']), (2, 1, 1))
        self.assertEqual((c['attackCycles'], c['enemyCycles'], c['readyWithoutRoll']), (1, 1, 2))
        self.assertEqual((c['idleStacked'], c['stepped'], c['readyRoll']), (1, 2, 1))

    def test_cycle_pairing_trims_unshared_ticks_and_ignores_shifts(self):
        def tick(a, b):
            return Counter(attackCycles=a, enemyCycles=b)
        a = {1: tick(1, 0), 2: tick(0, 0), 3: tick(1, 1)}
        b = {1: tick(0, 1), 2: tick(1, 0), 4: tick(1, 1)}
        result = compare_cycles(a, b)
        self.assertEqual((result['commonTicks'], result['ownMore'], result['ownFewer']), (2, 0, 0))
        self.assertEqual((result['enemyMore'], result['enemyFewer']), (0, 1))
        self.assertEqual(category(False, False, {'pray': 12}), 'defending')
        self.assertEqual(category(False, False, {'cast': 2}), 'requesting')

    def test_saved_results(self):
        r = load(HERE/'postfreeze-results.json')
        train = r['training']
        self.assertEqual((train['firstSeed'], train['seeds'], r['firstSeed'], r['seeds']),
                         (TRAIN, COUNT, TEST, COUNT))
        self.assertTrue(all(sum(x['actions'].values()) == train['decisions'] for x in train['crossValidation']))
        self.assertEqual(r['best'], max(r['utility'], key=r['utility'].get))
        self.assertEqual(r['previous'], 'previous')
        self.assertEqual(set(r['scores']), set(PANEL))
        ref = r['scores']['previous']
        self.assertEqual(2*COUNT*len(PANEL)+2*ref['impacts'], r['rounds'])
        self.assertEqual(sum(r['decisions'].values()), ref['impacts'])
        for arm, c in r['scores'].items():
            self.assertEqual(c['fights'], COUNT*2)
            self.assertEqual(c['survived']+c['deaths'], c['fights'])
            self.assertAlmostEqual(r['utility'][arm], (c['wins']+.8*c['survived'])/c['fights'])
            self.assertEqual(c['net'], c['damage']-c['taken'])
            self.assertLessEqual(c['quick'], c['converted'])
            self.assertLessEqual(c['converted'], min(c['wins'], c['impacts']))
            for k in ('wins', 'survived', 'net', 'impacts'):
                self.assertEqual(c[k], sum(v[arm][k] for v in r['byOpponent'].values()))
        for arm in ('latest', 'previous'):
            c = r['scores'][arm]
            for k in ('bindRolls', 'impacts', 'retryImpacts', 'retries'):
                self.assertEqual(c[k], ref[k])
            self.assertEqual(c['retries'], r['recovery']['all'][arm]['fights'])
            self.assertEqual(c['retryImpacts'], r['recovery']['caught'][arm]['fights'])
            group = r['atImpact']
            self.assertEqual(group[arm]['net'], c['net'])
            self.assertEqual(group[arm]['fights'], ref['impacts'])
            self.assertEqual(group['omit']['impacts'], 0)
            for k in ('foeExit', 'retreatDraw', 'wins'):
                v = Counter(r['vsOmit'][arm])
                self.assertEqual(v[k+'Both']+v[k+'OnlyOmit'], group['omit'][k])
                self.assertEqual(v[k+'Both']+v[k+'OnlyBind'], group[arm][k])
            v = Counter(r['vsPressure'][arm])
            for k in ('own', 'enemy'):
                self.assertEqual(v[k+'More']-v[k+'Fewer'], v[k+'Selected']-v[k+'Pressure'])

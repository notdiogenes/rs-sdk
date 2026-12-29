"""Verify the training objective and the archived, paired Blue experiment."""
from collections import Counter
from contextlib import redirect_stdout
from fractions import Fraction
from io import StringIO
import json
import unittest

import wide
import wide_confirm


class ObjectiveTest(unittest.TestCase):
    def test_tail_per_mode_and_survival_penalty(self):
        games = []
        for mode in wide.MODES:
            for i, foe in enumerate(wide.pool.TRAIN):
                dead = [i < 3, i >= 3] if mode == 'escape' else [False, False]
                games.append(dict(cell=mode+'1', dead=dead, rival=foe))
        result = wide.profile(games)
        self.assertEqual(result['escape']['tail'], 0)
        self.assertEqual(result['escape']['survival'], Fraction(3, 4))
        self.assertEqual(result['escape']['utility'], Fraction(27, 20))
        self.assertEqual(result['deathmatch']['tail'], Fraction(4, 5))
        self.assertEqual(result['deathmatch']['survival'], 1)
        prior = {k: {'survival': 1} for k in wide.MODES}
        mean = (result['escape']['objective'] + result['deathmatch']['objective']) / 2
        self.assertEqual(wide.objective(result, prior), mean - Fraction(1, 4))
        self.assertEqual(wide.objective(result, result), mean)
        with self.assertRaisesRegex(ValueError, 'Uneven'):
            wide.profile(games[:-1])

    def test_survival_cost_in_mutual_knockout(self):
        self.assertEqual(wide.measure([dict(dead=[True, True])]), (0, 0))
        self.assertEqual(wide.measure([dict(dead=[False, True])]), (Fraction(9, 5), 1))
        self.assertEqual(wide.measure([dict(dead=[False, False])]), (Fraction(4, 5), 1))


class ScheduleTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(wide.MODEL.read_text())

    def test_matching_all_roles_and_seeds(self):
        seen = set()
        for i, stage in enumerate(wide.TRAIN):
            candidates, (games, _) = wide.schedule(stage, self.model['history'][:i])
            n = 8 if stage == 'validate' else 2
            seeds = {g['seed'] for g in games}
            self.assertEqual(len(seeds), 4*12*n)
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for k in ('seed', 'candidate', 'rival'):
                    self.assertEqual(a[k], b[k])
                for k in ('gear', 'mobile', 'agents'):
                    self.assertEqual(a[k], b[k][::-1])
            for name in candidates:
                subset = [g for g in games if g['candidate'] == name and g['side'] == 0]
                self.assertEqual(Counter(g['seed'] for g in subset), Counter(seeds))
                self.assertEqual(Counter((g['rival'], g['gear'][0]['deathmatch'], g['gear'][0]['deep'])
                                         for g in subset), {(r, d, l): n for r in wide.pool.TRAIN
                                                            for d in (True, False) for l in (True, False)})
        for stage in (*wide.ref.TEST, 'repeat'):
            games, _ = wide.fixtures(stage, self.model)
            seeds = {g['seed'] for g in games}
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            for g in games:
                if g['candidate'] == 'blue':
                    plan = g['mobile'][g['side']]['population']
                    self.assertEqual(plan['role'], 'blue')
                    self.assertEqual(plan['weights'], self.model['final']['policy']['weights'])
        self.assertEqual(len(seen), 928)
        games, _ = wide_confirm.fixtures(self.model)
        seeds = {g['seed'] for g in games}
        self.assertTrue(seeds.isdisjoint(seen))
        self.assertEqual(len(seeds), 64)
        self.assertEqual(len(games), 2304)
        self.assertTrue(all(g['safety'] == 50 and not g['gear'][0]['deathmatch'] for g in games))

    def test_escape_confirmation(self):
        result = wide_confirm.summarize(self.model, wide.archive('confirm'))
        self.assertEqual(result, json.loads(wide_confirm.OUTPUT.read_text()))
        self.assertEqual(result['starts'], 2304)
        for n in wide_confirm.PLAYERS:
            self.assertEqual(result['combined']['fighters'][n]['starts'], 1152)

    def test_training_replay(self):
        with redirect_stdout(StringIO()):
            state = wide.train(lambda stage, batch: wide.archive(stage))
        self.assertEqual(state, self.model)
        for entry in (*state['history'], state['final']):
            self.assertNotIn(entry['champion'], wide.CONTROLS)
            self.assertTrue(all(entry['scores'][entry['champion']]['changed'].values()))
            scores = entry['scores']
            self.assertEqual(scores[entry['winner']]['objective'], max(s['objective'] for s in scores.values()))

    def test_paired_results(self):
        result = wide.report(self.model, wide.archive)
        self.assertEqual(result, json.loads(wide.RESULTS.read_text()))
        self.assertEqual(result['evaluation'], 11520)
        self.assertEqual(result['seeds'], 864)
        repeat = wide.repeat(self.model, wide.archive('repeat'))
        self.assertEqual(repeat['starts'], 1536)
        self.assertEqual(repeat, json.loads(wide.REPEAT.read_text()))


if __name__ == '__main__':
    unittest.main()

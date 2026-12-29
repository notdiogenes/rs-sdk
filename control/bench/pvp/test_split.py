"""Rebuild the mode-specific league and verify the held-out experiment."""
from collections import Counter
from contextlib import redirect_stdout
from io import StringIO
import json
import unittest

import split


class SplitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.state = json.loads(split.MODEL.read_text())

    def test_specialization_seat_pairing_and_fresh_seeds(self):
        history = {name: [] for name in split.ROLES}
        seeds = set()
        for stage in split.TRAIN:
            role, candidates, (games, _) = split.schedule(stage, history)
            count = 72 if stage.endswith('Check') else 24
            self.assertEqual(len(games), 2*count*len(candidates))
            new = {g['seed'] for g in games}
            self.assertEqual(len(new), count)
            self.assertTrue(new.isdisjoint(seeds))
            seeds.update(new)
            for left, right in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((left['side'], right['side']), (0, 1))
                for key in ('candidate', 'rival', 'seed'):
                    self.assertEqual(left[key], right[key])
                self.assertEqual((left['safety'], right['safety']), (50, 50))
                for key in ('mobile', 'gear', 'agents'):
                    self.assertEqual(left[key], right[key][::-1])
            for n in candidates:
                subset = [g for g in games if g['candidate'] == n and g['side'] == 0]
                self.assertEqual(Counter(g['rival'].split('/')[0] for g in subset),
                                 Counter(split.MIX*(count//24)))
                cells = Counter((g['gear'][0]['deathmatch'], g['gear'][0]['deep']) for g in subset)
                modes = (True, False) if role == 'blue' else (role == 'redDM',)
                self.assertEqual(cells, {(dm, deep): count//(2*len(modes))
                                         for dm in modes for deep in (False, True)})
            if stage in split.ROUNDS:
                history[role].append(self.state['history'][role][len(history[role])])
        for stage in (*split.ref.TEST, 'repeat'):
            first, count, _ = split.ref.design(stage)
            new = set(range(first, first+count))
            self.assertTrue(new.isdisjoint(seeds))
            seeds.update(new)
        self.assertEqual(len(seeds), 688)

    def test_specialist_weights_never_switch_at_evaluation(self):
        players = {n: e['policy'] for n, e in self.state['final'].items()}
        players.update(priorRed=split.split_red.prior(), priorBlue=split.split_blue.prior())
        for stage in (*split.ref.TEST, 'repeat'):
            games, _ = split.fixtures(stage, self.state)
            for game in games:
                for actor, idx in ((game['candidate'], game['side']), (game['rival'], 1-game['side'])):
                    plan = game['mobile'][idx].get('population')
                    if actor in players:
                        self.assertEqual(plan['role'], split.ref.ROLES[actor])
                        self.assertEqual(plan['weights'], players[actor]['weights'])
                    else:
                        self.assertIsNone(plan)

    def test_checkpoints_and_comparisons(self):
        with redirect_stdout(StringIO()):
            state = split.train(lambda stage, batch: split.archive(stage))
        self.assertEqual(state, self.state)
        for entry in state['final'].values():
            changed = entry['changedFrom']
            if any(a and changed['neutral'][n] for n, a in changed['prior'].items()):
                self.assertTrue(all(m[entry['champion']] for m in changed.values()))
        results = split.report(state, split.archive)
        self.assertEqual(results['evaluation'], 13952)
        self.assertEqual(results, json.loads(split.RESULTS.read_text()))
        repeat = split.repeat(state, split.archive('repeat'))
        self.assertEqual(repeat['starts'], 1536)
        self.assertEqual(repeat, json.loads(split.REPEAT.read_text()))


if __name__ == '__main__':
    unittest.main()

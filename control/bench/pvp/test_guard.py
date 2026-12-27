import json
from pathlib import Path
import unittest

from guard import (GROUPS, SETS, TRAIN, VALID, TEST, STRESS, UNSEEN, POOL,
                   choose, incumbent, summary)


class GuardTest(unittest.TestCase):
    def test_independent_splits(self):
        splits = (TRAIN, VALID, TEST, STRESS)
        self.assertEqual(len(set().union(*splits)), sum(map(len, splits)))
        for policy in UNSEEN.values():
            self.assertNotIn(policy, POOL.values())
            for group in GROUPS:
                for entry in incumbent()[group].values():
                    self.assertNotEqual(policy, entry['policy'])

    def test_eligibility_before_wins_and_tie(self):
        win, exit_, death = (1, 1, ''), (0, 1, ''), (0, 0, '')
        candidates = dict(learned=1, incumbent=2)
        rows = dict(learned={0: win, 1: death}, incumbent={0: exit_, 1: exit_})
        self.assertEqual(choose(candidates, rows)['policy'], 2)
        rows['incumbent'][0] = death
        with self.assertRaises(ValueError):
            choose(candidates, rows)
        rows['incumbent'][0] = win
        rows['learned'][1] = exit_
        self.assertEqual(choose(candidates, rows)['policy'], 2)
        rows['learned'][1] = win
        self.assertEqual(choose(candidates, rows)['policy'], 1)
        del rows['learned'][0]
        with self.assertRaises(ValueError):
            choose(candidates, rows)

    def test_pair_units_and_missing_seat(self):
        wins = {(1, 'r', s): (s, 1, '') for s in (0, 1)}
        exits = {k: (0, 1, '') for k in wins}
        data = {'low': dict(incumbent=exits, challenger=wins, script=exits)}
        row = summary(data, ['low'], [1], ['r'])
        self.assertEqual(row['vs_incumbent']['wins'], dict(delta=0.5, interval=[0.5, 0.5]))
        self.assertEqual(row['vs_script']['survived']['delta'], 0)
        del wins[1, 'r', 1]
        with self.assertRaises(ValueError):
            summary(data, ['low'], [1], ['r'])

    def test_scope_and_validated_frozen_artifact(self):
        model = json.loads(Path(__file__).with_name('guard-model.json').read_text())
        for g in SETS:
            for s, entry in incumbent()[g].items():
                if s != '100' or g not in GROUPS:
                    self.assertEqual(model[g][s], entry)
                    continue
                chosen = model[g][s]
                counts = chosen['validation'][chosen['generation']]
                self.assertEqual(counts['fights'], len(VALID)*len(POOL)*2)
                self.assertEqual(counts['survived'], counts['fights'])

    def test_steel_response_fixtures(self):
        import cover
        import mismatch
        from loadouts import LOW
        splits = (TRAIN, VALID, TEST, STRESS, mismatch.MISMATCH, cover.TRAIN,
                  cover.VALID, cover.TEST, cover.FINAL)
        self.assertEqual(len(set().union(*splits)), sum(map(len, splits)))
        model = json.loads(Path(__file__).with_name('cover-model.json').read_text())
        response = model['low']['100']['policy']['openingAgainst']
        self.assertEqual(response['weapon'], cover.WHIP)
        rows = list(cover.fixtures([1], {'x': response['plan']}, {'style': POOL['guard']}))
        self.assertEqual(len(rows), 4)
        for i, row in enumerate(rows):
            side = row['side']
            self.assertEqual(row['gear'][side], LOW)
            self.assertEqual(row['gear'][1-side]['worn']['3'], cover.WHIP)
            self.assertEqual(row['gear'], rows[i ^ 2]['gear'][::-1])
            self.assertEqual(row['mobile'], rows[i ^ 2]['mobile'][::-1])
        self.assertEqual(model['random'], cover.challenger()['random'])
        self.assertEqual(model['bis'], incumbent()['bis'])

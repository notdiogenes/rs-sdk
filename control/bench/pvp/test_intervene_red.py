"""Exercise Red schedule constraints and ranking without running fights."""
import unittest

import intervene_red as red
import tick_reply


def records(name, choices, ticks=100):
    # For each seed repeat both seats. A positive cost is a lost win, a
    # negative cost is a new win, and None is a deliberate abstention.
    for seed, cost in enumerate(choices):
        for side in (0, 1):
            base = dict(seed=seed, rival=name, side=side, ticks=ticks, direct=[100, 100], poison=[0, 0])
            for actor, win in [('rush', cost == 1), ('blue', cost == -1)]:
                yield dict(base, candidate=actor, choice='rush' if cost is None else '8/whip',
                           result='ko' if win else 'exit', dead=[False, win])


class InterventionRedTest(unittest.TestCase):
    def test_common_cue_and_distinct_legal_changes(self):
        self.assertEqual(len(set(red.POOL)), len(red.POOL))
        self.assertTrue(8 <= len(red.POOL) <= 10)
        kit, opening = tick_reply.opponent('4/switch')
        reactions = set()
        for name in red.POOL:
            gear, plan = tick_reply.opponent(name)
            phase = plan['hybrid']['pivot'].pop('second')
            self.assertEqual((kit, opening), (gear, plan))
            self.assertGreater(phase['tick'], 5)
            self.assertGreaterEqual(phase['duration'], 2)
            self.assertIn(phase['attack'], {'whip', 'darts', 'flames', 'feint', 'counter', 'wave', 'weave'})
            reactions.add(phase.get('reactTo'))
        self.assertEqual(reactions, {None, 'weapon', 'prayer', 'cast'})

    def test_outcome_loss_ties_and_distinct_signatures(self):
        a, b, c = red.POOL[:3]
        rows = list(records(a, [1, -1])) + list(records(b, [1, 0])) + list(records(c, [1, 0]))
        result = red.rank(reversed(rows))
        self.assertEqual(red.rank(rows), result)
        self.assertEqual(result['order'], [b, a])
        self.assertEqual(result['aliases'], {c: b})
        self.assertEqual(result['scores'][b], dict(starts=4, active=4, activeSeeds=2,
                         costly=2, helpful=0, rush5=26, blue5=16, objective=10))
        self.assertEqual(result['scores'][a]['objective'], 0)

    def test_both_seats_do_not_turn_one_seed_into_two(self):
        a, b, c = red.POOL[:3]
        rows = list(records(a, [None, None])) + list(records(b, [1, None])) + list(records(c, [0, 0], 101))
        result = red.rank(rows)
        self.assertEqual(result['order'], [c, b, a])
        self.assertEqual(result['scores'][b]['activeSeeds'], 1)
        self.assertEqual(result['scores'][a]['active'], 0)
        self.assertEqual(result['scores'][a]['objective'], 0)

    def test_exits_and_mutual_deaths(self):
        name = red.POOL[0]
        rows = list(records(name, [0]))
        rows[1].update(dead=[True, True], result='ko')
        self.assertEqual(red.rank(rows)['scores'][name]['objective'], 4)

    def test_reject_unmatched_or_unexplained_results(self):
        rows = list(records(red.POOL[0], [None]))
        for bad in ([], rows[:-1], rows + rows[:1], [dict(rows[0], side=2)] + rows[1:]):
            with self.assertRaises(ValueError):
                red.rank(bad)
        for key in ('choice', 'dead'):
            invalid = rows[1].copy()
            invalid[key] = None if key == 'choice' else [False, 0]
            with self.assertRaises(ValueError):
                red.rank([rows[0], invalid, *rows[2:]])
        rows[1].update(dead=[True, False], result='ko')
        with self.assertRaisesRegex(ValueError, 'without intervention'):
            red.rank(rows)

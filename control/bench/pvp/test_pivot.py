"""Integrity checks for the level 30 Red and Blue follow-up."""
import json
import unittest

import blue
import pivot as p


class PivotTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(p.MODEL.read_text())

    def test_selection_from_archived_fights(self):
        trained = p.freeze(p.archive)
        self.assertEqual(trained, self.model)
        self.assertEqual(trained['red']['choice'], '4/switch')
        self.assertEqual(trained['rule'], dict(tick=5, covered=96, cues=[[1, 2, 3, 0, 0]]))
        self.assertEqual(trained['blue']['choice'], 'long')

    def test_opening_is_unchanged_and_pivot_does_not_see_the_rival(self):
        baseline = p.rival(p.OPEN)
        for a in p.ARMS:
            kit, plan = p.rival(a)
            change = plan['hybrid'].pop('pivot')
            self.assertEqual((kit, plan), baseline)
            self.assertEqual(set(change), {'tick', 'attack'})
            self.assertGreater(change['tick'], 3)
        with self.assertRaises(ValueError):
            p.rival('2/switch')

    def test_both_seats_and_disjoint_training_and_test_seeds(self):
        red = self.model['red']
        batches = [p.red_schedule(p.ARMS), p.red_schedule(tuple(red['screen'])[:4]),
                   p.trace_schedule(red['choice']), p.blue_schedule(red['choice'], self.model['rule'])]
        batches.extend(p.test_schedule(name, self.model) for name in p.TEST)
        seen = set()
        for games, _ in batches:
            seeds = {g['seed'] for g in games}
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            self.assertEqual(len(games), len({p.key(g) for g in games}))
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(p.key(a)[:-1], p.key(b)[:-1])
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('agents', 'mobile', 'gear'):
                    self.assertEqual(a[field], b[field][::-1])

    def test_blue_change_is_limited_to_a_visible_recheck_in_deep_escape(self):
        for deep, dm in ((False, False), (False, True), (True, True)):
            self.assertEqual(p.policy(deep, dm, self.model), blue.release('frontier', deep, dm))
        kit, plan = p.policy(True, False, self.model)
        recheck = plan['rushRead'].pop('recheck')
        self.assertEqual(recheck, dict(tick=5, delay=6, cues=[[1, 2, 3, 0, 0]]))
        self.assertEqual((kit, plan), p.controls()['previous'])
        self.assertEqual(p.delayed_entry()[1]['rushRead']['tick'], 5)

    def test_invalid_trigger_is_rejected(self):
        rows = p.archive('screen').splitlines()
        i = next(i for i, r in enumerate(rows) if json.loads(r)['candidate'] == 'previous')
        rows[i] = json.dumps(dict(json.loads(rows[i]), rush=None)).encode()
        with self.assertRaisesRegex(ValueError, 'Imitation'):
            p.rank(b'\n'.join(rows), p.ARMS)

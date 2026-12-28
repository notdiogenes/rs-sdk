"""Regression tests for the visible opening experiment."""
import json
import unittest

import blue
import blue_response
import rush_gate as gate


class RushGateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(gate.MODEL.read_text())

    def test_fit_ignores_hp_seat_and_seed_and_rejects_ambiguous_openings(self):
        rows = []
        for n in range(8):
            frames = [[n, 99, 3, 0, 0, 1, 0, 0, 0, 0] for _ in range(11)]
            rows.append([n, gate.RED, n % 2, frames])
        self.assertIsNone(gate.fit(rows[:-1])['tick'])
        self.assertEqual(gate.fit(rows)['tick'], 0)
        other = [[90, 10, 3, 0, 1, 1, 0, 1, 1, 0] for _ in range(11)]
        rows.append([98, 'feint', 0, other])
        self.assertIsNone(gate.fit(rows)['tick'])
        other[3][2] = 2
        self.assertEqual(gate.fit(rows)['tick'], 3)

    def test_rebuild_and_check_choices(self):
        model = gate.select(gate.archive('fit'), gate.archive('validation'))
        self.assertEqual(model, self.model)
        self.assertEqual([v['choice'] for v in model['rules'].values()], ['late', 'early'])

    def test_schedule_has_separate_seeds_and_both_seats(self):
        seeds = set()
        for blocks in (gate.training(gate.FIT, 40, ('frontier',)), gate.VALID, gate.TEST):
            games, _ = gate.schedule(blocks, self.model['rules'])
            self.assertEqual(len(games), len({gate.key(g) for g in games}))
            new = {g['seed'] for g in games}
            self.assertTrue(seeds.isdisjoint(new))
            seeds.update(new)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(gate.key(a)[:-1], gate.key(b)[:-1])
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('agents', 'mobile', 'gear'):
                    self.assertEqual(a[field], b[field][::-1])

    def test_frozen_actors(self):
        rules = self.model['rules']
        for deep in gate.DEPTHS:
            self.assertEqual(gate.actor(deep, True, 'selected', rules), blue.release('frontier', deep, True))
            kit, plan = gate.actor(deep, False, 'selected', rules)
            read = plan.pop('rushRead')
            self.assertEqual((kit, plan), blue.release('frontier', deep, False))
            self.assertEqual(read['freeze'], blue_response.challenger(deep, False)[1]['freeze'])
            self.assertEqual(set(read), {'tick', 'prefixes', 'delay', 'freeze'})
            self.assertEqual(read['tick']+read['delay'], 3 if deep else 7)

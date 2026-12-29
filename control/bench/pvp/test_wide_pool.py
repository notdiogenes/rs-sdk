"""Check the exact safety-50 roster, model provenance and batch compatibility."""
from itertools import product
import json
import unittest

import blue
import pivot
import population
import red_open
import short_reply
import split
import wide_pool as pool


CELLS = tuple(product((False, True), repeat=2))


class WidePoolTest(unittest.TestCase):
    def test_panels_and_unknown_fighters(self):
        self.assertEqual(pool.TEST, ('redDM', 'redEscape', 'priorRed', 'redOpen',
                                     'feint', 'field', 'tri', 'mixed', 'bis'))
        self.assertEqual(pool.TRAIN, (*pool.TEST, 'frontier', 'rush', 'priorBlue'))
        with self.assertRaises(ValueError):
            pool.fighter('other', False, True)

    def test_exact_checkpoint_in_all_modes(self):
        selected = json.loads(split.MODEL.read_text())['final']
        prior = json.loads(population.MODEL.read_text())['final']
        for deep, dm in CELLS:
            for name, role in [('redDM', 'redDM'), ('redEscape', 'redEscape'), ('priorBlue', 'blue')]:
                expected = split.fighter(role, selected[role]['policy'], deep, dm)
                self.assertEqual(pool.fighter(name, deep, dm), expected)
            self.assertEqual(pool.fighter('priorRed', deep, dm),
                             population.entrant('red', prior['red']['policy'], deep, dm))
            self.assertEqual(pool.fighter('redOpen', deep, dm), red_open.policy(deep, dm))
            for name in ('feint', 'field', 'tri', 'mixed', 'bis', 'frontier'):
                self.assertEqual(pool.fighter(name, deep, dm), blue.release(name, deep, dm))
            rush = short_reply.fighter(short_reply.BASE) if deep and not dm else blue.release('frontier', deep, dm)
            self.assertEqual(pool.fighter('rush', deep, dm), rush)

    def test_cached_policies_are_isolated(self):
        kit, policy = pool.fighter('redEscape', True, False)
        kit['worn']['3'] = -1
        policy.pop('network')
        policy['population']['weights'][0][0] = 12345
        clean, fresh = pool.fighter('redEscape', True, False)
        self.assertNotEqual(clean['worn']['3'], -1)
        self.assertIn('network', fresh)
        self.assertNotEqual(fresh['population']['weights'][0][0], 12345)

    def test_schedule_round_trip_in_both_seats(self):
        for deep, dm in CELLS:
            opponents = {name: pool.fighter(name, deep, dm) for name in pool.TRAIN}
            games, nets = pivot.schedule(1, 1, {'candidate': opponents['priorBlue']}, opponents, deep, dm)
            self.assertEqual(len(games), 24)
            for g in games:
                self.assertEqual(g['safety'], 50)
                i = 1 - g['side']
                plan = dict(g['mobile'][i])
                if g['agents'][i] is not None:
                    plan['network'] = nets[g['agents'][i]]
                self.assertEqual((g['gear'][i], plan), opponents[g['rival']])

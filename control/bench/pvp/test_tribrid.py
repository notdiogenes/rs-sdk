import unittest

from arena import fleet_match
from loadouts import CONTENDERS, TRIBRID
from mobile_compare import check_effect
from tribrid import MELEE, SAFETY, initial, schedule


class TribridTests(unittest.TestCase):
    def test_release_and_melee_isolation(self):
        for s in SAFETY:
            gear, entry = fleet_match('tri', s)
            self.assertEqual(gear, [TRIBRID, TRIBRID])
            self.assertEqual(entry['policy'], initial()[s])
            self.assertEqual(entry['policy']['tickRows'], MELEE[str(s)]['tickRows'])
            self.assertEqual(fleet_match('mixed', s)[0], [CONTENDERS['mixed']]*2)
            self.assertNotIn('tri', fleet_match('mixed', s)[1]['policy'])

    def test_side_swap_moves_kit_and_policy_together(self):
        a, b = schedule({50: [initial()[50]]}, {'melee': MELEE['50']}, [123])
        self.assertEqual(a['gear'], [TRIBRID, CONTENDERS['mixed']])
        self.assertEqual(a['gear'], b['gear'][::-1])
        self.assertEqual(a['mobile'], b['mobile'][::-1])
        self.assertEqual(a['seed'], b['seed'])

    def test_charge_requires_all_three_runes(self):
        start = dict(pack=[[0, 554, 800], [1, 556, 200], [2, 565, 400]])
        end = dict(pack=[[0, 554, 797], [1, 556, 197], [2, 565, 397]])
        check_effect(start, {'charge': True}, end)
        end['pack'][1][2] += 1
        with self.assertRaisesRegex(ValueError, 'Charge'):
            check_effect(start, {'charge': True}, end)

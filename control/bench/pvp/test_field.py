import unittest

from arena import fleet_match, round_policy
from field_rl import CONTEXTS, key, schedule
from mobile import check_row


class FieldTests(unittest.TestCase):
    def test_deathmatch_preserves_source_and_disables_all_retreats(self):
        base = dict(flee=35, ahead=[7, 9], close=11, tickRows=[[1, 45, 38, 1]],
                    openingAgainst=dict(weapon=1, plan=dict(flee=15)))
        plan = round_policy(base, True)
        self.assertEqual(plan['tickRows'], [[1, 45, 0, 1]])
        self.assertEqual(plan['openingAgainst']['plan']['flee'], 0)
        self.assertEqual((plan['flee'], plan['close'], plan['ahead']), (0, 0, [0, 0]))
        self.assertEqual(round_policy(base, False)['tickRows'][0][2], 38)

    def test_arena_contexts(self):
        for s, deep, dm in CONTEXTS:
            kits, entry = fleet_match('field', s, deep, dm)
            self.assertTrue(all(k['field'] and k['tribrid'] for k in kits))
            self.assertIn('network', entry['policy'])
            self.assertIn(entry['policy']['field'], ['kite', 'under', 'catch'] + (['hug'] if deep else []))

    def test_comparison_has_identical_seeds_and_opponents(self):
        choices = {key(*c): 'under' for c in CONTEXTS}
        matches = list(schedule(75200000, 6, choices, True))
        for offset in range(0, len(matches), 6):
            group = matches[offset:offset+6]
            self.assertEqual({m['candidate'] for m in group}, {'live', 'base', 'field'})
            self.assertEqual(len({m['seed'] for m in group}), 1)
            for m in group:
                self.assertEqual(m['mobile'][1-m['side']], group[0]['mobile'][1])
                if m['gear'][0]['deathmatch']:
                    self.assertTrue(all(r[2] == 0 for p in m['mobile'] for r in p['tickRows']))

    def test_distance_never_settles_deathmatch(self):
        row = dict(gear=[dict(deep=True)], ticks=4, hp=[50, 50], dead=[False, False], outcome='draw',
                   records=[dict(events=[[4, x, 3753, 50]]) for x in (3107, 3119)])
        check_row(row)
        row['gear'][0]['deathmatch'] = True
        with self.assertRaises(ValueError):
            check_row(row)

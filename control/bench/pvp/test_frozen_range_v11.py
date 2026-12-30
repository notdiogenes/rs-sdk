"""Keep the displayed opponent, Referee draws and release decision in sync."""
import unittest

import frozen_range_v11 as trial
from arena import FLEET_OPPONENTS, fleet_match, round_policy


class FrozenRangeReleaseTest(unittest.TestCase):
    def test_both_seats_match_fleet_in_every_setting(self):
        self.assertEqual(FLEET_OPPONENTS['frozen-range'], 'Tribrid v11 · Frozen Range')
        for cell in trial.ix.CELLS:
            dm = cell.startswith('deathmatch')
            mid = cell.endswith('22')
            games, networks = trial.schedule('interceptor', cell, 1, 1)
            self.assertEqual({g['side'] for g in games}, {0, 1})
            for g in games:
                for i, group, key, version in (
                    (g['side'], 'frozen-range', 'successor', 11),
                    (1-g['side'], 'interceptor', 'rivalPolicy', 10),
                ):
                    gear, bot = fleet_match(group, 50, True, dm, mid)
                    expected = dict(g['mobile'][i], network=networks[g['agents'][i]], adaptive=g['encounter'][key])
                    self.assertEqual(round_policy(bot['policy'], dm), expected)
                    self.assertEqual(bot['generation'], version)
                    # The historical evaluation remains on its original Sara staff.
                    expected_kit = dict(trial.ix.GOONDELF, midReplay=mid)
                    if version == 11:
                        expected_kit['spare'] = 4675
                    self.assertEqual(gear, [expected_kit, expected_kit])
                    self.assertEqual('ice' in expected['adaptive']['pressure'], version == 11)

    def test_reject_other_settings(self):
        for safety, deep in ((0, True), (100, True), (50, False)):
            with self.assertRaises(ValueError):
                fleet_match('frozen-range', safety, deep)

    def test_frozen_results_and_majority_required(self):
        self.assertTrue(trial.report()['passed'])
        rows = trial.common.read(trial.BASE)
        scores = list(trial.scorecards(rows))
        direct = next(s for s in scores if s['panel']=='interceptor' and s['cell']=='all')
        self.assertEqual(direct['starts'], 2048)
        direct['wins'] = direct['starts']//2
        self.assertFalse(trial.qualify(scores, rows)['passed'])

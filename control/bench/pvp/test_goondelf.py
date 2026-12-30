"""Qualification and release checks for Tribrid v9 in Fleet Desk."""
import json
import unittest

from arena import fleet_match, FLEET_OPPONENTS
import goondelf as trial
from sara_replay import entry


class AdaptiveReleaseTest(unittest.TestCase):
    def test_offline_qualification(self):
        trial.report()
        receipts = json.loads((trial.BASE / 'replay.json').read_text())
        self.assertEqual([r['seed'] for r in receipts], list(range(1853000000, 1853000006)))
        self.assertTrue(all(r['auxiliary'] > 0 and r['frames'] > 0 for r in receipts))
        self.assertEqual([r['runner'] for r in receipts], [None]*4 + ['immediate', 'short'])

    def test_fleet_matches_scored_actor(self):
        self.assertEqual(FLEET_OPPONENTS['adaptive'], 'Tribrid v09 · Staff Feint')
        model = trial.frozen()
        for cell in trial.CELLS:
            dm, level = cell.startswith('deathmatch'), int(cell[-2:])
            gear, policy = entry(level, dm)
            expected = trial.v9.prev.v8.fixtures(cell.replace('22', '30'))[0]['selective'][1]
            self.assertEqual(policy, dict(expected, adaptive=model))
            for kit in gear:
                self.assertEqual(kit, dict(trial.GOONDELF, deep=True, deathmatch=dm, midReplay=level == 22))
                self.assertEqual(kit['spare'], 2415)
                self.assertEqual(kit['worn'], dict(zip('0 1 2 3 4 5 7 9 10'.split(),
                    [4089, 2412, 1708, 4151, 2503, 3842, 2497, 778, 3105])))

    def test_unsupported_choices_rejected(self):
        for safety, deep in [(50, False), (0, True), (100, True)]:
            with self.assertRaises(ValueError):
                fleet_match('adaptive', safety, deep)
        with self.assertRaises(ValueError):
            fleet_match('pursuit', 50, True, mid=True)

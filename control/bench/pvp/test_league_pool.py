"""A frozen Red escape opponent belongs in the new pool only once."""
import json
import unittest
from unittest.mock import patch

import arena
import blue
import hybrid
import league_pool
import red_open


HISTORICAL = ('feint', 'field', 'tri', 'mixed', 'bis')
RELEASES = (*HISTORICAL, 'frontier')


def release(name, deep, dm):
    gear, actor = arena.fleet_match(name, 50, deep, dm)
    return dict(gear[1], deep=deep, deathmatch=dm), arena.round_policy(actor['policy'], dm)


class LeaguePoolTest(unittest.TestCase):
    def test_exact_frozen_escape_policies_and_frontier_deathmatch(self):
        saved = json.loads(red_open.MODEL.read_text())
        self.assertEqual(saved['choices'], {
            'escape/1': 'finish/late', 'escape/30': 'rush/late',
            'deathmatch/1': 'frontier/base', 'deathmatch/30': 'frontier/base',
        })
        for deep in (False, True):
            kit, expected = release('frontier', deep, False)
            expected['tickRows'] = [[1, 40, 22, 0], [2, 34, 18, 1], [2, 30, 16, 0],
                                    [1, 26, 12, 1], [2, 22, 8, 1]]
            expected['confirmProtection'] = False
            if deep:
                expected['hybrid'].update(opening='catch', pressure='rush')
            else:
                expected['hybrid'].update(signal='either')
                expected['freeze'] = dict(deathmatch=False, queue='retry', probe=dict(hp=28, skip=0))
                expected['walkUnder']['cover'] = 'whipOpen'
                expected['interventions'] = ['protect', 'dagger']
            self.assertEqual(league_pool.roster(deep, False)['red_open'], (kit, expected))
            self.assertEqual(red_open.policy(deep, True), release('frontier', deep, True))

    def test_unique_rivals_and_unmodified_releases(self):
        for dm in (False, True):
            for deep in (False, True):
                rivals = league_pool.roster(deep, dm)
                expected = set(RELEASES) if dm else {*RELEASES, 'red_open'}
                self.assertEqual(set(rivals), expected)
                self.assertEqual(len({json.dumps(pair, sort_keys=True) for pair in rivals.values()}), len(expected))
                for name in RELEASES:
                    self.assertEqual(rivals[name], release(name, deep, dm))
                if not dm:
                    self.assertEqual(rivals['red_open'], red_open.policy(deep, dm))

    def test_training_can_extract_networks_without_corrupting_pool(self):
        roster = league_pool.roster(True, False)
        roster['red_open'][1].pop('network')
        roster['red_open'][1]['tickRows'][0][1] = 1
        self.assertEqual(roster['frontier'], release('frontier', True, False))
        self.assertEqual(league_pool.roster(True, False)['red_open'], red_open.policy(True, False))

    def test_historical_experiments_keep_their_original_rosters(self):
        league_pool.roster(False, False)
        self.assertEqual(hybrid.opponents('confirm'), HISTORICAL)
        self.assertEqual(blue.HISTORY, RELEASES)
        # The six historical releases stay fixed as new Arena opponents ship.
        self.assertEqual(set(arena.FLEET_OPPONENTS), {*RELEASES, 'rush', 'depth', 'reaper', 'pursuit', 'adaptive', 'interceptor', 'frozen-range', 'timed', 'blue', 'break-contact', 'stride'})
        for version, rivals in [(1, set(RELEASES)), (2, {*RELEASES, 'red'})]:
            games, _ = blue.schedule(version)
            self.assertEqual({g['rival'] for g in games}, rivals)
            self.assertEqual(len(games), 256 * len(rivals))

    def test_duplicate_specialist_is_excluded_by_actor_identity(self):
        with patch.object(red_open, 'policy', return_value=release('field', True, False)):
            self.assertEqual(set(league_pool.roster(True, False)), set(RELEASES))

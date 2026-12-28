"""Ensure the arena plays the policy tested on matched, fresh seeds."""
import json
import unittest

from arena import fleet_match, round_policy
from arena_ratings import SETTINGS
from frontier import CASES, SEEDS, schedule
from run import HERE


class FrontierTest(unittest.TestCase):
    def test_safety_50_release_and_swapped_seats(self):
        games, networks = schedule('confirm', ['punish'])
        self.assertEqual(len(games), 4 * SEEDS['confirm'][1] * len(CASES) * 2)
        checked = set()
        for a, b in zip(games[::2], games[1::2], strict=True):
            for k in ('seed', 'candidate', 'rival'):
                self.assertEqual(a[k], b[k])
            self.assertEqual([a['side'], b['side']], [0, 1])
            for k in ('gear', 'mobile', 'agents'):
                self.assertEqual(a[k], b[k][::-1])
            gear = a['gear'][0]
            deep, dm = gear['deep'], gear['deathmatch']
            if (deep, dm) not in checked:
                kits, release = fleet_match('frontier', 50, deep, dm)
                self.assertEqual(dict(kits[1], deep=deep, deathmatch=dm), gear)
                plan = dict(a['mobile'][0], network=networks[a['agents'][0]])
                self.assertEqual(round_policy(release['policy'], dm), plan)
                checked.add((deep, dm))
        self.assertEqual(len(checked), 4)

    def test_release_uses_the_selected_tactical_opening(self):
        for s, mode in SETTINGS:
            for deep in (False, True):
                dm = mode == 'deathmatch'
                gear, actor = fleet_match('frontier', s, deep, dm)
                tactical, parent = fleet_match('field', s, deep, dm)
                self.assertEqual(gear, tactical)
                self.assertEqual(actor['generation'], 4)
                plan = actor['policy']
                self.assertEqual(plan['hybrid']['opening'], parent['policy']['field'])
                self.assertEqual(plan['confirmProtection'], not dm)
                self.assertEqual(plan['freeze']['deathmatch'], dm)
                self.assertEqual(plan['walkUnder']['safety'], s)

    def test_paired_results_cover_both_modes(self):
        pilot = json.loads((HERE/'frontier-pilot.json').read_text())
        data = json.loads((HERE/'frontier-confirm.json').read_text())
        self.assertLess(pilot['firstSeed']+4*pilot['seedsPerDepth']-1, data['firstSeed'])
        self.assertEqual(data['starts'], 4096)
        for mode in ('escape', 'deathmatch'):
            for group, result in data[mode].items():
                scores = result['scores']
                for row in scores.values():
                    self.assertEqual(row['starts'], 640 if group == 'arena' else 128)
                    self.assertLessEqual(row['attackInputs'], row['inputs'])
                    self.assertLessEqual(row['inputs'], row['ticks'])
                    if group in ('wave', 'weave'):
                        self.assertGreater(row['wave']['rolls'], 0)
                        self.assertLessEqual(row['wave']['protected'], row['wave']['rolls'])

    def test_manual_cast_holdout_is_disjoint_and_has_paired_controls(self):
        stages = ['confirm', 'spells', 'verify']
        end = 0
        for stage in stages:
            data = json.loads((HERE/f'frontier-{stage}.json').read_text())
            start, count = SEEDS[stage]
            self.assertEqual((data['firstSeed'], data['seedsPerDepth']), (start, count))
            self.assertGreaterEqual(start, end)
            end = start + 4*count
        self.assertEqual(data['starts'], 2048)
        for mode in ('escape', 'deathmatch'):
            for rival in ('wave', 'weave'):
                block = data[mode][rival]
                scores = block['scores']
                self.assertEqual(set(scores), {'guarded', 'clock', 'counter', 'punish'})
                for k in ('guarded', 'clock', 'counter'):
                    diff = scores['punish']['wins'] - scores[k]['wins']
                    self.assertEqual(block['paired']['punish-'+k]['winPct']['delta'], diff*100/128)

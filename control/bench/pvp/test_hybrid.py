"""Guard paired hybrid evaluation and the visibility boundary."""
import json
import unittest
from copy import deepcopy

from arena import fleet_match, round_policy
from arena_ratings import FIRST, COUNT, SETTINGS
from run import HERE
from hybrid import guarded_policy, opponents, GROUPS, MODES, PANELS, PARENTS, schedule
from hybrid_report import build, qualifies, select, summary, totals, validate


class HybridTest(unittest.TestCase):
    def test_fresh_balanced_schedule(self):
        seen = set(range(FIRST, FIRST+COUNT*2*len(SETTINGS)))
        for panel, (first, count) in PANELS.items():
            actors = ('hybrid', *PARENTS)
            games, nets = schedule(panel, actors)
            seeds = {g['seed'] for g in games}
            self.assertEqual(seeds, set(range(first, first+4*count)))
            self.assertTrue(seen.isdisjoint(seeds))
            seen.update(seeds)
            self.assertEqual(len(games), count*4*2*len(actors)*len(opponents(panel)))
            self.assertEqual(nets['hybrid'], nets['feint'])
            for g, h in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((g['side'], h['side']), (0, 1))
                self.assertEqual(g['seed'], h['seed'])
                for k in ('gear', 'mobile', 'agents'):
                    self.assertEqual(g[k], h[k][::-1])

    def test_both_arms_share_frozen_kit_and_base(self):
        games, nets = schedule('pilot', ['hybrid'])
        for g in games[::120]:
            deep, dm = (g['gear'][0][k] for k in ('deep', 'deathmatch'))
            gear, parent = fleet_match('feint', 50, deep, dm)
            _, tactical = fleet_match('field', 50, deep, dm)
            plan = round_policy(parent['policy'], dm)
            self.assertEqual(g['gear'][0], dict(gear[1], deep=deep, deathmatch=dm))
            self.assertEqual(dict(g['mobile'][0], network=nets['hybrid']),
                             dict(plan, hybrid=dict(opening=tactical['policy']['field'], signal='weapon'),
                                  confirmProtection=not dm))
            for k, v in round_policy(tactical['policy'], dm).items():
                if k == 'network':
                    self.assertEqual(dict(v, opponent=plan[k]['opponent']), plan[k])
                elif k != 'field':
                    self.assertEqual(v, plan[k])

    def test_weight_time_and_count_mutual_as_no_win(self):
        a = dict(dead=[False, True], ticks=10, result='ko', direct=[20, 12], poison=[4, 0])
        b = dict(a, dead=[True, True], ticks=30, direct=[12, 13], poison=[0, 0])
        c = summary(totals([a, b]))
        self.assertEqual((c['winPct'], c['survivalPct'], c['mutual']), (50., 50., 1))
        self.assertEqual((c['dps'], c['withPoison']), (2., 2.25))

    def test_reject_missing_duplicate_and_seat_error(self):
        actors = ['feint']
        games, _ = schedule('pilot', actors)
        rows = [dict(seed=g['seed'], candidate='feint', side=g['side'], rival=g['rival'],
                     ticks=25, result='ko', dead=[False, True][::1-2*g['side']],
                     direct=[99, 7][::1-2*g['side']], poison=[0, 0]) for g in games]
        result = build(rows, 'pilot', actors)
        for m in MODES:
            self.assertEqual(result[m]['scores']['feint']['winPct'], 50.)
        bad = deepcopy(rows)
        bad[0]['ticks'] += 1
        for panel in (bad, rows[1:], rows+[rows[0]]):
            with self.assertRaises(ValueError):
                validate(panel, 'pilot', actors)

    def test_local_policy_is_the_evaluated_actor(self):
        games, nets = schedule('confirm', ['guarded'])
        for g in games[::640]:
            deep, dm = (g['gear'][0][k] for k in ('deep', 'deathmatch'))
            kit, policy = guarded_policy(deep, dm)
            self.assertEqual(kit, g['gear'][0])
            self.assertEqual(policy, dict(g['mobile'][0], network=nets['guarded']))
            self.assertNotIn('rival', policy)

    def test_confirmed_selection_and_regression_checks(self):
        screen = json.loads((HERE/'hybrid-screen.json').read_text())
        confirmation = json.loads((HERE/'hybrid-confirm.json').read_text())
        for mode in MODES:
            scores = confirmation[mode]['scores']
            self.assertEqual(select(screen[mode]['scores']), 'guarded')
            self.assertTrue(qualifies(scores))
            for entry in scores.values():
                self.assertEqual(entry['starts'], 1280)
                for metric in ('wins', 'losses', 'mutual', 'exits', 'separation', 'dealt', 'ticks'):
                    self.assertEqual(entry[metric], sum(r[metric] for r in entry['against'].values()))
                    self.assertEqual(entry[metric], entry['shallow'][metric] + entry['deep'][metric])
                self.assertEqual(entry['dps'], round(entry['dealt'] / (entry['ticks'] * .4), 6))
            for group in ('mixed', 'bis'):
                self.assertEqual(scores['guarded']['against'][group]['wins'],
                                 scores['field']['against'][group]['wins'])
                worse = deepcopy(scores)
                worse['guarded']['against'][group]['wins'] -= 1
                self.assertFalse(qualifies(worse))
            worse = deepcopy(scores)
            worse['guarded']['tribrids']['wins'] = scores['hybrid']['tribrids']['wins'] - 1
            self.assertFalse(qualifies(worse))

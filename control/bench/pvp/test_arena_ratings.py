"""Check the rated lineup, frozen Whip Feint, scoring and both seat orders."""
import unittest

import numpy as np

from arena import FLEET_OPPONENTS, OBSERVED, fleet_ladder, fleet_match, fleet_seeds, round_policy
from arena_ratings import COUNT, GROUPS, PAIRS, SETTINGS, elo, schedule, summarize
from style_rl import HERE, NETWORKS, load, matches, schedule as style


class ArenaRatingsTest(unittest.TestCase):
    def test_specialist_releases_match_frozen_fighters(self):
        import permanent
        from arena_releases import releases

        self.assertEqual(releases(), load(HERE/'arena-releases-model.json'))
        for cell in permanent.CELLS:
            deep = cell.endswith('30')
            dm = cell.startswith('deathmatch')
            _, ids = permanent.frozen(cell)
            for ver, name in enumerate(('rush', 'depth', 'reaper'), 5):
                gear, bot = fleet_match(name, 50, deep, dm)
                self.assertEqual((bot['selection'], bot['generation']), (name, ver))
                self.assertEqual(gear[0], gear[1])
                actor = (dict(gear[1], deep=deep, deathmatch=dm), round_policy(bot['policy'], dm))
                historical = 'population-red-g2-alt1' if name == 'reaper' else name
                self.assertEqual(permanent.digest(actor), ids[historical])

    def test_specialists_honor_safety_and_rush_scope(self):
        for safety, mode in SETTINGS:
            for deep in (False, True):
                dm = mode == 'deathmatch'
                def plan(group):
                    return round_policy(fleet_match(group, safety, deep, dm)[1]['policy'], dm)
                base = plan('frontier')
                rush = plan('rush')
                if deep and not dm:
                    self.assertIn('rushRead', rush)
                else:
                    self.assertEqual(rush, base)
                for name in ('rush', 'depth', 'reaper'):
                    actor = plan(name)
                    self.assertEqual(actor['walkUnder']['safety'], safety)
                    if safety != 50:
                        self.assertEqual(actor['tickRows'], base['tickRows'])
                    if dm:
                        self.assertFalse(any(row[2] for row in actor['tickRows']))

    def test_all_fleet_opponents_have_matching_starting_gear(self):
        from loadouts import BIS

        for group in FLEET_OPPONENTS:
            settings = ((50, True, dm, mid) for dm in (False, True) for mid in (False, True)) if group in OBSERVED else (
                (safety, deep, mode == 'deathmatch', False) for safety, mode in SETTINGS for deep in (False, True))
            for safety, deep, dm, mid in settings:
                with self.subTest(group=group, safety=safety, deep=deep, dm=dm, mid=mid):
                    gear, _ = fleet_match(group, safety, deep, dm, mid)
                    self.assertEqual(gear[0], gear[1])
                    if group == 'bis':
                        self.assertEqual(gear, [BIS, BIS])

    def test_prepared_saves_cover_all_fleet_loadouts(self):
        seeds = list(fleet_seeds())
        for group in FLEET_OPPONENTS:
            if group in OBSERVED:
                for mid in (False, True):
                    gear, _ = fleet_match(group, 50, True, mid=mid)
                    self.assertIn(dict(gear=[dict(k, deep=True) for k in gear]), seeds)
                continue
            for safety, mode in SETTINGS:
                for deep in (False, True):
                    gear, _ = fleet_match(group, safety, deep, mode == 'deathmatch')
                    self.assertIn(dict(gear=[dict(k, deep=deep) for k in gear]), seeds)

    def test_champion_matches_trained_configuration(self):
        game = style(next(matches('test')), 'latest', load(HERE/'style-champion.json'))
        gear, opponent = fleet_match('feint', 50, True, False)
        self.assertEqual(opponent['policy'], dict(game['mobile'][0], network=NETWORKS[game['agents'][0]]))
        self.assertEqual([dict(k, deep=True, deathmatch=False) for k in gear], game['gear'])

    def test_schedule_uses_both_seats_and_real_policies(self):
        seen = set()
        self.assertEqual(tuple(FLEET_OPPONENTS), ('stride', 'break-contact', 'blue', 'timed', 'frozen-range', 'interceptor', 'adaptive', *GROUPS))
        for s, mode in SETTINGS:
            games, nets = schedule(s, mode)
            self.assertEqual(len(games), len(PAIRS)*COUNT*4)
            seeds = {m['seed'] for m in games}
            self.assertTrue(seen.isdisjoint(seeds))
            self.assertEqual(len(seeds), COUNT*2)
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual(a['seed'], b['seed'])
                for key in ('agents', 'mobile', 'gear'):
                    self.assertEqual(a[key], b[key][::-1])
            for m in games[:20]+games[-20:]:
                deep = m['gear'][0]['deep']
                dm = mode == 'deathmatch'
                names = [m['candidate'], m['rival']][::1-2*m['side']]
                for i, name in enumerate(names):
                    kit, actor = fleet_match(name, s, deep, dm)
                    self.assertEqual(m['gear'][i], dict(kit[1], deep=deep, deathmatch=dm))
                    plan = dict(m['mobile'][i])
                    agent = m['agents'][i]
                    if agent:
                        plan['network'] = nets[agent]
                    self.assertEqual(plan, round_policy(actor['policy'], dm))
                    if name == 'feint':
                        self.assertEqual(plan['freeze']['deathmatch'], dm)
                        self.assertEqual(plan['walkUnder']['safety'], s)
                        if dm:
                            self.assertTrue(all(not row[2] for row in plan['tickRows']))

    def test_elo_is_centered_and_symmetric(self):
        center = 5*(len(GROUPS)-1)
        neutral, skew = elo(np.array([[center]*len(GROUPS),
                                      [center+15, center-15]+[center]*(len(GROUPS)-2)]), 10)
        np.testing.assert_allclose(neutral, 1500)
        self.assertGreater(skew[0], 1500)
        self.assertAlmostEqual(skew[0]+skew[1], 3000)
        self.assertAlmostEqual(skew.mean(), 1500)

    def test_draws_and_bad_rows(self):
        games, _ = schedule(50, 'escape')
        rows = [[m['seed'], m['candidate'], m['rival'], m['side'], 'exit', False, False, 12] for m in games]
        rows[0][-4:] = ['ko', True, True, 10]
        r = summarize(rows, 50, 'escape')
        self.assertTrue(all(v['elo'] == 1500 and v['draws'] == COUNT*4*(len(GROUPS)-1) for v in r['scores'].values()))
        with self.assertRaises(ValueError):
            summarize(rows[:-1], 50, 'escape')
        rows[0][3] = 1
        with self.assertRaises(ValueError):
            summarize(rows, 50, 'escape')

    def test_versioned_roster(self):
        from arena import RELEASES

        ladder = fleet_ladder()
        names = ladder['names']
        self.assertIn(ladder['frontier'], names)
        versions = set()
        codenames = set()
        for key, label in names.items():
            self.assertRegex(label, r'^(Melee|Tribrid) v[0-9]{2} · [A-Z][a-zA-Z ]+$')
            version, codename = label.split(' · ')
            self.assertNotIn('Frontier', codename)
            self.assertNotIn(codename, codenames)
            self.assertNotIn(version, versions)
            codenames.add(codename)
            versions.add(version)
            if key in OBSERVED or key in RELEASES:
                release = OBSERVED[key][0] if key in OBSERVED else RELEASES[key]
                self.assertEqual(version, f'Tribrid v{release:02d}')

    def test_published_ladders_match_aggregate_scores(self):
        report = load(HERE/'arena-tournament.json')
        display = fleet_ladder()
        self.assertEqual(display['names'], FLEET_OPPONENTS)
        for s, mode in SETTINGS:
            block = report[mode][str(s)]
            points = dict.fromkeys(GROUPS, 0.)
            for a, b in PAIRS:
                for depth in ('1', '30'):
                    c = block['pairs'][a+'-'+b][depth]
                    self.assertEqual(sum(c.values()), COUNT*2)
                    draws = c['draw']+c['exit']+c['mutual']
                    points[a] += c['wins']+draws/2
                    points[b] += c['losses']+draws/2
                    if mode == 'deathmatch':
                        self.assertEqual(c['exit']+c['draw'], 0)
            values = elo(list(points.values()), 4*COUNT)[0]
            for k, rating in zip(GROUPS, values, strict=True):
                c = block['scores'][k]
                self.assertEqual(c['elo'], round(rating))
                self.assertEqual(c['wins']+c['draws']/2, points[k])
                self.assertEqual(c['elo'], display['ratings'][mode][str(s)][k])

"""Schedule balance, paired scoring and rejection of incomplete tournament logs."""
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from arena import fleet_match, round_policy
from referee import build, fingerprints, fixtures, require_fresh, schedule, validate


def examples():
    for (seed, a, b, side), (_, _) in fixtures(101, 2):
        yield dict(seed=seed, candidate=a, rival=b, side=side, dead=[False, True],
                   ticks=10, result='ko', direct=[12, 4], poison=[1, 2])


class RefereeTest(unittest.TestCase):
    def test_overlap(self):
        import blue
        import red
        for trainer in (blue, red):
            for start in trainer.START.values():
                with self.assertRaises(ValueError):
                    require_fresh(start-3, 1)
                with self.assertRaises(ValueError):
                    require_fresh(start+4*trainer.COUNT-1, 1)

    def test_schedule_uses_release_in_both_seats(self):
        def challenger(deep, dm):
            return dict(deep=deep, deathmatch=dm), dict(network=[deep, dm])

        policy = SimpleNamespace(policy=challenger, initial=challenger, ablation=challenger)
        with patch.dict('sys.modules', blue=policy, red=policy):
            games, nets = schedule(101, 2)
        frozen = fingerprints(games, nets)
        self.assertEqual(len(frozen), 4)
        for actors in frozen.values():
            self.assertEqual(actors['blue'], actors['blue1'])
            self.assertNotEqual(actors['blue'], actors['frontier'])
        self.assertEqual(len(games), 2*2*2*2*28)
        self.assertEqual({g['seed'] for g in games}, set(range(101, 109)))
        for a, b in zip(games[::2], games[1::2], strict=True):
            self.assertEqual((a['side'], b['side']), (0, 1))
            self.assertEqual(a['seed'], b['seed'])
            for k in ('gear', 'mobile', 'agents'):
                self.assertEqual(a[k], b[k][::-1])
            if a['candidate'] == 'blue' and a['rival'] == 'frontier':
                deep, dm = (a['gear'][1][k] for k in ('deep', 'deathmatch'))
                gear, actor = fleet_match('frontier', 50, deep, dm)
                self.assertEqual(a['gear'][1], dict(gear[1], deep=deep, deathmatch=dm))
                self.assertEqual(dict(a['mobile'][1], network=nets[a['agents'][1]]),
                                 round_policy(actor['policy'], dm))
                self.assertEqual(nets[a['agents'][0]], [deep, dm])

    def test_rejects_invalid_runs(self):
        rows = list(examples())
        for panel in (rows[:-1], rows + [rows[0]], rows + [dict(rows[0], seed=99)],
                      [*rows[:-1], dict(rows[-1], result='exit', dead=[False, False])],
                      [dict(rows[0], result='draw', dead=[False, False]), *rows[1:]]):
            with self.assertRaises(ValueError):
                validate(panel, 101, 2)

    def test_mutual_death_escape_and_paired_differences(self):
        rows = list(examples())
        for row in rows:
            if row['candidate'] == 'blue' and row['seed'] <= 104:
                row.update(dead=[False, False], result='exit')
            if row['candidate'] == 'red' and row['seed'] >= 105:
                row.update(dead=[True, True])
        report = build(reversed(rows), 101, 2)
        dm, esc = report['deathmatch'], report['escape']
        red = dm['panel']['red']
        self.assertEqual((red['starts'], red['draws'], red['survivalPct']), (40, 40, 0))
        self.assertEqual(esc['panel']['blue']['utility50'], .8)
        self.assertEqual(esc['differences']['blue-frontier']['winPct']['interval95'], [-100, -100])
        self.assertEqual(dm['differences']['red-frontier']['utility50']['delta'], -1.8)
        self.assertEqual(esc['differences']['blue-blue1']['utility50']['delta'], -1)
        self.assertEqual(dm['panel']['blue1']['starts'], 40)
        self.assertEqual(esc['differences']['blue-ablation']['utility50']['delta'], -1)
        duel = dm['direct']['blue-frontier']
        self.assertEqual((duel['wins'], duel['dps'], duel['incomingDps']), (8, 3, 1))
        self.assertEqual(duel['difference']['dps']['delta'], 2)
        self.assertEqual(duel['difference']['utility50']['interval95'], [1.8, 1.8])

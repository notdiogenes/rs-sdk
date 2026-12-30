"""Release routing, paired schedule and replay checks for Pursuit."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import arena
import arena_ratings
import permanent as v1
import pursuit_v8 as v8
import pursuit_v8_report as report


class PursuitTest(unittest.TestCase):
    def test_released_fighter_matches_candidate_and_all_fallbacks(self):
        self.assertEqual(arena.FLEET_OPPONENTS['pursuit'], 'Tribrid v08 · Pursuit')
        for cell in v1.CELLS:
            deep, dm = cell.endswith('30'), cell.startswith('deathmatch')
            candidate = v8.fixtures(cell)[0]['selective']
            for safety in (0, 50, 100):
                gear, bot = arena.fleet_match('pursuit', safety, deep, dm)
                base, frontier = arena.fleet_match('frontier', safety, deep, dm)
                self.assertEqual(gear, base)
                self.assertEqual(bot['generation'], 8)
                if cell == 'escape30' and safety == 50:
                    self.assertEqual(bot['policy'], dict(frontier['policy'], chase='selective'))
                else:
                    self.assertEqual(bot['policy'], frontier['policy'])
                if safety == 50:
                    actor = (dict(gear[1], deep=deep, deathmatch=dm), arena.round_policy(bot['policy'], dm))
                    self.assertEqual(v1.digest(actor), v1.digest(candidate))

    def test_schedule_and_release_checks(self):
        v8.audit()
        checks = report.report(v8.BASE, True)
        self.assertEqual(checks, dict(balanced=True, original=True, escape=True, escape30=True))
        receipts = json.loads((v8.BASE/'replay.json').read_text())
        self.assertEqual([r['runner'] for r in receipts], list(report.race.RUNNERS))
        for r in receipts:
            self.assertEqual(r['onset'] <= 10, r['runner'] == 'immediate')
            self.assertTrue(r['onset'] <= r['attempts'][0] <= r['attempts'][-1] < r['frames'])

    def test_control_identity(self):
        rows = [row for j, start in enumerate(v8.RACES, 1)
                for row in report.load_runners(v8.BASE/f'runners-{j}.csv.gz', start)]
        controls = {(r['seed'], r['side'], r['runner'], r['prayer'], r['strategy']):r for r in rows}
        for r in rows:
            if r['strategy'] != 'selective':
                continue
            reference = 'repeatReserve' if r['runner']=='immediate' else 'repeat'
            other = controls[r['seed'], r['side'], r['runner'], r['prayer'], reference]
            self.assertEqual(r, dict(other, strategy='selective'))

    def test_rating_aliases_keep_both_seats_and_ordered_policies(self):
        games, nets = arena_ratings.schedule(50, 'escape', count=1)
        # Resolve both seats independently, ignoring display names. A unique
        # synthetic tick count catches accidental reuse of a different fight.
        def fingerprint(m):
            return json.dumps([m['seed'], m['gear'], m['mobile'], [nets.get(a) for a in m['agents']]],
                              sort_keys=True)

        expected = {fingerprint(m): i+1 for i, m in enumerate(games)}

        def episodes(folder, matches, jobs, size, networks):
            self.assertEqual(len(matches), len(expected))
            self.assertLess(len(matches), len(games))
            for m in matches:
                yield m, dict(outcome='exit', dead=[False, False], ticks=expected[fingerprint(m)])

        with TemporaryDirectory() as out, patch.object(arena_ratings, 'episodes', episodes):
            arena_ratings.collect(Path(out), 50, 'escape', 1, count=1)
            rows = json.loads((Path(out)/'escape-50.json').read_text())
        for m, row in zip(games, rows, strict=True):
            self.assertEqual(row[:4], [m[k] for k in ('seed', 'candidate', 'rival', 'side')])
            self.assertEqual(row[-1], expected[fingerprint(m)])

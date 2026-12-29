import csv
import unittest

import breakaway
from breakaway_report import check, load
from chase_timing import ARMS, BASE, BLOCKS, NEW, prior_seeds, report


class TimingTest(unittest.TestCase):
    def test_original_fixtures_match(self):
        for level in BLOCKS:
            old, nets = breakaway.schedule(level, 1590000000, 1)
            games, current = breakaway.schedule(level, 1590000000, 1, ARMS)
            self.assertEqual(games[:len(old)], old)
            self.assertEqual({k: current[k] for k in nets}, nets)
            self.assertEqual(current[NEW], nets['repeat'])
            self.assertEqual(len(games), 36)
            for old, new in zip(games[6:12], games[-6:], strict=True):
                self.assertEqual(new['breakaway']['strategy'], NEW)
                for k in ('seed', 'gear', 'mobile', 'rival', 'side', 'safety'):
                    self.assertEqual(new[k], old[k])

    def test_new_seeds_and_complete_schedule(self):
        seen = prior_seeds()
        self.assertEqual(len(seen), 480)
        for level, blocks in BLOCKS.items():
            for j, (start, n) in enumerate(blocks, 1):
                rows = load(BASE/f'level{level}-{j}.csv.gz')
                check(rows, start, n, ARMS)
                seeds = {r['seed'] for r in rows}
                self.assertFalse(seen & seeds)
                seen.update(seeds)
                with self.assertRaisesRegex(ValueError, 'Schedule mismatch'):
                    check([rows[1], *rows[1:]], start, n, ARMS)
        self.assertEqual(len(seen), 960)

    def test_archive(self):
        report(BASE, True)

    def test_paired_effects_match_outcome_transitions(self):
        def table(name):
            with (BASE / name).open() as f:
                return list(csv.DictReader(f))

        changes = table('effects.csv')
        switches = table('transitions.csv')
        for row in changes:
            if row['metric'] != 'score100':
                continue
            group = [s for s in switches if all(s[k] == row[k]
                     for k in ('level', 'runner', 'strategy', 'control'))]
            n = sum(int(s['starts']) for s in group)
            self.assertEqual(n, int(row['starts']))

            def points(outcome):
                return {'win': 180, 'death': 0, 'mutual': 0}.get(outcome, 80)

            gain = sum(int(s['starts'])*(points(s['after']) - points(s['before'])) for s in group)
            self.assertAlmostEqual(gain/n, float(row['deltaPP']), delta=0.0000051)

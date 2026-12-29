"""The new composite may only use level and rules, with the v1 roster fixed."""
import csv
from pathlib import Path
import tempfile
import unittest

import frontier_ii as f
import frontier_ii_report as report
import permanent as v1


class FrontierIITest(unittest.TestCase):
    def test_selection_matches_first_v1_leader(self):
        leaders = {}
        with (v1.BASE/'scores.csv').open() as stream:
            for row in csv.DictReader(stream):
                if row['mode'] in v1.CELLS and row['block']=='pooled' and row['rank']=='1':
                    leaders.setdefault(row['mode'], row['model'])
        self.assertEqual(f.ROUTES, leaders)
        for cell, name in leaders.items():
            plan = f.entrant(cell.endswith('30'), cell.startswith('deathmatch'))
            self.assertEqual(v1.digest(plan), v1.frozen(cell)[1][name])

    def test_fresh_paired_slots_and_aliases(self):
        seen = set()
        for panel, first in f.FIRST.items():
            for i, cell in enumerate(v1.CELLS):
                start = first+i*10000
                seeds = set(range(start, start+f.COUNTS[panel]))
                self.assertFalse(seen & seeds)
                seen.update(seeds)
        meta, slots, x = report.read(f.BASE, 'fixed', 'escape30')
        self.assertEqual(slots, list(v1.FIELD))
        self.assertEqual(meta['seeds'], 32)
        self.assertTrue((x[:, :, :, 0] == 2).all())
        self.assertTrue((x[0] == x[f.RACERS.index('rush')]).all())

    def test_reject_missing_or_duplicate_fight(self):
        filename = 'fixed-escape1.jsonl.gz'
        rows = v1.read_rows(f.BASE/filename)
        with tempfile.TemporaryDirectory() as tmp:
            for invalid in (rows[1:], rows+[rows[0]]):
                (Path(tmp)/filename).write_bytes(v1.compressed(invalid))
                with self.assertRaises(ValueError):
                    report.read(Path(tmp), 'fixed', 'escape1')

    def test_score_and_paired_intervals(self):
        _, slots, x = report.read(f.BASE, 'fixed', 'escape1')
        cards, rivals, pairs = [], [], []
        report.summarize(slots, [x[:, None]], 32, dict(mode='escape1'), cards, rivals, pairs)
        for card in cards:
            self.assertEqual(card['starts'], 704)
            self.assertAlmostEqual(card['score'], (card['wins']+.8*(704-card['deaths']))/704, places=5)
        for pair in pairs:
            c = cards[f.RACERS.index(pair['control'])]
            for key in ('winPct', 'survivalPct', 'score', 'netDps'):
                self.assertAlmostEqual(pair[key], cards[0][key]-c[key], places=5)
                self.assertLessEqual(pair[key+'Low'], pair[key+'High'])

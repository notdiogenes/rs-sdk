import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_population as p


class PopulationTests(unittest.TestCase):
    def setUp(self):
        self.clusters = [[i] for i in range(7)] + [list(range(7, 35))]
        self.ledger = [[0, 0] for _ in range(35)]

    def test_balance_both_seats_and_coverage(self):
        for i in range(p.N):
            pairs, sources = p.plan(i, p.START, self.clusters, self.ledger)
            self.assertEqual(p.BATCH, len(pairs) * 2)
            groups = {i: k for k, group in enumerate(self.clusters) for i in group}
            covered = []
            for k, kind in enumerate(sources):
                drawn = pairs[k * 4 : k * 4 + 4]
                if k % 4 == 0:
                    self.assertCountEqual(sources[k : k + 4], p.SOURCES)
                if kind == "self":
                    self.assertEqual(drawn, [-1] * 4)
                elif kind == "peer":
                    self.assertCountEqual(drawn, set(range(30, 35)) - {30 + i})
                elif kind == "coverage":
                    covered.extend(groups[q] for q in drawn)
                else:
                    self.assertTrue(all(0 <= q < 35 for q in drawn))
                if k % 8 == 7:
                    self.assertCountEqual(covered, range(8))
                    covered.clear()

    def test_difficulty_and_deterministic_replay(self):
        ledger = [[10000, 10000 if j == 2 else 0] for j in range(35)]
        pairs, sources = p.plan(1, p.START, self.clusters, ledger)
        self.assertEqual((pairs, sources), p.plan(1, p.START, self.clusters, ledger))
        other, schedule = p.plan(1, p.START, self.clusters, self.ledger)
        self.assertEqual(sources, schedule)
        for k, index in enumerate(pairs):
            if sources[k // 4] == "challenge":
                self.assertEqual(index, 2)
            else:
                self.assertEqual(index, other[k])
        with self.assertRaises(ValueError):
            p.plan(1, p.START, self.clusters, self.ledger[:-1])

    def test_history_excludes_self(self):
        receipt = {"rows": [{"training": {"score": s}} for s in [0, 1, 0.25, 0.5]]}
        p.record(self.ledger, receipt, [-1, 4])
        self.assertEqual(self.ledger[4], [2, 1.25])
        self.assertEqual(sum(n for n, _ in self.ledger), 2)

    def test_cluster_ties(self):
        sample = [[i] * 1344 for i in range(8)]
        groups = p.groups(sample + [sample[2]])
        self.assertIn([2, 8], groups)
        self.assertEqual(len(groups), 8)
        with self.assertRaises(ValueError):
            p.groups([sample[1]] * 8)

    def test_detect_changed_draw_or_receipt(self):
        batch = p.z.read(p.BASE / "extensions-0.json.gz")[0]
        profiles = p.z.read(p.BASE / "founders.json.gz")
        pairs, sources = p.plan(0, p.START, p.groups(profiles), self.ledger)

        def check():
            p.check(batch, 0, p.START, batch["previous"], pairs, sources, batch["pool"])

        check()
        k = next(i for i, x in enumerate(pairs) if x >= 0)
        batch["rows"][2 * k + 1]["training"]["rivalIndex"] = -1
        with self.assertRaisesRegex(ValueError, "Wrong population"):
            check()
        batch["pairs"][k] = -1
        with self.assertRaisesRegex(ValueError, "sampling changed"):
            check()

    def test_frozen_cohort_immutable(self):
        with TemporaryDirectory() as tmp:
            dest = Path(tmp)
            p.freeze(dest, p.END, [1])
            p.freeze(dest, p.END, [1])
            with self.assertRaisesRegex(ValueError, "frozen pool changed"):
                p.freeze(dest, p.END, [2])
            self.assertEqual(p.z.read(p.snapshots(dest, p.END)), [1])

    def test_complete_population_restores(self):
        learners, pool, clusters, ledgers = p.restore()
        self.assertEqual(len(pool), 65)
        self.assertEqual(pool[-p.N :], [s["model"] for s in learners])
        self.assertEqual(sorted(i for g in clusters for i in g), list(range(65)))
        for i, ledger in enumerate(ledgers):
            self.assertEqual(sum(n for n, _ in ledger), 3 * (p.END - p.START) // 4)
            self.assertEqual(ledger[-5:], [[0, 0]] * 5)
            pairs, _ = p.plan(i, p.END, clusters, ledger)
            self.assertEqual(len(pairs) * 2, p.BATCH)

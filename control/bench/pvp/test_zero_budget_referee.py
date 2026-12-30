"""Tests of the fixed budget study design and its paired bootstrap."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import zero_budget_referee as trial


class BudgetRefereeTest(unittest.TestCase):
    def test_holdout(self):
        held = trial.check_split(trial.DESIGN)
        self.assertEqual(len(held), 256)
        self.assertEqual(min(held), 3_670_000_000)
        for bad in (
            trial.systems.DESIGN,
            trial.systems.prior.DESIGN,
            trial.stage.blocks("after"),
            [trial.bt.blocks(3_900_030_000 + 500 * b, 32) for b in range(2)],
        ):
            with self.assertRaises(ValueError):
                trial.check_split(bad)

    def test_separate_stages_preserve_common_schedule(self):
        names = [f"{name}{i}" for name in trial.STAGES for i in range(5)]
        design = list(trial.stage.fixtures(trial.DESIGN, names))
        self.assertEqual(len(set(design)), 8192)
        cell, first, count = trial.DESIGN[0][0]
        actual = []
        for name in trial.STAGES:
            models = {f"{name}{i}": {} for i in range(5)}
            games, _ = trial.schedule(name, models, cell, first, count)
            actual.extend((0, cell, g["seed"], g["candidate"], g["side"]) for g in games)
        self.assertEqual(sorted(actual), sorted(k for k in design if k[:2] == (0, cell)))

    def test_join_rejects_duplicates_and_missing_rows(self):
        r = {"block": 0, "cell": "escape30", "seed": 3_670_000_000, "arm": "mirror", "side": 0}
        with self.assertRaisesRegex(ValueError, "Repeated"):
            trial.ordered([[r], [r]], {})
        with self.assertRaisesRegex(ValueError, "Missing"):
            trial.ordered([[r]], {})

    def test_reject_changed_manifest(self):
        hashes = {"timed": "control"}
        replicas = []
        for i in range(5):
            r = {"init": 45000 + i}
            for name in trial.STAGES:
                r[name] = hashes[f"{name}{i}"] = f"{name}{i}"
            replicas.append(r)
        trial.check_manifest(replicas, hashes)
        with self.assertRaises(ValueError):
            trial.check_manifest(list(reversed(replicas)), hashes)
        with self.assertRaises(ValueError):
            trial.check_manifest(replicas, {**hashes, "double3": "other"})

    def test_bootstrap_preserves_seats_replicas_and_both_outcomes(self):
        rows = []
        for block in range(2):
            for level in ("22", "30"):
                for mode in trial.MODES:
                    for seed in range(2):
                        for name in trial.STAGES:
                            for i in range(5):
                                for side in range(2):
                                    wins = seed == 1 and i < 2
                                    if name == "double":
                                        # Changes the winning seats but always adds two wins per seed.
                                        wins = (i > 1) if seed else (i in (2, 3) and side == 0)
                                    elif name == "quadruple":
                                        wins = seed == 0 and i < 2
                                    rows.append(
                                        {
                                            "cell": mode + level,
                                            "block": block,
                                            "seed": seed,
                                            "side": side,
                                            "arm": name + str(i),
                                            "win": int(wins),
                                            "utility": (9 if mode == "escape" else 5) * int(wins),
                                        }
                                    )
        estimates = list(trial.family(rows))
        self.assertEqual(len(estimates), 9)
        self.assertEqual(trial.COMPARISONS, 9)
        self.assertAlmostEqual(trial.TAIL, 0.05 / 18)
        for r in estimates:
            if r["candidate"] == "double":
                expected = {"escape": 0.36, "deathmatch": 0.2, "normalized": 20}[r["cell"]]
                self.assertEqual([r[k] for k in ("low", "change", "high")], [expected] * 3)
            elif r["reference"] == "plain":
                self.assertEqual(r["change"], 0)
                self.assertLess(r["low"], 0)
                self.assertGreater(r["high"], 0)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            list(trial.family(rows + [rows[0]]))
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            list(trial.family(rows[1:]))

    def test_resume_stages_and_reject_stale_hashes(self):
        # Use two small fixture subsets from the previous study, never the engine.
        groups = trial.systems.prior.DESIGN
        design = [[(group[0][0], group[0][1], 1)] for group in groups]
        seeds = {group[0][1] for group in design}
        rows = [
            r
            for r in trial.common.read(trial.systems.prior.BASE / "referee")
            if r["seed"] in seeds and (r["arm"] == "mirror" or r["arm"].startswith("plain"))
        ]
        actors = {f"plain{i}": {} for i in range(5)}
        hashes = dict.fromkeys(actors, "v1")

        def collect(block, b):
            self.assertEqual(b, block)
            return [r for r in rows if r["block"] == b]

        with (
            TemporaryDirectory() as tmp,
            patch.object(trial, "DESIGN", design),
            patch.object(trial, "check_split"),
            patch.object(trial, "freeze_stage", return_value=(actors, hashes)),
            patch.object(trial.bt, "batch", side_effect=[(0,), InterruptedError(), (0,), (1,)]) as batch,
            patch.object(trial.ref, "collect", side_effect=collect),
        ):
            root = Path(tmp)
            path = root / "plain"
            (path / "0").mkdir(parents=True)

            def run():
                trial.simulate(root, 1, trial.BASE, "plain")

            with self.assertRaises(InterruptedError):
                run()
            self.assertFalse((path / "starts.sha256").exists())
            run()
            self.assertEqual(trial.common.read(path), rows)
            run()
            self.assertEqual(batch.call_count, 4)
            hashes["plain0"] = "changed"
            with self.assertRaisesRegex(ValueError, "frozen.json"):
                run()
            hashes["plain0"] = "v1"
            (path / "starts.sha256").write_text("changed")
            with self.assertRaisesRegex(ValueError, "starts.sha256"):
                run()

    def test_frozen_study(self):
        dest = trial.BASE / "referee"
        models, hashes = trial.freeze(trial.BASE)
        study = trial.read(dest / "study.json")
        self.assertEqual(study["weights"], hashes)
        rows = trial.common.read(dest)
        trial.stage.check(rows, trial.DESIGN, models)
        self.assertEqual(trial.ref.digest(trial.common.csv_bytes(rows)), study["startsSHA256"])
        self.assertEqual(study["family"]["comparisons"], 9)
        self.assertEqual(trial.common.csv_bytes(list(trial.family(rows))), (dest / "family.csv").read_bytes())

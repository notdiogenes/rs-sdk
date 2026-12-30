"""Check the frozen population controls, shared fixtures and registered contrasts."""

import unittest
from itertools import product
from unittest.mock import patch

import zero_population_referee as trial
from zero_population_referee import N, bt, budget, read


class PopulationRefereeTest(unittest.TestCase):
    def test_holdout_excludes_training_budget_and_diagnostics(self):
        held = trial.check_split(trial.DESIGN)
        self.assertEqual(
            held,
            {
                3_680_000_000 + 500 * block + 1000 * cell + i
                for block, cell, i in product(range(2), range(4), range(32))
            },
        )
        for start in (3_670_000_000, 3_683_000_000, 3_686_000_000, 3_900_003_456):
            with self.assertRaises(ValueError):
                trial.check_split([bt.blocks(start + 500 * b, 32) for b in range(2)])
        with (
            patch.object(trial, "read", return_value=[{"rows": [{"seed": min(held)}]}]),
            self.assertRaisesRegex(ValueError, "training"),
        ):
            trial.check_training(held, trial.BASE)

    def test_historical_identities(self):
        original = read(budget.BASE / "referee" / "study.json")["weights"]
        for name, previous in {"plain": "plain", **trial.HISTORICAL}.items():
            models, hashes = trial.freeze_stage(name, trial.BASE)
            self.assertEqual(set(models), {f"{name}{i}" for i in range(N)})
            self.assertEqual(hashes["timed"], original["timed"])
            for i in range(N):
                self.assertEqual(hashes[f"{name}{i}"], original[f"{previous}{i}"])
        with (
            patch.object(trial, "read", return_value={"weights": {**original, "double1": "stale"}}),
            self.assertRaisesRegex(ValueError, "Historical"),
        ):
            trial.freeze_stage("historicalDouble", trial.BASE)

    def test_schedule(self):
        names = [f"{name}{i}" for name in trial.STAGES for i in range(N)]
        expected = list(budget.stage.fixtures(trial.DESIGN, names))
        self.assertEqual(len(set(expected)), 13312)
        actual = []
        for name in trial.STAGES:
            models = {f"{name}{i}": {} for i in range(N)}
            for b, group in enumerate(trial.DESIGN):
                for cell, first, count in group:
                    games, _ = budget.schedule(name, models, cell, first, count)
                    actual.extend((b, cell, g["seed"], g["candidate"], g["side"]) for g in games)
        self.assertCountEqual(actual, expected)

    def test_family_preserves_paired_stages_seats_and_replicas(self):
        wins = {"plain": 3, "historicalDouble": 4, "historicalQuadruple": 1, "double": 7, "quadruple": 6}
        rows = []
        for b, group in enumerate(trial.DESIGN):
            for cell, first, _ in group:
                for j, name, i, side in product(range(2), trial.STAGES, range(N), range(2)):
                    # Different winning seats, but constant paired count differences per seed.
                    rank = (2 * i + side + wins[name] + j) % 10
                    win = rank < wins[name] + j
                    survival = cell.startswith("escape") and (win or rank == 9)
                    rows.append(
                        {
                            "block": b,
                            "cell": cell,
                            "seed": first + j,
                            "side": side,
                            "arm": f"{name}{i}",
                            "win": int(win),
                            "utility": 5 * win + 4 * survival,
                        }
                    )
        results = list(budget.family(rows, trial.STUDY))
        self.assertEqual(len(results), 15)
        self.assertEqual(trial.STUDY.comparisons, 15)
        self.assertAlmostEqual(trial.STUDY.tail, 1 / 600)
        counts = {
            ("double", "historicalDouble"): 3,
            ("quadruple", "historicalQuadruple"): 5,
            ("double", "plain"): 4,
            ("quadruple", "plain"): 3,
            ("quadruple", "double"): -1,
        }
        scales = {"escape": 0.18, "deathmatch": 0.1, "normalized": 10}
        self.assertEqual(
            {(r["cell"], r["candidate"], r["reference"]) for r in results},
            {(cell, *pair) for cell, pair in product(scales, counts)},
        )
        for r in results:
            delta = counts[r["candidate"], r["reference"]] * scales[r["cell"]]
            for k in ("low", "change", "high"):
                self.assertAlmostEqual(r[k], delta)

    def test_frozen_population(self):
        dest = trial.BASE / "referee"
        models, hashes = trial.freeze(trial.BASE)
        summary = read(dest / "study.json")
        self.assertEqual(summary["weights"], hashes)
        rows = budget.common.read(dest)
        budget.stage.check(rows, trial.DESIGN, models)
        self.assertEqual(budget.ref.digest(budget.common.csv_bytes(rows)), summary["startsSHA256"])
        self.assertEqual(summary["family"]["comparisons"], 15)
        self.assertEqual(
            budget.common.csv_bytes(list(budget.family(rows, trial.STUDY))),
            (dest / "family.csv").read_bytes(),
        )

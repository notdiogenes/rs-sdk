"""Protocol and archive checks for the joint and single-mode study."""

import gzip
import json
import unittest
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_specialist_referee as trial
from zero_specialist_referee import N, budget, population, read, stage


class SpecialistRefereeTest(unittest.TestCase):
    def test_fresh_seeds(self):
        self.assertEqual(
            trial.check_split(trial.DESIGN),
            {
                3_690_000_000 + 500 * block + 1000 * cell + i
                for block, cell, i in product(range(2), range(4), range(32))
            },
        )
        for old in (population.DESIGN, budget.DESIGN, budget.systems.DESIGN):
            with self.assertRaises(ValueError):
                trial.check_split(old)

    def test_every_actor_plays_both_modes_and_seats(self):
        names = [f"{name}{i}" for name in trial.STAGES for i in range(N)]
        fixtures = list(stage.fixtures(trial.DESIGN, names))
        self.assertEqual(len(set(fixtures)), 18432)
        actual = []
        for name in trial.STAGES:
            models = {f"{name}{i}": {} for i in range(N)}
            for b, group in enumerate(trial.DESIGN):
                for cell, first, count in group:
                    games, _ = budget.schedule(name, models, cell, first, count)
                    for g in games:
                        self.assertEqual((g["rival"], g["safety"]), ("timed", 50))
                        if g["candidate"] != "mirror":
                            self.assertEqual(g["zero"]["actor"], cell + "-zero-" + g["candidate"])
                        actual.append((b, cell, g["seed"], g["candidate"], g["side"]))
        self.assertCountEqual(actual, fixtures)

    def test_joint_controls_are_independently_pinned(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp)
            trial.freeze_stage("plain", base)
            (base / "joint").mkdir()
            for name, source in (("jointDouble", "double"), ("jointQuadruple", "quadruple")):
                path = base / "joint" / f"{source}.json.gz"
                path.write_bytes((population.BASE / f"{source}.json.gz").read_bytes())
                models, hashes = trial.freeze_stage(name, base)
                self.assertEqual(set(models), {f"{name}{i}" for i in range(N)})
                self.assertEqual(set(hashes), {"timed", *models})
                self.assertEqual(hashes["timed"], stage.ref.V12_HASH)
                actors = read(path)
                path.write_bytes(gzip.compress(json.dumps(actors[::-1]).encode()))
                with self.assertRaisesRegex(ValueError, "control"):
                    trial.freeze_stage(name, base)
                actors[0]["optimizer"] = {}
                path.write_bytes(gzip.compress(json.dumps(actors).encode()))
                with self.assertRaisesRegex(ValueError, "policy"):
                    trial.freeze_stage(name, base)

    def test_manifest_pairs_by_initialization(self):
        hashes = {"timed": stage.ref.V12_HASH}
        replicas = []
        for i in range(N):
            r = {"init": 45000 + i}
            for name in trial.STAGES:
                r[name] = hashes[f"{name}{i}"] = f"{name}{i}"
            replicas.append(r)
        trial.check_manifest(replicas, hashes)
        with self.assertRaises(ValueError):
            trial.check_manifest(replicas[::-1], hashes)
        with self.assertRaises(ValueError):
            trial.check_manifest(replicas, {**hashes, "escapeDouble0": "different"})
        with self.assertRaises(ValueError):
            trial.check_manifest(replicas, {**hashes, "escapeDouble0": "jointDouble0"})

    def test_family_preserves_opposing_mode_effects(self):
        # Each new Escape win replaces one Deathmatch win. Vary the winning
        # seats across seeds, keeping the paired differences fixed.
        counts = {
            "plain": 4,
            "jointDouble": 5,
            "jointQuadruple": 3,
            "escapeDouble": 6,
            "escapeQuadruple": 7,
            "deathmatchDouble": 2,
            "deathmatchQuadruple": 1,
        }
        rows = []
        for b, group in enumerate(trial.DESIGN):
            for cell, first, _ in group:
                escape = cell.startswith("escape")
                for j, name, i, side in product(range(2), counts, range(N), range(2)):
                    rank = (2 * i + side + counts[name] + j) % 10
                    win = rank < (counts[name] if escape else 8 - counts[name]) + j
                    rows.append(
                        {
                            "block": b,
                            "cell": cell,
                            "seed": first + j,
                            "side": side,
                            "arm": f"{name}{i}",
                            "win": int(win),
                            "utility": 5 * win + 4 * (escape and (win or rank == 9)),
                        }
                    )
        pairs = {("plain", name) for name in counts if name != "plain"} | {
            ("jointDouble", "escapeDouble"),
            ("jointQuadruple", "escapeQuadruple"),
            ("jointDouble", "deathmatchDouble"),
            ("jointQuadruple", "deathmatchQuadruple"),
            ("jointDouble", "jointQuadruple"),
            ("escapeDouble", "escapeQuadruple"),
            ("deathmatchDouble", "deathmatchQuadruple"),
        }
        scales = {"escape": 0.18, "deathmatch": -0.1, "normalized": 0}
        results = list(budget.family(rows, trial.STUDY))
        self.assertEqual(len(results), 39)
        self.assertAlmostEqual(trial.STUDY.tail, 1 / 1560)
        self.assertEqual(
            {(r["cell"], r["reference"], r["candidate"]) for r in results},
            {(cell, *pair) for cell, pair in product(scales, pairs)},
        )
        for r in results:
            expected = (counts[r["candidate"]] - counts[r["reference"]]) * scales[r["cell"]]
            for k in ("low", "change", "high"):
                self.assertAlmostEqual(r[k], expected)

    def test_frozen_study(self):
        dest = trial.BASE / "referee"
        models, hashes = trial.freeze(trial.BASE)
        summary = read(dest / "study.json")
        self.assertEqual(summary["weights"], hashes)
        rows = budget.common.read(dest)
        stage.check(rows, trial.DESIGN, models)
        self.assertEqual(budget.ref.digest(budget.common.csv_bytes(rows)), summary["startsSHA256"])
        self.assertEqual(summary["family"]["comparisons"], 39)
        self.assertEqual(
            budget.common.csv_bytes(list(budget.family(rows, trial.STUDY))),
            (dest / "family.csv").read_bytes(),
        )

"""Independent fixtures, model identity and seed-cluster tests for Project Zero."""

import unittest
from itertools import product

import zero_systems_referee as trial


def sample_rows():
    # One pair of seeds per stratum, ten observations per arm and seed. Plain
    # wins exclusively on the second seed, so a paired resample cancels this
    # heterogeneity whenever the challenger wins on exactly the same seed.
    for block, level, mode, seed, name, i, side in product(
        range(2), (22, 30), trial.MODES, range(2), ("plain", *trial.ARMS), range(5), range(2)
    ):
        won = bool(seed) and i < 2
        if name == "exploration":
            won = not seed and i < 2
        if name == "credit":
            # Two more wins than Plain on both seeds, with different winners
            # across seats and replica IDs. The paired seed change is constant.
            won = i > 1 if seed else (i in (2, 3) and side == 1)
        alive = won or (name == "capacity" and i == 2)
        outcome = 5 * won + 4 * (mode == "escape" and alive)
        yield {
            "cell": f"{mode}{level}",
            "block": block,
            "seed": 1000 * level + 100 * (mode == "escape") + 2 * block + seed,
            "arm": f"{name}{i}",
            "side": side,
            "utility": outcome,
        }


class SystemsRefereeTest(unittest.TestCase):
    def test_complete_and_disjoint_schedule(self):
        held = trial.check_split(trial.DESIGN)
        self.assertEqual(len(held), 256)
        self.assertEqual(min(held), 3_660_000_000)
        arms = [f"{s}{i}" for s, i in product(trial.STAGES, range(trial.N))]
        schedule = list(trial.stage.fixtures(trial.DESIGN, arms))
        self.assertEqual(len(schedule), 15872)
        self.assertEqual(len(set(schedule)), len(schedule))
        for bad in [
            trial.prior.DESIGN,
            trial.stage.blocks("long"),
            [trial.bt.blocks(3_950_000_000 + 500 * b, 32) for b in range(2)],
            [trial.bt.blocks(3_900_002_304 + 500 * b, 32) for b in range(2)],
        ]:
            with self.assertRaises(ValueError):
                trial.check_split(bad)

    def test_only_capacity_widens_and_all_actors_are_inference_only(self):
        models = {
            f"{s}{i}": {
                "weights": [0.0] * (5301 if s == "capacity" else 2085),
                "version": "zero-48" if s == "capacity" else "zero-1",
            }
            for s, i in product(trial.STAGES, range(5))
        }
        trial.check_models(models)
        with self.assertRaisesRegex(ValueError, "capacity2"):
            trial.check_models({**models, "capacity2": models["plain0"]})
        models["exploration3"]["temperature"] = 1.5
        with self.assertRaisesRegex(ValueError, "exploration3"):
            trial.check_models(models)

    def test_shared_draws_and_seed_clusters(self):
        stats = list(trial.family(sample_rows()))
        self.assertEqual(len(stats), 8)
        self.assertEqual(trial.TAIL, 0.003125)
        for r in stats:
            self.assertEqual((r["seeds"], r["startsPerStage"]), (8, 80))
            if r["candidate"] == "exploration":
                self.assertEqual(r["scoreChange"], 0)
                self.assertLess(r["scoreLow"], 0)
                self.assertGreater(r["scoreHigh"], 0)
            else:
                expected = 0
                if r["candidate"] == "capacity" and r["cell"] == "escape":
                    expected = 0.16
                if r["candidate"] == "credit":
                    expected = 0.36 if r["cell"] == "escape" else 0.20
                for key in ("scoreChange", "scoreLow", "scoreHigh"):
                    self.assertEqual(r[key], expected)

    def test_missing_or_repeated_member_rejected(self):
        rows = list(sample_rows())
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            list(trial.family(rows[1:]))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            list(trial.family(rows + [rows[0]]))

    def test_archived_study(self):
        models, hashes = trial.freeze(trial.BASE)
        dest = trial.BASE / "referee"
        study = trial.read(dest / "study.json")
        self.assertEqual(hashes, study["weights"])
        rows = trial.common.read(dest)
        trial.stage.check(rows, trial.DESIGN, models)
        self.assertEqual(trial.ref.digest(trial.common.csv_bytes(rows)), study["startsSHA256"])
        self.assertEqual(study["family"]["comparisons"], 8)
        self.assertEqual(study["family"]["quantiles"], [0.003125, 0.996875])
        self.assertEqual(trial.common.csv_bytes(list(trial.family(rows))), (dest / "family.csv").read_bytes())

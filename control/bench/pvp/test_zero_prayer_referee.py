"""Freeze, pairing, and ratio bootstrap checks for the independent Referee."""

import unittest
from itertools import product

import zero_prayer_referee as trial


class PrayerRefereeTest(unittest.TestCase):
    def test_frozen_study(self):
        models, hashes = trial.freeze(trial.BASE)
        dest = trial.BASE / "referee"
        study = trial.read(dest / "study.json")
        self.assertEqual(study["weights"], hashes)
        rows = trial.common.read(dest)
        trial.stage.check(rows, trial.DESIGN, models)
        self.assertEqual(study["startsSHA256"], trial.ref.digest(trial.common.csv_bytes(rows)))

    def test_holdout(self):
        seeds = trial.check_split(trial.DESIGN)
        self.assertEqual(min(seeds), 3_650_000_000)
        self.assertEqual(len(seeds), 256)
        names = [f"{s}{i}" for s in trial.STAGES for i in range(trial.N)]
        fixtures = list(trial.stage.fixtures(trial.DESIGN, names))
        self.assertEqual(len(set(fixtures)), 10752)
        self.assertEqual(len(fixtures), 10752)
        with self.assertRaisesRegex(ValueError, "previously used"):
            trial.check_split(trial.stage.blocks("long"))
        with self.assertRaisesRegex(ValueError, "previously used"):
            trial.check_split([trial.bt.blocks(3_950_000_000 + b * 500, 32) for b in range(2)])

    def test_receipts(self):
        names = trial.STAGES
        records = {s: [] for s in names[1:]}
        replicas, hashes = [], {}
        for i in range(5):
            replica = {"init": 45000 + i}
            for s in names:
                replica[s] = hashes[f"{s}{i}"] = f"{i}-{s}"
                if s == "long":
                    continue
                chunks = []
                for j in range(3):
                    first = 3_900_002_304 + i * 1_000_000 + j * 384
                    chunks.append(
                        {
                            "first": first,
                            "init": replica["init"],
                            "count": 768,
                            "rows": [{"seed": first + k // 2} for k in range(768)],
                            "checkpoint": replica[s],
                        }
                    )
                records[s].append(chunks)
            replicas.append(replica)
        held = trial.seeds(trial.DESIGN)
        trial.check_training(records, replicas, hashes, held)
        with self.assertRaisesRegex(ValueError, "replica order"):
            trial.check_training(records, replicas[::-1], hashes, held)
        with self.assertRaisesRegex(ValueError, "weight"):
            trial.check_training(records, replicas, dict(hashes, long3="changed"), held)
        records["drill"][3][1]["rows"][5]["seed"] = min(held)
        with self.assertRaisesRegex(ValueError, "overlaps training"):
            trial.check_training(records, replicas, hashes, held)

    def test_protection_pools_attempts_and_keeps_all_seats_and_replicas(self):
        # Each level/block stratum has one seed, with heterogeneous attack counts.
        # A paired stratified bootstrap must have zero width in this example.
        rows = []
        for seed, s, i, side in product(range(4), trial.STAGES, range(5), range(2)):
            high = seed == 0
            rows.append(
                {
                    "cell": "escape22" if seed < 2 else "escape30",
                    "block": seed % 2,
                    "seed": seed,
                    "side": side,
                    "arm": f"{s}{i}",
                    "oppCasts": 9 if high else 1,
                    "oppProtected": 9 if high and s == "prayer" else 0,
                    "oppMelee": 2,
                    "oppSheltered": (1 if i == 0 else side) if s == "drill" else 0,
                }
            )
        changes = list(trial.protection(rows))
        self.assertEqual(len(changes), 72)
        pooled = {
            r["style"]: r
            for r in changes
            if r["replica"] == "all" and r["candidate"] == "prayer" and r["reference"] == "drill"
        }
        self.assertEqual(pooled["magic"]["candidateProtected"], 90)
        self.assertEqual(pooled["magic"]["candidateAttempts"], 120)
        for key in ("changePP", "low", "high"):
            self.assertEqual(pooled["magic"][key], 75)
            self.assertEqual(pooled["melee"][key], -30)
        rows[0]["oppSheltered"] = 3
        with self.assertRaisesRegex(ValueError, "Invalid incoming"):
            list(trial.protection(rows))

    def test_protection_is_paired_by_seed(self):
        rows = []
        for seed, s, i, side in product(range(12), trial.STAGES, range(5), range(2)):
            attempts = (seed + 1) * 10
            rows.append(
                {
                    "cell": "deathmatch22",
                    "block": 0,
                    "seed": seed,
                    "side": side,
                    "arm": f"{s}{i}",
                    "oppCasts": attempts,
                    "oppProtected": seed % 4 + (attempts // 5 if s == "prayer" else 0),
                    "oppMelee": 4,
                    "oppSheltered": (i + side + seed) % 5,
                }
            )
        for r in trial.protection(rows):
            expected = 20 if r["style"] == "magic" and r["candidate"] == "prayer" else 0
            self.assertEqual((r["low"], r["high"]), (expected, expected))

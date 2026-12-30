import unittest
from collections import Counter
from unittest.mock import patch

import zero_specialist as s


class SpecialistTests(unittest.TestCase):
    def test_only_mode_changes(self):
        first = 3_900_003_456
        games, nets = s.z.fixtures(first, s.BATCH)
        self.assertEqual(s.p.fixtures(first, s.BATCH, None), (games, nets))
        for mode in ("escape", "deathmatch"):
            arm, actors = s.p.fixtures(first, s.BATCH, mode)
            self.assertEqual(actors, nets)
            counts = Counter()
            for j, (g, ref) in enumerate(zip(arm, games, strict=True)):
                for k in ("seed", "side", "safety", "zero"):
                    self.assertEqual(g[k], ref[k])
                for gear, original in zip(g["gear"], ref["gear"], strict=True):
                    self.assertEqual(gear["studyLevel"], original["studyLevel"])
                    self.assertEqual(gear["deathmatch"], mode == "deathmatch")
                if ref["gear"][0]["deathmatch"] == (mode == "deathmatch"):
                    self.assertEqual(g, ref)
                counts[g["gear"][0]["studyLevel"], g["side"]] += 1
            self.assertEqual(counts, {(level, side): 192 for level in (22, 30) for side in (0, 1)})
        with self.assertRaisesRegex(ValueError, "Unknown specialist"):
            s.p.fixtures(first, s.BATCH, "both")

    def test_reject_wrong_gear_and_side(self):
        for edit in ("deathmatch", "studyLevel", "side"):
            games, nets = s.z.fixtures(100, 8)
            if edit == "side":
                games[0][edit] = 1
            else:
                games[0]["gear"][0][edit] = True if edit == "deathmatch" else 22
            with patch.object(s.z, "fixtures", return_value=(games, nets)), self.assertRaises(ValueError):
                s.p.fixtures(100, 8, "escape")

    def test_reject_wrong_branch(self):
        stub = {"previous": "hash", "mode": "escape"}
        with self.assertRaisesRegex(ValueError, "history or sampling"):
            s.p.check(stub, 0, s.START, "hash", [], [], "digest", mode="deathmatch")

    def test_reward_tracking(self):
        rows = [{"training": {"score": 1.0}} for _ in range(8)]
        for mode in ("escape", "deathmatch", None):
            baseline = [0.5, 0.5]
            s.replay(baseline, rows, mode)
            for i, name in enumerate(("escape", "deathmatch")):
                n = 4 if not mode else 8 if mode == name else 0
                self.assertAlmostEqual(baseline[i], 1 - 0.5 * 0.95**n)

    def test_joint_control_must_match_prior_run(self):
        with self.assertRaisesRegex(ValueError, "previous population"):
            s.summary(s.BASE, {"joint": {"replicas": []}})

    def test_published_training_schedule(self):
        import csv

        data = s.z.read(s.BASE / "training.json")
        self.assertEqual(data["extraStarts"], 3 * s.N * (s.END - s.START))
        with (s.BASE / "exposure.csv").open() as stream:
            rows = list(csv.DictReader(stream))
        for a, mode in s.ARMS.items():
            records = [r for r in rows if r["arm"] == a and r["source"] == "all"]
            self.assertEqual(sum(int(r["starts"]) for r in records), s.N * (s.END - s.START))
            self.assertEqual({r["mode"] for r in records}, {mode} if mode else {"escape", "deathmatch"})
            for budget in s.STAGES:
                cohort = s.z.read(s.BASE / a / f"{budget}.json.gz")
                self.assertEqual(
                    [s.z.digest(net) for net in cohort],
                    [r[s.stage(a, budget)] for r in data["replicas"]],
                )

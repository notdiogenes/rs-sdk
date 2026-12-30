import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import zero_prayer as study
import zero_switches as switches


class PrayerTrainingTest(unittest.TestCase):
    def test_all_five_replicas_and_three_branches(self):
        data = study.verify()
        self.assertEqual(data["extraStarts"], 34560)
        self.assertEqual(len(data["replicas"]), 5)
        plain, drill, prayer = (data["totals"][arm] for arm in study.ARMS)
        for branch in (drill, prayer):
            self.assertGreater(branch["archive"]["magic"], plain["archive"]["magic"])
        check = study.z.read(study.BASE / "calibration.json")
        for key in ("state", "unlabelledRows"):
            self.assertEqual(check["plain"][key], check["off"][key])

    def test_malformed_counts(self):
        valid = {"magic": 1, "melee": 2, "guardedMagic": 1, "guardedMelee": 0, "skipped": 1}
        for edit in [
            {"magic": 0},
            {"guardedMelee": 3},
            {"guardedMagic": -1},
            {"skipped": 4},
            {"melee": 3},
            {"extra": 0},
        ]:
            with self.subTest(edit=edit), self.assertRaises(ValueError):
                study.totals([{"training": {"prayer": {**valid, **edit}}, "ticks": 3}])

    def test_wrong_arm_in_resume_cache(self):
        with TemporaryDirectory() as name:
            folder = Path(name)
            previous = {"games": 5376}
            state = {"games": 6144}
            receipt = {
                "previous": study.z.digest(previous),
                "state": study.z.digest(state),
                "first": 3900002304,
                "init": 45000,
                "count": 768,
                "prayer": "drill",
            }
            study.z.save(folder / "0-5376-768.json.gz", {"state": state, "receipt": receipt})
            with self.assertRaisesRegex(ValueError, "Wrong prayer experiment"):
                study.f.advance(folder, 0, previous, 6144, 768, prayer="practice")

    def test_style_transitions(self):
        # Repeats of the same style and a lone opening hit are not switches.
        self.assertEqual(list(switches.changes("S")), [])
        self.assertEqual(list(switches.changes("MmSSMmss")), [("s", 1, 0), ("m", 1, 1), ("s", 0, 0)])
        row = {
            "seed": 1,
            "arm": "plain0",
            "side": 0,
            "cell": "escape30",
            "oppCasts": 1,
            "oppProtected": 1,
            "oppMelee": 1,
            "oppSheltered": 1,
        }
        summary = switches.tables([row], [[1, "plain0", 0, "MS"]])
        self.assertEqual(summary[0]["bothProtected"], 1)
        with self.assertRaisesRegex(ValueError, "disagrees"):
            switches.tables([row], [[1, "plain0", 0, "Ms"]])

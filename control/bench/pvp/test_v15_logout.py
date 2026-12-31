import gzip
import json
import unittest

import v15_logout as train
import v15_logout_analysis as a
import v15_logout_referee as ref


def records(name):
    return json.loads(gzip.decompress((ref.OUT / (name + ".json.gz")).read_bytes()))


class Window(unittest.TestCase):
    def test_gap_before_combat(self):
        self.assertEqual(a.trace("4" * 14, 1)["stage"], "noLock")
        self.assertEqual(a.trace("5" * 12, 0)["stage"], "lockedOnly")
        self.assertEqual(a.trace("5" * 12, 1)["stage"], "noLock")

    def test_breaks(self):
        result = a.trace("14440544454444444444", 0)
        self.assertEqual(
            (result["peak"], result["gapLosses"], result["relocks"]), (10, 1, 1)
        )
        self.assertEqual(result["stage"], "interrupted")

    def test_mutual(self):
        r = {
            "window": "3" + "4" * 11,
            "ticks": 11,
            "side": 1,
            "step": 1,
            "terminal": "logout",
            "clearSeats": [0, 1],
            "proof": {
                "accepted": True,
                "combatLocked": True,
                "clearTicks": 11,
                "seat": 0,
            },
        }
        self.assertTrue(a.classify(r)["mutual"])
        self.assertFalse(a.classify(r)["personal"])
        for bad in (
            {"clearSeats": [0]},
            {"ticks": 12},
            {"proof": None},
            {"window": "1" + "4" * 11},
        ):
            with self.assertRaises(ValueError):
                a.classify(dict(r, **bad))

    def test_opponent_only(self):
        r = {
            "window": "2" + "4" * 11,
            "ticks": 11,
            "side": 0,
            "step": 1,
            "terminal": "logout",
            "clearSeats": [1],
            "proof": {
                "accepted": True,
                "combatLocked": True,
                "clearTicks": 11,
                "seat": 1,
            },
        }
        self.assertTrue(a.classify(r)["opponentOnly"])
        self.assertEqual(a.classify(r)["stage"], "noLock")

    def test_audit_only(self):
        bank = train.initialize()
        for cell, first, n in train.layout(1):
            args = cell, first, n, bank, 1
            actual, nets = train.design(*args)
            for g in actual:
                self.assertEqual(
                    g["mixed"].pop("logoutAudit", False), g["mixed"]["verifyEscape"]
                )
            self.assertEqual((actual, nets), train.previous.design(*args))


class Reports(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models, cls.digest, cls.training = ref.audit()

    def test_seeds(self):
        all_seeds = {r["seed"] for r in self.training}
        all_seeds.pop()
        with self.assertRaises(ValueError):
            ref.check_seeds(all_seeds | {ref.FIRST})

    def test_monitor(self):
        rows = records("monitor")
        report = ref.read(ref.OUT / "retention.json")
        self.assertEqual(report["model"], self.digest)
        self.assertEqual(report["updates"], ref.retention(rows, self.models))
        rows[0]["gear"] = "changed"
        with self.assertRaises(ValueError):
            ref.retention(rows, self.models)

    def test_replay(self):
        rows = records("starts")
        report = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(report["model"], self.digest)
        self.assertEqual(
            report["sha256"],
            ref.prev.old.sha((ref.OUT / "starts.json.gz").read_bytes()),
        )
        ref.prev.validate(rows, ref.DESIGN)
        self.assertEqual(report["pooled"], ref.prev.pooled(rows))
        contrasts = json.loads(json.dumps(a.analyze(self.training, rows)))
        self.assertEqual(contrasts, ref.read(ref.OUT / "contrasts.json"))


if __name__ == "__main__":
    unittest.main()

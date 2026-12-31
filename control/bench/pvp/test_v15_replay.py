import unittest
from collections import Counter

import v15_replay as trainer
import v15_replay_referee as ref


class Replay(unittest.TestCase):
    def test_priority(self):
        death = {"ending": "death", "terminal": "ko"}
        solo = {"ending": "escape", "terminal": "logout"}
        exit_ = {"ending": "escape", "terminal": "exit"}
        self.assertGreater(
            trainer.priority([solo, death]), trainer.priority([solo, solo])
        )
        self.assertGreater(
            trainer.priority([solo, death]), trainer.priority([exit_, death])
        )
        self.assertEqual(
            trainer.priority([solo]), trainer.priority([dict(solo, casts=9)])
        )

    def test_sampling(self):
        for arm in trainer.ARMS:
            plan = trainer.plan(arm)
            self.assertEqual(len({key for block in plan.values() for key in block}), 32)
            for block in plan.values():
                self.assertEqual(
                    Counter(k[4] for k in block), {"escape22": 2, "escape30": 2}
                )
                self.assertEqual(
                    Counter(k[5] for k in block), {"fixed": 2, "varied": 2}
                )
        self.assertNotEqual(trainer.plan("contrast"), trainer.plan("uniform"))

    def test_current_policy(self):
        bank = trainer.initialize()
        weights = bank["step0"]
        for key in trainer.plan("contrast")[1]:
            games = trainer.archive_games(key, weights)
            self.assertEqual(len(games), 16)
            for g in games:
                m = g["mixed"]
                self.assertIs(m["v15"], weights)
                self.assertTrue(m["autonomous"])
                self.assertNotIn("curriculumDepth", m)
                self.assertNotIn("pursuing", m)
                self.assertFalse(m.get("hunter"))


class Records(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, cls.banks, cls.histories = ref.audit()

    def test_training(self):
        for arm, rows in self.histories.items():
            for step, keys in trainer.plan(arm).items():
                actual = {
                    (
                        r["archive"],
                        r["origin"],
                        r["seed"],
                        r["side"],
                        r["cell"],
                        r["kit"],
                    )
                    for r in rows
                    if "archive" in r and r["step"] == step
                }
                self.assertEqual(actual, set(keys))
            self.assertEqual(ref.coverage(rows)["openings"], 64)

    def test_disjoint(self):
        seeds = {r["seed"] for r in self.histories["contrast"] if "archive" not in r}
        for leak in (ref.FIRST, ref.MONITOR[0][1], ref.prior.FIRST, ref.prev.FIRST):
            with self.assertRaises(ValueError):
                ref.check_seeds((seeds - {min(seeds)}) | {leak})

    def test_retention(self):
        rows = ref.unpack(ref.OUT / "monitor.json.gz")
        score = ref.read(ref.OUT / "retention.json")
        for arm in ref.ARMS:
            self.assertEqual(
                ref.prior.retention(rows[arm], self.banks[arm], ref.MONITOR),
                score["updates"][arm],
            )
        self.assertEqual(rows["contrast"][:128], rows["uniform"][:128])

    def test_benchmark(self):
        path = ref.OUT / "starts.json.gz"
        rows = ref.unpack(path)
        report = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(report["sha256"], ref.prev.old.sha(path.read_bytes()))
        self.assertEqual(len(rows), 7168)
        grouped = {}
        for r in rows:
            k = (
                r["trial"],
                r["role"],
                r.get("depth"),
                r["kit"],
                r["venue"],
                r["seed"],
                r["side"],
            )
            values = (r["gear"], r["start"])
            self.assertEqual(grouped.setdefault(k, values), values)
        paired = ref.subset(rows, "uniform", "step8")
        ref.prev.validate(paired, ref.DESIGN)
        self.assertEqual(ref.prev.pooled(paired), report["contrastAgainstUniform"])
        for arm, name in zip(ref.ARMS, ("step8", "uniform"), strict=True):
            part = ref.subset(rows, "step0", name)
            self.assertEqual(ref.prev.pooled(part), report["againstParent"][arm])


if __name__ == "__main__":
    unittest.main()

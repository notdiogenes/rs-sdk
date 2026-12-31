import unittest

import numpy as np

import v15_curiosity as train
import v15_curiosity_referee as ref
import v15_novelty as novel


class Discovery(unittest.TestCase):
    def test_diminishing_bonus(self):
        score = novel.novelty([0, 100, 1000], [0, 0, 1, 2])
        self.assertGreater(score[0], score[1])
        self.assertGreater(score[0], score[2])
        self.assertGreater(score[2], score[3])
        self.assertEqual(len(novel.novelty([], [])), 0)

    def test_frozen_partition(self):
        saved = ref.read(train.output("curiosity") / "training.json")
        old = train.baseline()
        goals = novel.discover(old)
        for k in ("selected", "initial", "counts"):
            self.assertEqual(goals[k], saved["goals"][k])
        np.testing.assert_allclose(goals["centers"], saved["goals"]["centers"])
        visits = np.array(goals["initial"])
        for s in saved["stages"]:
            visits += s["regions"]
        np.testing.assert_array_equal(visits, saved["goals"]["visits"])

        def spread(x):
            centers = np.array(x["centers"])
            d = novel.distances(centers, centers)
            return d[np.triu_indices(3, 1)].min()

        self.assertGreater(spread(goals), spread(old))

    def test_whole_seed(self):
        rows = [
            {"seed": s, "invalid": (s == 8 and i == 0)}
            for s in range(7, 10)
            for i in range(4)
        ]
        kept, _, bad = ref.select(rows, [("deathmatch22", 7, 3)], 2, 4)
        self.assertEqual({r["seed"] for r in kept}, {7, 9})
        self.assertEqual(len(bad), 1)
        with self.assertRaises(ValueError):
            ref.select(rows[:-1], [("deathmatch22", 7, 3)], 2, 4)


class Records(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, cls.banks, cls.history = ref.audit()
        cls.report = ref.read(ref.OUT / "qualification.json")

    def test_training(self):
        a, b = self.history.values()
        for i in range(512):
            self.assertEqual(a[i]["path"], b[i]["path"])
            self.assertEqual(a[i]["reward"], b[i]["reward"])
        self.assertNotEqual(
            self.banks["control"]["step1"], self.banks["curiosity"]["step1"]
        )
        self.assertEqual(ref.exploration(self.history), self.report["exploration"])

    def test_retention(self):
        monitor = ref.unpack(ref.OUT / "monitor.json.gz")
        score = ref.read(ref.OUT / "retention.json")
        spare = ref.unpack(ref.OUT / "unscored.json.gz")
        kept, schedule, bad = ref.select(
            monitor + spare["monitor"], ref.RESERVE, 8, 136
        )
        self.assertEqual(len(kept), 2176)
        self.assertEqual(bad, score["invalid"])
        for arm in ref.ARMS:
            rows = [r for r in kept if r["study"] == arm or r["arm"] == "step0"]
            self.assertEqual(
                ref.prior.retention(rows, self.banks[arm], schedule),
                score["updates"][arm],
            )

    def test_benchmark(self):
        path = ref.OUT / "starts.json.gz"
        rows = ref.unpack(path)
        self.assertEqual(self.report["sha256"], ref.prev.old.sha(path.read_bytes()))
        self.assertEqual(len(rows), 7168)
        groups = {}
        for r in rows:
            key = (
                r["trial"],
                r["role"],
                r["seed"],
                r["kit"],
                r["venue"],
                r["side"],
                r.get("depth"),
            )
            spec = r["gear"], r["start"]
            self.assertEqual(groups.setdefault(key, spec), spec)
        for key in ("control", "curiosity"):
            part = ref.replay.subset(
                rows, "step0", "step8" if key == "curiosity" else key
            )
            ref.prev.validate(part, self.report["design"])
            self.assertEqual(ref.prev.pooled(part), self.report["vsParent"][key])
        paired = ref.replay.subset(rows, "control", "step8")
        self.assertEqual(ref.prev.pooled(paired), self.report["vsControl"])


if __name__ == "__main__":
    unittest.main()

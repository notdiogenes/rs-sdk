import unittest
from collections import Counter

import distill as d


class Distillation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = d.read("teachers")

    def test_pairing(self):
        self.assertEqual(len(self.rows), 3840)
        self.assertEqual(
            Counter(r["arm"] for r in self.rows), {"parent": 1920, "stride": 1920}
        )
        counts = Counter(
            (r["seed"], r["side"], r["rival"], r["safety"]) for r in self.rows
        )
        self.assertEqual(set(counts.values()), {2})
        for r in self.rows:
            self.assertTrue(all(len(sample) == 30 for sample in r["trace"]))
            s = r["safety"] / 100
            expected = (
                r["win"]
                if r["panel"] in ("immediate", "short")
                else s * r["alive"] + (1 - s) * r["away"]
            )
            self.assertEqual(expected, r["utility"])

    def test_selection(self):
        self.assertEqual(d.shortlist(), ["tree2"])
        self.assertEqual(d.metrics(d.read("matched"))["tree2"]["west"], 0)
        self.assertEqual(len(d.regressions()), 12)

    def test_rebuild(self):
        import hashlib

        receipt = d.q.read(d.OUT / "training.json")
        model = d.q.read(d.OUT / "model.json")
        self.assertEqual(
            receipt["sha256"],
            hashlib.sha256((d.OUT / "model.json").read_bytes()).hexdigest(),
        )
        pool = d.fit_all()
        name, recreated = d.select(pool)
        self.assertEqual(model, dict(recreated, selected=name))
        self.assertEqual(model["weights"][:230], d.TEACHERS["parent"]["weights"])
        self.assertEqual(receipt["selected"], name)
        for tag, stats in receipt["metrics"].items():
            self.assertEqual(stats, d.metrics(d.read(tag)))

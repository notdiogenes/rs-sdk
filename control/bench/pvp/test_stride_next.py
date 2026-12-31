import hashlib
import unittest

import stride_next as s


class Continuation(unittest.TestCase):
    def test_rebuild(self):
        frozen = s.d.q.read(s.OUT / "model.json")
        receipt = s.d.q.read(s.OUT / "training.json")
        self.assertEqual(frozen, dict(s.blend(), selected=receipt["selected"]))
        self.assertEqual(frozen["weights"][:230], s.P["weights"][:230])
        self.assertEqual(
            receipt["parent"],
            hashlib.sha256((s.d.OUT / "model.json").read_bytes()).hexdigest(),
        )
        self.assertEqual(
            receipt["sha256"],
            hashlib.sha256((s.OUT / "model.json").read_bytes()).hexdigest(),
        )
        for tag, metric in receipt["metrics"].items():
            self.assertEqual(metric, s.d.metrics(s.read(tag)))

    def test_teacher_update(self):
        protected = s.protected()
        self.assertTrue(protected)
        self.assertLess(len(protected), len(s.imitate()))
        for r in s.read("paired"):
            if r["arm"] == "base" and r["panel"] != "arena" and r["utility"] == 1:
                self.assertFalse(
                    set(protected).intersection(
                        s.leaf(s.P["weights"], t) for t in r["trace"]
                    )
                )

    def test_replay_outcomes(self):
        keys = {(r["seed"], r["safety"], r["side"]) for r in s.failures()}
        before = [
            r for r in s.read("failures") if (r["seed"], r["safety"], r["side"]) in keys
        ]
        after = [
            r
            for r in s.read("regression")
            if (r["seed"], r["safety"], r["side"]) in keys
        ]
        self.assertEqual(len(before), 10)
        self.assertEqual(len(after), 10)
        self.assertEqual(sum(r["timeout"] for r in before), 10)
        self.assertEqual(sum(r["timeout"] for r in after), 0)
        self.assertEqual(sum(r["alive"] for r in after), 2)
        self.assertEqual(sum(r["away"] for r in after), 0)

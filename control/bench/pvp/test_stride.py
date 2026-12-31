import hashlib
import unittest

from stride_freeze import metrics, read, shortlist, smaller
from stride_train import BASE, OUT, PARENT, q


class Stride(unittest.TestCase):
    def test_frozen(self):
        model = q.read(OUT / "model.json")
        receipt = q.read(OUT / "training.json")
        self.assertEqual(
            hashlib.sha256((OUT / "model.json").read_bytes()).hexdigest(),
            receipt["sha256"],
        )
        self.assertEqual(model["schema"], "stride-v1")
        self.assertEqual(model["baseSHA256"], PARENT["baseSHA256"])
        w = model["weights"]
        self.assertEqual(len(w), 246)
        self.assertEqual(w[:228], BASE[:228])
        self.assertEqual(w[229], BASE[229])
        self.assertEqual(w, {**shortlist(), **smaller()}[model["selected"]])

    def test_scores_and_replay(self):
        receipt = q.read(OUT / "training.json")
        rows = read("sweep") + read("short") + read("arena_short")
        for name, scores in receipt["scores"].items():
            self.assertEqual(scores, metrics(rows, name))
        refs = read("rescreen") + read("blends")
        self.assertTrue(
            any(
                r["arm"] == receipt["selected"]
                and r["side"] == 0
                and r["seed"] == 4173002108
                and r["away"]
                for r in refs
            )
        )
        self.assertTrue(
            all(
                r["timeout"] == 1 and r["digest"] == 1260743387
                for r in refs
                if r["arm"] == "parent" and r["side"] == 0
            )
        )

    def test_complete_search(self):
        generations = read("search")
        self.assertEqual(len(generations), 5)
        for g in generations:
            self.assertEqual(len(g["rows"]), 864)
            self.assertEqual(len(g["params"]), 24)
            self.assertEqual(
                {r["panel"] for r in g["rows"]}, {"arena", "hunter", "browser"}
            )

    def test_revised_model_and_selection(self):
        import stride_retry as b

        receipt = q.read(b.OUT / "training.json")
        model = q.read(b.OUT / "model.json")
        self.assertEqual(receipt["parent"], q.read(OUT / "training.json")["sha256"])
        self.assertEqual(
            receipt["sha256"],
            hashlib.sha256((b.OUT / "model.json").read_bytes()).hexdigest(),
        )
        for name, spec in receipt["files"].items():
            self.assertEqual(
                spec["sha256"], hashlib.sha256((b.OUT / name).read_bytes()).hexdigest()
            )
        pool = b.qualify_pool()
        rows = b.read("selection")
        self.assertEqual(
            receipt["scores"], {name: metrics(rows, name) for name in pool}
        )
        self.assertEqual(model["weights"], pool[receipt["selected"]])
        self.assertEqual(model["weights"][:228], BASE[:228])
        self.assertEqual(model["weights"][229], BASE[229])
        self.assertEqual(model["schema"], "stride-v1")

    def test_revised_timeout_replays(self):
        import stride_retry as b

        rows = {
            (r["seed"], r["side"], r["safety"]): r
            for r in b.read("joint")
            if r["arm"] == q.read(b.OUT / "model.json")["selected"]
        }
        original = rows[4173002108, 0, 50]
        self.assertEqual((original["away"], original["ticks"]), (1, 87))
        failures = q.read(OUT.parent / "stride-referee/browser/timeouts.json")
        replay = [rows[r["seed"], r["side"], r["safety"]] for r in failures]
        self.assertEqual(len(replay), 6)
        self.assertEqual(sum(r["timeout"] for r in replay), 0)
        self.assertEqual(sum(r["away"] for r in replay), 3)
        self.assertEqual(sum(1 - r["alive"] for r in replay), 3)

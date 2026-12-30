"""Recompute candidate selection from the local training observations."""

import gzip
import hashlib
import json
import unittest
from collections import Counter
from itertools import product

import adaptive_train as t


class TrainingLedger(unittest.TestCase):
    def test_scores_and_freeze(self):
        study = t.q.read(t.OUT / "training.json")
        seen = set()
        for stage in study["stages"]:
            with gzip.open(t.OUT / (stage["stage"] + ".json.gz")) as src:
                rows = json.load(src)
            self.assertEqual(stage["fights"], len(rows))
            self.assertEqual(set(stage["seeds"]), {r["seed"] for r in rows})
            self.assertTrue(seen.isdisjoint(stage["seeds"]))
            seen.update(stage["seeds"])
            panels = ("escape", "wild", "duel")
            self.assertEqual(set(stage["scores"]), set(stage["models"]))
            self.assertEqual(
                Counter((r["seed"], r["side"], r["arm"]) for r in rows),
                Counter(product(stage["seeds"], range(2), stage["models"])),
            )
            for name, scores in stage["scores"].items():
                group = [r for r in rows if r["arm"] == name]
                for panel in panels:
                    starts = [r for r in group if r["panel"] == panel]
                    self.assertEqual(len(starts) * 3, len(group))
                    for r in starts:
                        s = r["safety"] / 100
                        expected = (
                            s * r["alive"] + (1 - s) * r["away"]
                            if panel == "escape"
                            else r["win"]
                        )
                        self.assertEqual(expected, r["reward"])
                        if r["timeout"]:
                            self.assertEqual(0, expected)
                    self.assertEqual(
                        scores[panel], sum(r["reward"] for r in starts) / len(starts)
                    )
                timeouts = sum(r["timeout"] for r in group)
                self.assertEqual(scores["timeouts"], timeouts)
                value = sum(scores[p] for p in panels) / 3 - timeouts / (
                    len(group) // 3
                )
                if stage["stage"] in ("refine", "validation") and timeouts:
                    value -= 1
                self.assertEqual(value, scores["value"])
        self.assertEqual(study["seeds"], sorted(seen))
        final = study["stages"][-1]
        self.assertEqual(final["stage"], "validation")
        best = max(final["scores"], key=lambda a: final["scores"][a]["value"])
        path = t.OUT / "model.json"
        self.assertEqual(study["sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
        self.assertEqual(t.q.read(path)["weights"], final["models"][best]["weights"])

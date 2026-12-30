"""Rebuild the training decision independently of the saved summary."""

import hashlib
import itertools
import json
import unittest

from unified_analysis import contrast, starts, table
from unified_train import CONTROLS, OUT


class JointTraining(unittest.TestCase):
    def test_paired(self):
        self.assertEqual(table(list(contrast())), (OUT / "contrast.csv").read_text())
        saved = json.loads((OUT / "training.json").read_text())
        seen = set()
        for stage in ("contrast", "g0", "g1", "g2", "screen", "validation"):
            spec = saved[stage]
            data = starts(stage)
            self.assertEqual(len(data), spec["starts"])
            self.assertTrue(seen.isdisjoint(spec["seeds"]))
            seen.update(spec["seeds"])
            expected = set(
                itertools.product(spec["seeds"], (0, 1), (*CONTROLS, *spec["models"]))
            )
            opening = {}
            for r in data:
                key = r["seed"], r["side"]
                expected.remove((*key, r["arm"]))
                self.assertEqual(opening.setdefault(key, r["opening"]), r["opening"])
                if r["timeout"]:
                    self.assertEqual(0, r["reward"])
                if r["panel"] == "escape":
                    s = r["safety"] / 100
                    self.assertEqual(r["reward"], s * r["alive"] + (1 - s) * r["away"])
                else:
                    self.assertEqual(r["reward"], r["win"])
            self.assertFalse(expected)
            for k, v in {**spec["scores"], **spec["controls"]}.items():
                scores = []
                for p in sorted({r["panel"] for r in data}):
                    group = [
                        r["reward"] for r in data if r["panel"] == p and r["arm"] == k
                    ]
                    self.assertEqual(v[p], sum(group) / len(group))
                    scores.append(v[p])
                if k in CONTROLS:
                    continue
                self.assertAlmostEqual(v["value"], sum(scores) / len(scores))
                ok = all(
                    v[p] - spec["controls"][a][p] >= -0.05
                    for p, a in itertools.product(("wild", "duel"), CONTROLS)
                )
                if stage != "contrast":
                    self.assertEqual(230, len(spec["models"][k]["weights"]))
                    ok = ok and v["escape"] > spec["controls"]["reversal"]["escape"]
                self.assertEqual(ok, v["eligible"])
        self.assertEqual(sorted(seen), saved["seeds"])
        final = saved["validation"]
        eligible = [k for k, v in final["scores"].items() if v["eligible"]]
        winner = max(
            eligible or final["scores"], key=lambda a: final["scores"][a]["value"]
        )
        self.assertEqual(saved["selected"], winner)
        path = OUT / "model.json"
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), saved["sha256"])
        self.assertEqual(
            final["models"][winner]["weights"], json.loads(path.read_text())["weights"]
        )

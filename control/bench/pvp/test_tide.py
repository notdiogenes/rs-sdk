"""Reproduce the selected weights and check both local inference entry points."""

import gzip
import hashlib
import json
import subprocess
import unittest

import ice_pursuit_v13
import tide_study as study


class TideTests(unittest.TestCase):
    def test_both_objectives_use_frozen_weights(self):
        output = subprocess.check_output(
            [
                "bun",
                "-e",
                """import {tidePolicy} from '../../../server/webclient/src/bot/tide-candidate.ts';
            console.log(JSON.stringify(['escape','deathmatch'].map(tidePolicy)))""",
            ],
            cwd=study.BASE.parent,
        )
        candidate = json.loads((study.BASE / "model.json").read_text())
        self.assertEqual(
            candidate["baseSHA256"],
            hashlib.sha256(ice_pursuit_v13.MODEL.read_bytes()).hexdigest(),
        )
        for dm, seen in zip((False, True), json.loads(output), strict=True):
            self.assertEqual(seen["backbone"], ice_pursuit_v13.policy(dm))
            self.assertEqual(seen["weights"], candidate["weights"])
            self.assertEqual(len(seen["weights"]), study.DIM)

    def test_scores(self):
        entries = json.loads((study.BASE / "training.json").read_text())
        entries.append(json.loads((study.BASE / "validation.json").read_text()))
        seen = set()
        for i, entry in enumerate(entries):
            name = f"g{i}" if i < 6 else "validation"
            with gzip.open(study.BASE / f"{name}.json.gz") as src:
                rows = json.load(src)
            seeds = {r["seed"] for r in rows}
            self.assertFalse(seen & seeds)
            seen.update(seeds)
            self.assertEqual(len(rows), entry["fights"])
            self.assertEqual({r["context"] for r in rows}, set(study.CONTEXTS))
            for r in rows:
                away = r["outcome"] == "logout" or (
                    r["outcome"] == "exit" and r["z"] < 3520
                )
                self.assertEqual(r["disengaged"], int(away))
                if r["outcome"] == "logout":
                    self.assertGreaterEqual(r["separatedTicks"], 11)
                    self.assertTrue(r["cell"].startswith("escape"))
                if r["outcome"] == "timeout":
                    self.assertEqual(r["score"], 0)
                if r["outcome"] == "exit":
                    self.assertLess(min(r["z"], r["rivalZ"]), 3520)
            for arm, score in entry["scores"].items():
                batch = [r for r in rows if r["arm"] == arm]
                reward = sum(
                    (r["survived"] + r["disengaged"]) / 2
                    if r["cell"].startswith("escape")
                    else r["win"]
                    for r in batch
                )
                self.assertAlmostEqual(reward / len(batch), score)
        self.assertEqual(len(seen), 672)

    def test_outcomes(self):
        for side in (0, 1):
            for outcome, z, dead, expected in [
                ("exit", 3519, [False, False], (0, 1, 1, 1)),
                ("exit", 3520, [False, False], (0, 1, 0, 0.5)),
                ("logout", 3620, [False, False], (0, 1, 1, 1)),
                ("timeout", 3620, [False, False], (0, 0, 0, 0)),
                ("ko", 3620, [False, True], (1, 1, 0, 0.5)),
                ("ko", 3620, [True, True], (0, 0, 0, 0)),
            ]:
                row = {
                    "outcome": outcome,
                    "side": side,
                    "dead": dead[:: 1 - 2 * side],
                    "sample": {"frames": [[0, z]]},
                }
                self.assertEqual(study.score(row, True, 50), expected)
                self.assertEqual(study.score(row, True, 100)[3], expected[1])
                self.assertEqual(study.score(row, False, 50)[3], expected[0])

    def test_strata(self):
        for s in range(64):
            a, b = study.pair(s)
            self.assertEqual((a, b), study.pair(s))
            label = study.stratum(s)
            self.assertEqual(a == b, label == "matched")
            if label == "unarmed":
                self.assertEqual(a["worn"], {})
            if label == "depleted":
                self.assertFalse(a["prayer"] or a["pack"])
            if label in ("advantaged", "disadvantaged"):
                weak, strong = (a, b) if label == "disadvantaged" else (b, a)
                self.assertEqual(weak["worn"]["3"], strong["worn"]["3"])
                self.assertLess(weak["prayer"], strong["prayer"])
                self.assertLess(dict(weak["pack"])[385], dict(strong["pack"])[385])

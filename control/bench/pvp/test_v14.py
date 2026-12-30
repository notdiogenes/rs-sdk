"""Reproduce the selected weights and check both local inference entry points."""

import gzip
import hashlib
import json
import subprocess
import unittest

import ice_pursuit_v13
import v14_study as study


class CrossKitTests(unittest.TestCase):
    def test_both_objectives_use_frozen_weights(self):
        output = subprocess.check_output(
            [
                "bun",
                "-e",
                """import {crossKitPolicy} from '../../../server/webclient/src/bot/cross-kit-candidate.ts';
            console.log(JSON.stringify(['escape','deathmatch'].map(crossKitPolicy)))""",
            ],
            cwd=study.BASE.parent,
        )
        candidate = json.loads((study.BASE / "model.json").read_text())
        self.assertEqual(
            candidate["baseSHA256"], hashlib.sha256(ice_pursuit_v13.MODEL.read_bytes()).hexdigest()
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
            for arm, score in entry["scores"].items():
                batch = [r for r in rows if r["arm"] == arm]
                reward = sum(r["win"] + 0.8 * r["survived"] * r["cell"].startswith("escape") for r in batch)
                self.assertAlmostEqual(reward / len(batch), score)
        self.assertEqual(len(seen), 384)

    def test_randomized_spellbooks(self):
        kits = [study.outfit(s) for s in range(64)]
        self.assertEqual(kits, [study.outfit(s) for s in range(64)])
        self.assertEqual({k["ancient"] for k in kits}, {True, False})
        self.assertGreater(len({k["worn"]["3"] for k in kits}), 3)
        for k in kits:
            self.assertEqual(4675 in dict(k["pack"]), k["ancient"])

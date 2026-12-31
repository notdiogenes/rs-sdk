"""Regression checks for group credit, counterpart equipment, and held-out scores."""

import gzip
import json
import unittest
from collections import Counter

import v15_matched as train
import v15_matched_referee as ref


def rows(root):
    return json.loads(gzip.decompress((root / "starts.json.gz").read_bytes()))


class Matched(unittest.TestCase):
    def test_credit(self):
        block = rows(train.OUT)[:8]
        rewards = [1.0] + [-1.0] * 7
        for r, reward in zip(block, rewards, strict=True):
            r["reward"] = reward
        adv = train.advantages(block)
        self.assertEqual(adv[0], 2)
        self.assertAlmostEqual(adv[1], -2 / 7)
        self.assertAlmostEqual(sum(adv), 0)
        with self.assertRaises(ValueError):
            train.advantages(block[1:])
        block[-1]["side"] = 1 - block[-1]["side"]
        with self.assertRaises(ValueError):
            train.advantages(block)

    def test_no_roles(self):
        bank = train.initialize()
        for c, start, n in train.layout(1)[:2]:
            games, _ = train.design(c, start, n, bank, 1)
            self.assertEqual(len(games), 128)
            for i in range(0, len(games), 8):
                block = games[i : i + 8]
                a = block[0]
                m = a["mixed"]
                self.assertEqual(m["v15"], bank["step0"])
                self.assertFalse(
                    any(m.get(k) for k in ("hunter", "pursuing", "southProbe"))
                )
                self.assertEqual(bool(m.get("autonomous")), c.startswith("escape"))
                self.assertEqual(len({g["mixed"]["explore"] for g in block}), 8)
                for b in block:
                    self.assertEqual(
                        b, dict(a, mixed=dict(m, explore=b["mixed"]["explore"]))
                    )

    def test_training(self):
        bank, _ = ref.audit()
        ledger = rows(train.OUT)
        self.assertEqual(bank["step0"], train.initialize()["step0"])
        self.assertNotEqual(bank["step0"], bank["step8"])
        self.assertEqual(len(train.advantages(ledger)), 4096)
        self.assertEqual(
            sum(r["cell"].startswith("escape") and r["depth"] is None for r in ledger),
            512,
        )
        for step in range(1, 9):
            group = [r for r in ledger if r["step"] == step]
            self.assertEqual(
                Counter(r["rival"] for r in group),
                {k: 64 for k in train.pop.roster(step)},
            )
            self.assertTrue(
                all(
                    (r["kit"], r["depth"])
                    == train.condition(r["seed"], step, r["cell"].startswith("escape"))
                    for r in group
                )
            )

    def test_matched_loadouts(self):
        models, _ = ref.audit()
        for kit in ref.KITS:
            batches = []
            for venue in ref.VENUES:
                games, _ = ref.schedule(
                    models, "standard", kit, venue, "escape22", ref.FIRST, 1
                )
                batch = {}
                for g in games:
                    m = g["mixed"]
                    self.assertEqual(m["defender"], m["attacker"])
                    self.assertEqual(m["rivalWeights"], models["v14"])
                    batch[g["side"], g["candidate"], m.get("hunter")] = (
                        m["defender"],
                        m.get("explore"),
                    )
                batches.append(batch)
            self.assertEqual(*batches)

    def test_scorecard(self):
        report = ref.read(ref.OUT / "qualification.json")
        data = rows(ref.OUT)
        self.assertEqual(len(data), 5120)
        self.assertEqual(
            ref.old.sha((ref.OUT / "starts.json.gz").read_bytes()), report["sha256"]
        )
        self.assertEqual(report["model"], ref.audit()[1])
        self.assertEqual(ref.summary(data), report["results"])
        self.assertEqual(ref.pooled(data), report["pooled"])
        data[0]["gear"] = "mismatch"
        with self.assertRaises(ValueError):
            ref.validate(data)

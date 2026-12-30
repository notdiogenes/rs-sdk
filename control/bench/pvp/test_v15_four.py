import gzip
import hashlib
import json
import unittest

import numpy as np

import v15_four as f


class Four(unittest.TestCase):
    def test_sampler_stays_frozen(self):
        for weights in f.initial("inference").values():
            self.assertEqual(len(weights), 1131)
            self.assertEqual(weights[:290], f.SEQUENCE[:290])
            padded = np.asarray(weights[290:-1]).reshape(15, 56)
            self.assertFalse(padded[:, 48:].any())
            self.assertEqual(padded[:, :48].ravel().tolist(), f.SEQUENCE[290:])

    def test_fork_has_shared_prefix_and_distinct_stream(self):
        games, _ = f.design(
            "escape30", 4261000042, 3, f.initial("contrast"), "contrast", 1, 0
        )
        games.sort(
            key=lambda g: (
                g["seed"],
                g["side"],
                "fleet" in g["mixed"],
                g["candidate"] == "branch",
            )
        )
        for a, b in zip(games[::2], games[1::2], strict=True):
            self.assertEqual(a["seed"], b["seed"])
            x, y = a["mixed"], b["mixed"].copy()
            fork = y.pop("fork")
            self.assertEqual(x, y)
            self.assertNotEqual(fork["seed"], x["explore"])
            self.assertEqual(fork["at"], f.fork_at(a["seed"]))

    def test_bad_branch_rejected(self):
        pair = [
            {
                "cell": "escape30",
                "venue": "arena",
                "seed": 4,
                "side": 0,
                "rival": "v14",
                "arm": arm,
                "audit": {"trace": [[i]]},
            }
            for i, arm in enumerate(("reference", "branch"))
        ]
        with self.assertRaisesRegex(ValueError, "prefix"):
            f.lessons(pair, True)

    def test_no_return_difference_no_gradient(self):
        self.assertFalse(f.gradient([([[0]], 0)], f.BASE).any())

    def test_no_curriculum_in_validation(self):
        for s in f.STUDIES:
            games, _ = f.design("escape22", 4260002000, 3, f.initial(s), s, 0, 99)
            for g in games:
                m = g["mixed"]
                self.assertNotIn("curriculumDepth", m)
                self.assertNotIn("fork", m)
                self.assertNotIn("development", m)
                self.assertEqual("explore" in m, m["v15"][-1] > 0)

    def test_training_receipts(self):
        bank = json.loads((f.OUT / "candidates.json").read_text())
        model = json.loads((f.OUT / "model.json").read_text())
        ledger = json.loads((f.OUT / "training.json").read_text())
        blob = (f.OUT / "starts.json.gz").read_bytes()
        self.assertEqual(hashlib.sha256(blob).hexdigest(), ledger["sha256"])
        rows = json.loads(gzip.decompress(blob))
        self.assertEqual(len(rows), ledger["starts"])
        self.assertEqual(sorted({r["seed"] for r in rows}), ledger["seeds"])
        common = None
        for study in f.STUDIES:
            subset = [
                r for r in rows if r["study"] == study and r["phase"] == "validation"
            ]
            metrics = f.select(study, bank[study], subset)
            self.assertEqual(metrics["metrics"], ledger["studies"][study]["metrics"])
            self.assertEqual(model[study]["weights"], bank[study][metrics["winner"]])
            keys = {
                (r["cell"], r["venue"], r["rival"], r["seed"], r["side"])
                for r in subset
            }
            if common is None:
                common = keys
            self.assertEqual(common, keys)
        for r in rows:
            a = r["audit"]
            self.assertEqual(sum(a["counts"].values()), a["steps"])
            self.assertEqual(
                r["reward"],
                (r["alive"] + r["away"]) / 2
                if r["cell"].startswith("escape")
                else r["win"],
            )
            if r.get("depth") is not None:
                self.assertEqual((r["study"], r["phase"]), ("curriculum", "train"))
                self.assertTrue(r["cell"].startswith("escape"))

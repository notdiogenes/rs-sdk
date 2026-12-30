"""Training invariants and small analytic examples for the four continuations."""

import gzip
import hashlib
import json
import unittest

import numpy as np

import v15_horizon as h
import v15_horizon_replay as replay


def decision(renew=0, plan=0):
    x = [1.0] + [0.0] * 55
    x[44 + plan] = 1
    return [0, renew, -1, *x, 0, 0, 0, -1000, -1000, -1000, -1000]


def sample(seed, reward, trace):
    return {
        "cell": "escape22",
        "venue": "arena",
        "seed": seed,
        "arm": "source",
        "reward": reward,
        "audit": {"trace": trace},
    }


class Horizon(unittest.TestCase):
    def test_ladder(self):
        for current, nxt in zip(h.RADII[:-1], h.RADII[1:], strict=True):
            rows = [{"cell": "escape30", "away": int(i < 19)} for i in range(192)]
            self.assertEqual(h.advance(current, rows), current)
            rows[19]["away"] = 1
            self.assertEqual(h.advance(current, rows), nxt)
        self.assertIsNone(h.advance(None, rows))

    def test_keep_gate_gradient_uses_previous_plan(self):
        w = h.actor(h.start("intent"))
        trace = [decision()] + [decision(-1)] * 5
        kept = sample(0, 1, trace + [decision(-2)])
        replaced = sample(0, 1, trace + [decision(2, 2)])
        g = h.gradient([kept], w, [1.0])
        alt = h.gradient([replaced], w, [1.0])
        self.assertGreater(g[15, 44], 0)
        np.testing.assert_allclose(g[15], -alt[15])
        self.assertEqual(alt[15, 46], 0)
        self.assertEqual(np.linalg.norm(h.gradient([kept], w, [0.0])), 0)

    def test_out_of_fold_prediction(self):
        rows = [sample(i, i % 2, [decision()]) for i in range(4)]
        before, _ = h.critic(rows)
        rows[0]["reward"] = 1
        after, _ = h.critic(rows)
        self.assertAlmostEqual(after[0][0] - before[0][0], 1)
        self.assertEqual(after[2][0], before[2][0])
        self.assertNotEqual(after[1][0], before[1][0])

    def test_replay_scores_current_policy_on_source_states(self):
        source = np.zeros((15, 56))
        w = source.copy()
        w[1, 0] = 0.3
        row = sample(0, 1, [decision()])
        grad = h.gradient([row], w, [1], {"source": source})
        self.assertAlmostEqual(grad[1, 0] / grad[2, 0], np.exp(2))
        self.assertEqual(grad[3, 0], 0)
        self.assertEqual(row["audit"]["trace"][0], decision())

    def test_mask_and_duration(self):
        w = h.actor(h.start("value"))
        x = decision()
        x[0] = 4
        with self.assertRaisesRegex(ValueError, "Illegal"):
            h.gradient([sample(0, 1, [x])], w, [1])
        with self.assertRaises(ValueError):
            h.gradient([sample(0, 1, [decision()] * 2)], w, [np.zeros(3)])

    def test_replay_sources(self):
        data = json.loads((h.OUT / "training.json").read_text())
        rows = json.loads(gzip.decompress((h.OUT / "starts.json.gz").read_bytes()))
        demo = [r for r in rows if r["phase"] == "demo"]
        self.assertEqual(len(demo), 768)
        self.assertEqual(len(data["seeds"]), 480)
        self.assertEqual(len(rows), 6912)
        for mode in ("escape", "deathmatch"):
            expected = {
                k: sum(r["reward"] == 1 and r["arm"] == k for r in h.closed(demo, mode))
                for k in h.teachers()
            }
            for step in data["studies"]["replay"]:
                self.assertEqual(expected, step[mode]["demonstrations"])

    def test_transfer_records(self):
        report = json.loads((h.OUT / "depth.json").read_text())
        blob = (h.OUT / "depth.json.gz").read_bytes()
        self.assertEqual(hashlib.sha256(blob).hexdigest(), report["sha256"])
        rows = json.loads(gzip.decompress(blob))
        self.assertEqual(len(rows), 768)
        development = json.loads((h.OUT / "training.json").read_text())["seeds"]
        self.assertTrue(set(development).isdisjoint(r["seed"] for r in rows))
        for band, stats in report["bands"].items():
            group = [r for r in rows if int(band) // 2 < r["depth"] <= int(band)]
            for arm, count in stats["away"].items():
                policy = [r for r in group if r["arm"] == arm]
                self.assertEqual(stats["openings"], len(policy))
                self.assertEqual(sum(r["away"] for r in policy), count)

    def test_demonstration_metric(self):
        weights = h.teachers()["sequenceDemo"]
        rows = [sample(1, 1, [decision()]), sample(2, 0.5, [decision()])]
        for r in rows:
            r["arm"] = "sequenceDemo"
        rows.append({**rows[0], "cell": "deathmatch22"})
        bank = {
            key: {"weights": weights}
            for key in ("step0", "replay1", "replay2", "replay3", "replay4")
        }
        scores = replay.measure(rows, bank)
        for entry in scores.values():
            self.assertEqual(entry["starts"], 1)
            self.assertAlmostEqual(entry["meanProbability"]["replay4"], 1 / 3)

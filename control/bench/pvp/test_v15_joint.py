import gzip
import hashlib
import json
import unittest

import numpy as np

import v15_joint as t


class JointTests(unittest.TestCase):
    def test_temperature_sweep_preserves_checkpoint(self):
        sweep = t.initial("sampling")
        self.assertEqual([w[-1] for w in sweep.values()], [0, 0.15, 0.40, 0.75])
        for weights in sweep.values():
            self.assertEqual(weights[:-1], t.FROZEN[:-1])

    def test_no_change_when_aligned(self):
        a = np.eye(3)
        for enabled in (False, True):
            update, info = t.project(a, 2 * a, enabled)
            self.assertTrue(np.allclose(update, 1.5 * a))
            self.assertEqual(info["conflicts"], 0)

    def test_projection_removes_opposing_updates_only(self):
        x = np.array([[1.0, 0.0], [1.0, 1.0], [0.0, 0.0]])
        y = np.array([[-1.0, 1.0], [0.0, 1.0], [0.0, 1.0]])
        control, _ = t.project(x, y, False)
        update, info = t.project(x, y, True)
        self.assertEqual(info["conflicts"], 1)
        self.assertTrue(np.allclose(control, (x + y) / 2))
        self.assertTrue(np.allclose(update[1:], control[1:]))
        self.assertTrue(np.allclose(update[0], [0.25, 0.75]))
        self.assertTrue(np.allclose(t.project(y, x, True)[0], update))

    def test_distance_and_kit_schedule(self):
        for stage in range(1, 5):
            first = t.FIRST + stage * 10000
            games, _ = t.design(
                "escape30", first, 12, t.initial("branches"), "branches", stage
            )
            kits = set()
            for g in games:
                m = g["mixed"]
                self.assertEqual("fork" in m, g["candidate"] == "branch")
                self.assertEqual(
                    m["explore"],
                    (4 * g["seed"] + 2 * int("fleet" in m) + g["side"]) & 0xFFFFFFFF,
                )
                if "fleet" in m:
                    kits.add(t.prev.q.group(g["seed"]))
                    self.assertEqual(
                        (m["defender"], m["attacker"]), t.prev.q.pair(g["seed"])
                    )
                if stage == 4:
                    self.assertNotIn("curriculumDepth", m)
                elif "curriculumDepth" in m:
                    self.assertTrue(
                        0 <= m["curriculumDepth"] <= (63, 127, 233)[stage - 1]
                    )
            self.assertEqual(len(kits), 8)

    def test_validation_is_shared_and_standard(self):
        baseline = None
        for study in t.STUDIES:
            games, _ = t.design("escape22", t.FIRST, 3, t.initial(study), study, 0)
            keys = set()
            for g in games:
                m = g["mixed"]
                for key in ("curriculumDepth", "fork", "development"):
                    self.assertNotIn(key, m)
                keys.add(
                    (
                        g["seed"],
                        g["side"],
                        g["rival"],
                        "fleet" in m,
                        json.dumps([m["defender"], m["attacker"]], sort_keys=True),
                    )
                )
            if baseline is None:
                baseline = keys
            self.assertEqual(keys, baseline)

    def test_selected_joint_models_and_scores(self):
        trained = json.loads((t.ROOT / "training.json").read_text())
        candidates = json.loads((t.ROOT / "candidates.json").read_text())
        selected = json.loads((t.ROOT / "model.json").read_text())
        blob = (t.ROOT / "starts.json.gz").read_bytes()
        self.assertEqual(hashlib.sha256(blob).hexdigest(), trained["sha256"])
        rows = json.loads(gzip.decompress(blob))
        self.assertEqual(len(rows), 8640)
        train = {r["seed"] for r in rows if r["phase"] == "train"}
        valid = {r["seed"] for r in rows if r["phase"] == "validation"}
        self.assertFalse(train & valid)
        self.assertEqual(len(train), 768)
        self.assertEqual(len(valid), 96)
        for s in t.STUDIES:
            group = [r for r in rows if r["study"] == s and r["phase"] == "validation"]
            report = t.select(s, candidates[s], group)
            self.assertEqual(report["metrics"], trained["studies"][s]["metrics"])
            self.assertEqual(selected[s]["weights"], candidates[s][report["winner"]])
            self.assertGreater(selected[s]["weights"][-1], 0)
            if s == "balance":
                self.assertTrue(report["winner"].startswith("pc"))
            for r in group:
                self.assertEqual(
                    r["reward"],
                    (r["alive"] + r["away"]) / 2
                    if r["cell"].startswith("escape")
                    else r["win"],
                )
                self.assertEqual(
                    sum(r["audit"]["counts"].values()), r["audit"]["steps"]
                )

    def test_paired_windows(self):
        data = json.loads((t.ROOT / "branches.json").read_text())
        stages = json.loads((t.ROOT / "training.json").read_text())["studies"][
            "branches"
        ]["stages"]
        self.assertEqual(data["pairs"], sum(s["reference"]["oneAway"] for s in stages))
        self.assertEqual(len(data["examples"]), data["pairs"])
        for example in data["examples"]:
            self.assertEqual(len(example["other"]), len(example["away"]))
            self.assertTrue(1 <= len(example["other"]) <= 6)
            self.assertLess(example["otherReward"], 1)

    def test_mode_probe_marginalizes_plans_and_respects_masks(self):
        from v15_joint_modes import marginal

        x = np.zeros((2, 56))
        x[:, 0] = 1
        offers = np.zeros((2, 7))
        offers[1, 1:] = -np.inf
        w = np.zeros((15, 56))
        w[0, 44] = 2
        w[7, 1] = 1
        p = marginal(t.prev.pack(w, 0.15), x, offers, 1)
        other = marginal(t.prev.pack(w, 0.15), x, offers, -1)
        self.assertGreater(p[0, 0], other[0, 0])
        self.assertTrue(np.allclose(p.sum(axis=1), 1))
        self.assertTrue(np.allclose(p[1], [1, 0, 0, 0, 0, 0, 0]))
        self.assertTrue(np.array_equal(x[:, 1], np.zeros(2)))

    def test_gradient_control_first_round_identical(self):
        with gzip.open(t.ROOT / "starts.json.gz") as f:
            data = json.load(f)
        first = [r for r in data if r["study"] == "balance" and r["stage"] == 1]
        self.assertEqual(len(first), 384)

        def keyed(k):
            return {
                (r["venue"], r["seed"], r["side"]): (
                    r["rival"],
                    r["depth"],
                    r["audit"]["hash"],
                    r["reward"],
                )
                for r in first
                if r["arm"] == k
            }

        self.assertEqual(keyed("plain"), keyed("pc"))

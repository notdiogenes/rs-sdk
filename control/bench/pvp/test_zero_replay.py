import unittest
from unittest.mock import patch

import zero_replay as study
from zero_replay import PROBES, contrast, z


class ReplayTests(unittest.TestCase):
    def test_pruning_keeps_complete_and_balanced_seeds(self):
        pools = study.retained()
        self.assertEqual(pools, study.retained())
        old = study.seed_groups(contrast.DESIGN)
        self.assertEqual(len(pools["keep"]), 1536)
        self.assertEqual(pools["keep"] - pools["prune"], old)
        self.assertTrue(0 < len(pools["random"] & old) < len(old))
        for name in ("prune", "random"):
            self.assertEqual(len(pools[name]), 1024)
            for a, b in zip(contrast.DESIGN, PROBES["timed"], strict=True):
                self.assertEqual(len(pools[name] & study.seed_groups([a, b])), 128)
            for role in study.ROLES:
                self.assertTrue(study.seed_groups(PROBES[role]) <= pools[name])

    def test_gate_training_schedule(self):
        for rival, cells in PROBES.items():
            for cell, first, _ in cells:
                games, _ = study.fixture(rival, cell, first, 1)
                self.assertEqual(len(games), 10)
                for i in (0, 5):
                    sample = games[i : i + 5]
                    self.assertEqual([g["side"] for g in sample], [i // 5] * 5)
                    self.assertEqual([g["zero"]["contrast"]["at"] // 24 for g in sample], [-1, 0, 1, 2, 3])
                    self.assertEqual({g["rival"] for g in sample}, {rival})
                    self.assertTrue(all(g["safety"] == 50 for g in sample))

    def test_rank_mean_and_floor(self):
        models = {"parent": dict.fromkeys(study.league.MODES, 0), "new": dict.fromkeys(study.league.MODES, 1)}
        rivals = {"one": models["parent"], "two": models["new"], "alias": models["new"]}
        rows = [
            {"cell": mode + "22", "arm": k, "rival": opp, "result": "ko", "utility": score}
            for mode in study.league.MODES
            for k, scores in (("parent", (4, 4, 4)), ("new", (9, 0, 0)))
            for opp, score in zip(rivals, scores, strict=True)
        ]
        self.assertEqual(study.select("red", models, rivals, rows)[0], models["new"])
        self.assertEqual(study.select("blue", models, rivals, rows)[0], models["parent"])
        for r in rows:
            r["utility"] = 0
        for role in study.ROLES:
            self.assertEqual(study.select(role, models, rivals, rows)[0], models["parent"])

    def test_invalid_search_record(self):
        row = {
            "seed": 1,
            "cell": "escape22",
            "arm": "a",
            "rival": "b",
            "result": "ko",
            "win": 1,
            "dead": 0,
            "ticks": 12,
            "utility": 9,
            "side": 0,
        }
        rows = [row, dict(row, side=1)]
        args = (["a"], ["b"], [("escape22", 1, 1)])
        study.audit_matches(rows, *args)
        with patch.dict(row, side=1), self.assertRaises(ValueError):
            study.audit_matches(rows, *args)
        with self.assertRaises(ValueError):
            study.audit_matches(rows[:1], *args)

    def test_reproduce(self):
        manifest = study.verify()
        self.assertEqual(len(manifest["actors"]), 9)
        self.assertEqual(manifest["starts"], 10240 + 2 * (2048 + 4096))
        for name in study.GATES:
            model = z.read(study.BASE / f"{name}.json")
            self.assertEqual(model["examples"], sum(model[k] for k in ("better", "worse", "equal")))
            self.assertEqual(len(model["weights"]), 53)
        self.assertEqual(len({manifest["actors"][name] for name in study.GATES}), 3)

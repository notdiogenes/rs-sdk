"""Population, depth alignment and independent Referee regression checks."""

import gzip
import json
import unittest
from collections import Counter

import v15_population as train
import v15_population_depth as depth
import v15_population_referee as ref


def rows(root):
    return json.loads(gzip.decompress((root / "starts.json.gz").read_bytes()))


class Population(unittest.TestCase):
    def test_archive(self):
        bank, digest = ref.audit()
        self.assertEqual(digest, ref.read(train.OUT / "training.json")["model"])
        self.assertEqual(bank["step0"], train.initialize()["open8"])
        self.assertNotEqual(bank["step8"], bank["step0"])
        for step in range(1, 9):
            block = [r for r in rows(train.OUT) if r["step"] == step]
            self.assertEqual(
                Counter(r["rival"] for r in block),
                {name: 64 for name in train.roster(step)},
            )
            for name in train.roster(step):
                group = [r for r in block if r["rival"] == name]
                self.assertEqual(sum(r["cell"].startswith("escape") for r in group), 32)
                self.assertEqual(sum(r["venue"] == "arena" for r in group), 32)

    def test_branches(self):
        games, _ = train.design("escape30", 100, 4, train.initialize(), 1)
        for g, h in zip(games[::2], games[1::2], strict=True):
            a = g["mixed"]
            self.assertTrue(a["autonomous"])
            self.assertFalse(
                any(a.get(k) for k in ("hunter", "pursuing", "southProbe"))
            )
            self.assertEqual(
                h, dict(g, mixed=dict(a, explore=a["explore"] ^ 0xAAAAAAAA))
            )
        self.assertEqual(
            [g["mixed"].get("curriculumDepth") for g in games[:8:2]], list(train.DEPTHS)
        )

    def test_trajectory_pairs(self):
        data = rows(train.OUT)
        result = depth.compare(data)
        self.assertEqual(result, ref.read(train.OUT / "depth.json"))
        for r in result.values():
            self.assertEqual(
                r["personalExits"] + r["personalLogouts"], r["outcomes"]["escape"]
            )
            self.assertLessEqual(
                r["escapeVsDeath"] + r["winVsDeath"], r["survivalChanged"]
            )
        with self.assertRaises(ValueError):
            depth.compare(data[1:])

    def test_seed_collision(self):
        with self.assertRaises(ValueError):
            ref.check_seeds({ref.FIRST})

    def test_scorecard(self):
        report = ref.read(ref.OUT / "qualification.json")
        data = rows(ref.OUT)
        self.assertEqual(
            report["sha256"],
            ref.previous.sha((ref.OUT / "starts.json.gz").read_bytes()),
        )
        standard = [r for r in data if not r["panel"].startswith("depth")]
        probes = [r for r in data if r["panel"].startswith("depth")]
        self.assertEqual(report["starts"], len(standard))
        self.assertEqual(report["diagnostics"], len(probes))
        self.assertEqual(ref.previous.summary(standard), report["panels"])
        self.assertEqual(ref.compare(probes), report["depths"])
        self.assertEqual(len({r["seed"] for r in data}), report["seeds"])
        self.assertTrue(all(r["rival"] == "v14" for r in data))

import unittest
from collections import Counter

import v15_trio_referee as ref


class Fixtures(unittest.TestCase):
    def test_replacement(self):
        for step, seed, wanted in (
            (2, 4186023012, 4183023004),
            (4, 4186043004, 4183043012),
            (5, 4186053004, 4183053012),
        ):
            r = {"step": step, "cell": "deathmatch22", "seed": seed}
            self.assertEqual(ref.expected(r)["seed"], wanted)
            self.assertEqual(ref.expected(dict(r, archive="matched"))["seed"], seed)

    def test_shared_learner_stream(self):
        weights = {
            "v14": [0],
            "curiosity": [1],
            "capacity": [2],
            "observations": [3],
            "credit": [4],
        }
        for panel in ref.DESIGN:
            batch, _ = ref.schedule(
                weights["v14"],
                weights,
                (panel, "fixed", "arena"),
                "escape30",
                ref.FIRST,
                1,
            )
            for game in batch:
                arm = game["candidate"]
                self.assertEqual(game["agents"][game["side"]], arm)
                if arm == "v14":
                    self.assertNotIn("explore", game["mixed"])
                else:
                    self.assertEqual(game["mixed"]["v15"], weights[arm])
                    self.assertEqual(
                        game["mixed"]["explore"],
                        ref.prev.mid.stream(ref.FIRST, game["side"], 0),
                    )
            self.assertEqual(len(batch), 20 if panel == "standard" else 32)

    def test_quarantine(self):
        records = [
            {"seed": s, "invalid": s == 3 and j == 1}
            for s in (2, 3, 4)
            for j in range(3)
        ]
        rows, _, bad = ref.previous.select(records, [("deathmatch22", 2, 3)], 2, 3)
        self.assertEqual(Counter(r["seed"] for r in rows), {2: 3, 4: 3})
        self.assertEqual(len(bad), 1)
        with self.assertRaises(ValueError):
            ref.previous.select(records[:-1], [("deathmatch22", 2, 3)], 2, 3)


class Evidence(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        v14, cls.parent, cls.banks, reports = ref.audit()
        cls.output = ref.read(ref.OUT / "qualification.json")
        cls.tracking = ref.read(ref.OUT / "retention.json")
        cls.weights = {
            "v14": v14,
            "curiosity": cls.parent,
            **{a: b["step8"] for a, b in cls.banks.items()},
        }
        cls.models = {k: r["model"] for k, r in reports.items()}
        cls.omitted = ref.unpack(ref.OUT / "unscored.json.gz")

    def test_digests(self):
        for summary, name, key in (
            (self.output, "starts", "sha256"),
            (self.tracking, "monitor", "sha256"),
            (self.output, "unscored", "unscoredSha256"),
        ):
            path = ref.OUT / f"{name}.json.gz"
            self.assertEqual(summary[key], ref.prev.old.sha(path.read_bytes()))
            self.assertEqual(summary["models"], self.models)

    def test_retention(self):
        raw = ref.unpack(ref.OUT / "monitor.json.gz") + self.omitted["monitor"]
        rows, summary = ref.retention(raw, self.parent, self.banks)
        self.assertEqual(len(rows), 1600)
        self.assertEqual(summary["updates"], self.tracking["updates"])
        self.assertEqual(summary["invalid"], self.tracking["invalid"])
        raw[0]["checkpoint"] = "invalid"
        with self.assertRaises(ValueError):
            ref.retention(raw, self.parent, self.banks)

    def test_benchmark(self):
        raw = ref.unpack(ref.OUT / "starts.json.gz") + self.omitted["qualification"]
        rows, design, bad = ref.validate(raw, self.weights)
        self.assertEqual(len(rows), 5888)
        self.assertEqual(bad, self.output["invalid"])
        self.assertEqual(
            set(ref.starts(design)), set(ref.starts(self.output["design"]))
        )
        self.assertEqual(ref.compare(rows), self.output["results"])
        self.assertEqual(
            Counter(r["arm"] for r in rows),
            {"v14": 768, **{a: 1280 for a in ("curiosity", *ref.ARMS)}},
        )
        with self.assertRaises(ValueError):
            ref.validate(raw + [raw[0]], self.weights)
        raw[0]["stream"] = -1
        with self.assertRaises(ValueError):
            ref.validate(raw, self.weights)


if __name__ == "__main__":
    unittest.main()

"""Release evidence, live fixture parity and independent Stride gates."""

import unittest
from dataclasses import replace
from unittest.mock import patch

import stride_referee as ref


class StrideTest(unittest.TestCase):
    def test_plan(self):
        self.assertFalse(set(ref.FIRST.seeds).intersection(ref.SECOND.seeds))
        for run in ref.FIRST, ref.SECOND:
            self.assertEqual(ref.digest([run.browser, run.arena]), run.plan)
            seeds = set(run.seeds)
            self.assertEqual(len(seeds), 1536)
            self.assertFalse(seeds & ref.recheck.STUDY.holdout)
            self.assertFalse(any(s in ref.DEVELOPMENT for s in seeds))

    def test_contact_and_runner(self):
        old = ref.read(ref.browser.MODEL)
        models = {"v14": old, "stride": {"weights": old["weights"] + [0] * 16}}
        for panel in ref.FIRST.arena:
            games, _ = ref.schedule(models, panel, "escape30", 100, 1)
            self.assertEqual(len(games), 8 if panel == "arena" else 4)
            self.assertEqual({g["side"] for g in games}, {0, 1})
            for g in games:
                m = g["mixed"]
                self.assertTrue(m["verifyEscape"] and m["rivalContactRoutes"])
                self.assertEqual(m["contactRoutes"], g["candidate"] == "v14")
                self.assertEqual(m["weights"], models[g["candidate"]]["weights"])
                self.assertEqual(m["rivalWeights"], old["weights"])
                self.assertFalse(m.get("pursuing"))
                self.assertEqual(bool(m.get("hunter")), g["rival"] == "hunter")
                self.assertEqual(
                    m.get("southProbe"), None if panel == "arena" else panel
                )

    def test_qualification_and_promotion(self):
        def panel(low=0):
            return {
                "field": {"low": low, "delta": 0},
                **{
                    arm: {
                        "west": 0,
                        "postContactWest": 0,
                        "incomingContact": 1,
                        "timeouts": 0,
                        "targetErrors": 0,
                        "disengaged": 1,
                    }
                    for arm in ref.ARMS
                },
            }

        modes = {"escape": panel(), "deathmatch": panel()}
        probes = {"immediate": panel(), "short": panel()}
        self.assertTrue(ref.gates(modes, probes)["qualified"])
        self.assertFalse(ref.gates(modes, probes)["promote"])
        modes["escape"] = panel(0.01)
        self.assertTrue(ref.gates(modes, probes)["promote"])
        for field in ("west", "postContactWest", "timeouts", "targetErrors"):
            probes["short"]["stride"][field] = 1
            self.assertFalse(ref.gates(modes, probes)["qualified"])
            probes["short"]["stride"][field] = 0
        with patch.dict(probes["short"]["stride"], {"incomingContact": 0}):
            self.assertFalse(ref.gates(modes, probes)["qualified"])
        for mode in modes:
            with patch.dict(modes, {mode: panel(-0.051)}):
                self.assertFalse(ref.gates(modes, probes)["qualified"])

    def test_balanced_seats_retained_per_seed(self):
        rows = [
            {
                "cell": cell,
                "seed": seed,
                "arm": arm,
                "utility": 10 * int((arm == "stride") == bool(side)),
            }
            for cell in ("deathmatch22", "deathmatch30")
            for seed in range(3)
            for arm in ref.ARMS
            for side in (0, 1)
        ]
        self.assertEqual(ref.interval(rows), {"delta": 0, "low": 0, "high": 0})

    def test_reject_changed_freeze(self):
        with self.assertRaisesRegex(ValueError, "Incorrect release checkpoint"):
            ref.frozen(replace(ref.FIRST, sha256="0" * 64))

    def test_duel_binding(self):
        for run in (ref.FIRST, ref.SECOND):
            candidate = run.study.freeze()[0]["v14"]
            trials = run.study.fixtures(run.first + 128)
            self.assertEqual(len(trials), 128)
            for game in trials:
                expected = candidate["weights"] if game["arm"] == "v14" else None
                self.assertEqual(game.get("weights"), expected)

    def test_first_failures_excluded_from_new_holdout(self):
        with ref.gzip.open(ref.FIRST.study.out / "starts.jsonl.gz") as src:
            failed = [r for r in map(ref.json.loads, src) if r["result"] == "timeout"]
        self.assertEqual(len(failed), 6)
        self.assertEqual(
            {r["seed"] for r in failed},
            {4160002042, 4160002020, 4160000035, 4160000051, 4160000043},
        )
        self.assertTrue(all(r["expired"] and r["panel"] == "escape" for r in failed))
        self.assertFalse(set(ref.SECOND.seeds).intersection(r["seed"] for r in failed))
        used, _ = ref.development_seeds(ref.SECOND)
        self.assertEqual(
            used.intersection(ref.FIRST.seeds), {r["seed"] for r in failed}
        )

    def test_trace_reproduces_timeouts(self):
        keys = (
            "seed",
            "side",
            "arm",
            "safety",
            "actionDigest",
            "ticks",
            "expired",
            "lost",
            "lastRoll",
        )
        for run in (ref.FIRST, ref.SECOND):
            folder = run.study.out
            with ref.gzip.open(folder / "starts.jsonl.gz") as src:
                expected = sorted(
                    tuple(r[k] for k in keys)
                    for r in map(ref.json.loads, src)
                    if r["panel"] == "escape" and r["result"] == "timeout"
                )
            traces = ref.read(folder / "timeouts.json")
            self.assertEqual(
                sorted(tuple(r[k] for k in keys) for r in traces), expected
            )
            for row in traces:
                self.assertLess(row["maxClearTicks"], 11)
                self.assertEqual(row["tickLockedSeparated"][0][0], 0)

    def test_duplicate_starts(self):
        with ref.gzip.open(ref.FIRST.out / "arena.json.gz") as stream:
            rows = ref.json.load(stream)
        rows[0] = rows[1]
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            ref.validate(rows)

    def test_archive(self):
        for run in (ref.FIRST, ref.SECOND):
            self.assertEqual(len(ref.verify(run)["browser"]), 5)


if __name__ == "__main__":
    unittest.main()

"""Protocol, duel accounting and archive checks for Escape qualification."""

import unittest
from itertools import product

import zero_escape_referee as trial


class EscapeRefereeTest(unittest.TestCase):
    def test_seed_audit(self):
        self.assertEqual(
            trial.check_split(trial.DESIGN),
            {3_780_000_000 + 500 * b + 1000 * c + i for b, c, i in product(range(2), range(2), range(256))},
        )
        for start in (3_750_000_000, 3_765_000_000, 3_781_000_000, 3_784_000_000):
            with self.assertRaises(ValueError):
                trial.check_split([trial.bt.blocks(start + 500 * b, 256, trial.CELLS) for b in range(2)])

    def test_schedule_uses_frozen_policies_both_ways(self):
        models, hashes = trial.freeze()
        previous = trial.read(trial.replay.BASE / "referee" / "study.json")["actors"]
        self.assertEqual(hashes, {k: previous[k] for k in trial.ARMS})
        for actor in trial.ARMS:
            self.assertEqual(models[actor]["deathmatch"], trial.z.TIMED["deathmatch"])
        for cell, first, _ in trial.DESIGN[0]:
            games, _ = trial.schedule(models, cell, first, 2)
            expected = set(product(range(first, first + 2), trial.ARMS, (0, 1), trial.RIVALS))
            expected.update(product(range(first, first + 2), ("red",), (0, 1), ("blue",)))
            for g in games:
                a, i, r = g["candidate"], g["side"], g["rival"]
                expected.remove((g["seed"], a, i, r))
                self.assertEqual(g["safety"], 50)
                self.assertEqual(g["gear"][i]["spare"], 4675)
                self.assertEqual(g["gear"][1 - i]["spare"], 2415 if r == "interceptor" else 4675)
                self.assertEqual(g["encounter"]["successor"], models[a]["escape"])
                if r == "blue":
                    self.assertEqual(g["encounter"]["rivalPolicy"], models["blue"]["escape"])
            self.assertFalse(expected)

    def test_duel_perspectives(self):
        row = next(r for r in trial.common.read(trial.replay.BASE / "referee") if r["cell"] == "escape30")
        row.update(arm="red", rival="blue", oppCovered=1)
        for win, dead, mutual, blue_win, blue_dead in (
            (1, 0, 0, 0, 1),
            (0, 1, 0, 1, 0),
            (0, 1, 1, 0, 1),
            (0, 0, 0, 0, 0),
        ):
            row.update(win=win, dead=dead, mutual=mutual, utility=5 * win + 4 * (1 - dead))
            other = trial.opponent(row)
            self.assertEqual((other["win"], other["dead"]), (blue_win, blue_dead))
            self.assertEqual(other["stock"], -row["stock"])
            self.assertEqual(other["damage"], row["taken"])
            self.assertEqual(other["side"], 1 - row["side"])
            self.assertEqual(other["utility"], 5 * blue_win + 4 * (1 - blue_dead))

    def test_opponent_weight_and_seat_pairing(self):
        rows = []
        for block, group in enumerate(trial.DESIGN):
            for cell, first, n in group:
                for seed, side in product(range(first, first + n), (0, 1)):
                    for arm, foe in product(trial.ARMS, trial.RIVALS):
                        selected = (
                            arm == "red" and foe != "interceptor" or arm == "blue" and foe == "interceptor"
                        )
                        win = selected and side == (seed % 2)
                        rows.append(
                            {
                                "cell": cell,
                                "block": block,
                                "seed": seed,
                                "side": side,
                                "arm": arm,
                                "rival": foe,
                                "utility": 9 * win,
                            }
                        )
                    # One Red win and one mutual KO per seed. Blue gets no wins.
                    win = side == seed % 2
                    rows.append(
                        {
                            "cell": cell,
                            "block": block,
                            "seed": seed,
                            "side": side,
                            "arm": "red",
                            "rival": "blue",
                            "win": int(win),
                            "dead": int(not win),
                            "mutual": int(not win),
                        }
                    )
        expected = {
            ("all", "red", "timed"): 0.6,
            ("all", "blue", "timed"): 0.3,
            ("all", "red", "blue"): 0.3,
            ("distinct", "red", "timed"): 0.45,
            ("distinct", "blue", "timed"): 0.45,
            ("distinct", "red", "blue"): 0,
            ("duel", "red", "blue"): 50,
        }
        self.assertAlmostEqual(trial.TAIL, 1 / 280)
        for r in trial.family(rows):
            value = expected.pop((r["panel"], r["candidate"], r["reference"]))
            self.assertEqual(r["seeds"], 1024)
            for metric in ("low", "change", "high"):
                self.assertAlmostEqual(r[metric], value)
        self.assertFalse(expected)
        with self.assertRaisesRegex(ValueError, "Missing"):
            list(trial.family(rows[1:]))
        with self.assertRaisesRegex(ValueError, "Duplicated"):
            list(trial.family(rows + [rows[-1]]))

    def test_qualification_requires_strict_majorities_and_both_bounds(self):
        rows = [
            {"arm": a, "rival": r, "result": "ko", "win": int(i < 1025)}
            for a, r, i in product(("red", "blue"), trial.RIVALS, range(2048))
        ]
        intervals = [
            {"panel": p, "candidate": a, "reference": "timed", "low": 0.01}
            for a, p in product(("red", "blue"), trial.PANELS)
        ]
        self.assertTrue(all(r["passed"] for r in trial.decision(rows, intervals).values()))
        intervals[0]["low"] = 0
        self.assertFalse(trial.decision(rows, intervals)["red"]["passed"])
        intervals[0]["low"] = 0.01
        rows[0]["win"] = 0
        self.assertFalse(trial.decision(rows, intervals)["red"]["passed"])
        rows[0]["win"] = 1
        rows[-1]["result"] = "timeout"
        self.assertFalse(trial.decision(rows, intervals)["blue"]["passed"])

    def test_legacy_thresholds_apply_to_each_level(self):
        scores = [
            {
                "panel": panel,
                "cell": cell,
                "arm": arm,
                "rival": "all",
                "dps": trial.ix.go.TARGET + 0.1,
                "wins": 6,
                "starts": 10,
                "score": 1.0 if arm == "v9" else 0.98,
                "rivalExits": int(arm == "v9"),
            }
            for panel, cell, arm in product(trial.HISTORY, trial.CELLS, ("v9", "timed"))
        ]
        rows = [{"cell": c, "result": "ko"} for c in trial.CELLS]
        self.assertTrue(trial.history_decision(scores, rows)["passed"])
        for score in scores:
            if score["cell"] == "escape22" and score["arm"] == "timed":
                score.update(dps=trial.ix.go.TARGET, wins=5, score=0.979, rivalExits=1)
        rows[1]["result"] = "timeout"
        audit = trial.history_decision(scores, rows)
        self.assertFalse(audit["passed"])
        self.assertTrue(all(audit["cells"]["escape30"].values()))
        self.assertFalse(any(audit["cells"]["escape22"].values()))

    def test_frozen_study(self):
        dest = trial.BASE / "arena"
        rows = trial.common.read(dest)
        trial.check(rows)
        self.assertEqual(len(rows), 20480)
        summary = trial.read(dest / "qualification.json")
        self.assertEqual(summary["actors"], trial.freeze()[1])
        self.assertEqual(summary["startsSHA256"], trial.ref.digest(trial.common.csv_bytes(rows)))
        self.assertEqual((dest / "family.csv").read_bytes(), trial.common.csv_bytes(list(trial.family(rows))))

import unittest
from unittest.mock import patch

import zero_escape_history as history


class HistoryTests(unittest.TestCase):
    def test_historical_boundaries(self):
        def row(panel, arm, cell):
            return {
                "cell": cell,
                "arm": arm,
                "panel": panel,
                "rival": "all",
                "score": 1 if arm == "v9" else 0.98,
                "dps": history.ix.go.TARGET + 0.00001,
                "wins": 129,
                "starts": 256,
                "rivalExits": 1 if arm == "v9" else 0,
            }

        scores = [row(p, a, c) for p in history.PANELS for a in ("timed", "v9") for c in history.CELLS]
        rows = [{"cell": c, "result": "ko"} for c in history.CELLS]
        self.assertTrue(history.gates(scores, rows)["passed"])
        for panel, key, value, failed in (
            ("field", "score", 0.97999, "score"),
            ("field", "dps", history.ix.go.TARGET, "target"),
            ("direct", "wins", 128, "majority"),
            ("south", "rivalExits", 1, "runners"),
        ):
            target = next(
                r for r in scores if r["cell"] == "escape22" and r["arm"] == "timed" and r["panel"] == panel
            )
            with patch.dict(target, {key: value}):
                outcome = history.gates(scores, rows)
                self.assertFalse(outcome["passed"])
                self.assertFalse(outcome["cells"]["escape22"][failed])
                self.assertTrue(all(outcome["cells"]["escape30"].values()))
        with patch.dict(rows[0], result="timeout"):
            self.assertFalse(history.gates(scores, rows)["passed"])

    def test_schedule(self):
        models = history.actors()
        starts = 0
        for panel, design in history.PANELS.items():
            for c, s, n in design:
                sample, _ = history.schedule(panel, c, s, 1, models)
                starts += len(sample) * n
                self.assertEqual({g["candidate"] for g in sample}, {"red", "blue", "v9"})
                self.assertEqual({g["side"] for g in sample}, {0, 1})
                for g in sample:
                    self.assertEqual(g["safety"], 50)
                    self.assertFalse(g["gear"][0]["deathmatch"])
        self.assertEqual(starts, 6720)

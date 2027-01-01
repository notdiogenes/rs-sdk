"""Pursuit search boundaries and promotion isolation."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import os
import time

import progress
import pursuit_search as p
import rs_pvp_referee as combat

a = p.a


class Pursuit(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))

    def test_independent_seeds_and_roles(self):
        seen = set()
        for cycle in (0, 1, 2798, 2799):
            train, validation, matched, runner = p.schedule(
                cycle, benchmark=(cycle == 2799)
            )
            for blocks in [*train, validation, matched, runner]:
                ids = {s for v, c, start, n in blocks for s in range(start, start + n)}
                self.assertEqual(len(ids), sum(b[3] for b in blocks))
                self.assertFalse(seen & ids)
                self.assertEqual(
                    {(z[0], z[1]) for z in blocks},
                    {(v, "escape" + l) for v in p.VENUES for l in p.LEVELS},
                )
                seen |= ids
        self.assertLess(max(seen), a.schedule(0, 8)[0][0][0][2])
        for invalid in (-1, 2799, 2800):
            with self.assertRaises(ValueError):
                p.schedule(invalid)
        self.assertNotEqual(a.ROOT, p.ROOT)

    def test_unbiased_population(self):
        pool = p.population(p.PARENT, 77)
        self.assertEqual(pool, p.population(p.PARENT, 77))
        self.assertEqual(len(pool), 7)
        self.assertEqual(pool[0]["w"], a.PARENT["w"])
        self.assertFalse(any(pool[0]["spells"]))
        for i in (1, 3, 5):
            for key in ("w", "spells"):
                self.assertTrue(
                    p.np.allclose(
                        p.np.add(pool[i][key], pool[i + 1][key]) / 2, pool[0][key]
                    )
                )
        self.assertEqual(pool[1]["w"], pool[0]["w"])
        self.assertEqual(pool[3]["spells"], pool[0]["spells"])
        for member in pool:
            for k in ("attack", "keep", "motion", "wait"):
                self.assertEqual(p.model(member)[k], a.PARENT[k])
        with self.assertRaises(ValueError):
            p.model(dict(pool[0], w=[1]))

    def test_no_spell_or_tactic_reward(self):
        base = dict(
            kos=8,
            byVenue={"arena": 4, "wilderness": 4},
            byLevel={"22": 5, "30": 3},
            timeouts=1,
        )
        more = dict(base, opening=500, rooted=500, requests=500, firstRoot=0)
        self.assertEqual(p.best([base, more]), 0)
        self.assertIsNone(p.best([base, base, more], True))
        win = dict(
            base,
            kos=9,
            byVenue={"arena": 4, "wilderness": 5},
            byLevel={"22": 5, "30": 4},
        )
        self.assertEqual(p.best([base, base, win], True), 2)
        for loss in [
            dict(win, timeouts=2),
            dict(win, byLevel={"22": 4, "30": 5}),
            dict(win, byVenue={"arena": 6, "wilderness": 3}),
        ]:
            self.assertIsNone(p.best([base, base, loss], True))
        self.assertIsNone(p.best([base, win, win], True))

    def test_screen_blocks_holdouts_and_keeps_combat_gate(self):
        self.assertEqual(
            combat.CHECKS,
            {
                "duel",
                "allCombat",
                "noVenueLoss",
                "noKitLoss",
                "headToHead",
                "noExtraTimeouts",
            },
        )
        with patch.object(p, "qualify") as judge, patch.object(
            p, "panel", return_value=([dict(kos=1, timeouts=0)] * 2, [])
        ):
            report, champion = p.cycle(self.root, 0, p.PARENT, 1, lambda: False)
            self.assertEqual(report["outcome"], "screened-out")
            self.assertEqual(champion, p.PARENT)
            judge.assert_not_called()
        self.assertFalse(list(self.root.glob("*/breakthrough.json")))
        with self.assertRaises(ValueError):
            p.referee([], [])

    def test_retention_and_resume_are_isolated(self):
        def fake(root, n, champion, workers, stop):
            return dict(cycle=n, outcome="rejected"), champion

        with patch.object(p, "cycle", side_effect=fake):
            for i in range(2):
                p.run(self.root, 2, 1, lambda: False)
                state = a.read(self.root / "state.json")
                self.assertEqual(state["next"], i + 1)
                self.assertEqual(state["champion"], p.PARENT)
            state["champion"]["w"][0] += 1
            a.write(self.root / "state.json", state)
            with self.assertRaises(ValueError):
                p.run(self.root, 2, 1, lambda: False)

    def test_progress_and_replay(self):
        self.assertIsNone(progress.pursuit_snapshot(self.root, time.time()))
        folder = self.root / "cycle-000000"
        summary = dict(kos=5, timeouts=0, fights=8)
        a.write(self.root / "state.json", dict(next=1, retained=0))
        a.write(folder / "round-01/result.json", dict(scores=[summary], games=8))
        a.write(folder / "validation/result.json", dict(scores=[summary] * 3, games=24))
        a.write(folder / "summary.json", dict(outcome="rejected", selected=2))
        a.write(folder / "matched/result.json", dict(games=1024))
        a.write(folder / "runner/result.json", dict(games=1536))
        snap = progress.pursuit_snapshot(self.root, time.time())
        self.assertEqual(snap["fights"], 2592)
        self.assertEqual(snap["validation"]["candidate"], summary)
        self.assertEqual(snap["generation"]["winner"], summary)
        self.assertEqual(snap["retained"], 0)

    @unittest.skipUnless(
        os.environ.get("PVP_PURSUIT_REPLAY"), "requires the built local simulator"
    )
    def test_baseline_parity_and_real_decisions(self):
        z = ("wilderness", "escape22", 4134900000, 8)
        pool = p.population(p.PARENT, z[2])
        ref = p.fights(z, [p.PARENT], p.RIVALS, True, original=True)
        rows = p.fights(z, pool, p.RIVALS, True)
        p.validate(z, rows, len(pool), p.RIVALS, True)
        for before, after in zip(ref, [r for r in rows if not r["trial"]], strict=True):
            self.assertEqual(before, {k: after[k] for k in before})
        self.assertTrue(any(r["spellChanges"] for r in rows))
        self.assertTrue(any(r["requests"] for r in rows))
        self.assertTrue(any(r["rooted"] for r in rows))
        for key, value in [
            ("errors", 1),
            ("opening", [0]),
            ("kit", "other"),
            ("collect", True),
        ]:
            with self.assertRaises(ValueError):
                p.validate(
                    z,
                    [dict(rows[0], **{key: value}), *rows[1:]],
                    len(pool),
                    p.RIVALS,
                    True,
                )

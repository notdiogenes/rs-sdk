import gzip
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

import progress
import wilderness as w
from wilderness import a, ref, sim


class Wilderness(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())) / "wilderness"

    def test_no_legacy_venues_or_overlap(self):
        used = set()
        for cycle in (0, 1, 23999):
            rounds, validation, matched, direct = w.schedule(cycle)
            for stage in [*rounds, validation, matched, direct]:
                expected = {"escape30"} if stage in rounds else {"escape22", "escape30"}
                self.assertEqual({c for _, c, *_ in stage}, expected)
                for v, _, s, n in stage:
                    self.assertEqual(v, "wilderness")
                    self.assertFalse(used.intersection(range(s, s + n)))
                    used.update(range(s, s + n))
        with self.assertRaises(ValueError):
            w.schedule(24000)

    def test_both_seats_clean_fixtures(self):
        for held in (False, True):
            games, _ = sim.fixtures(
                "escape30", 3200000000, 32, [], [(0, 1), (1, 0)], held
            )
            self.assertEqual(len(games), 128)
            for g in games:
                m = g["mixed"]
                self.assertTrue(m["verifyEscape"] and m["autonomous"])
                self.assertFalse(g["gear"][0]["deathmatch"])
                self.assertNotIn("fleet", m)
                for key in ("defender", "attacker"):
                    self.assertNotIn(1305, m[key]["worn"].values())
                    self.assertNotIn(1305, [i for i, _ in m[key]["pack"]])

    def test_logout_needs_separation_and_proof(self):
        sample = dict(
            frames=[[0] * 21],
            clearSeats=[1],
            leaving=[1],
            logoutProof=dict(seat=1, combatLocked=True, clearTicks=11, accepted=True),
        )
        game = dict(sample=sample, side=0, dead=[False, False], outcome="logout")
        self.assertEqual(sim.ending(game), "opponentEscape")
        self.assertEqual(ref.VALUE["opponentEscape"], 0)
        game["side"] = 1
        self.assertEqual(sim.ending(game), "escape")
        sample["leaving"] = []
        self.assertEqual(sim.ending(game), "mutual")
        sample["leaving"] = [0]
        with self.assertRaises(ValueError):
            sim.ending(game)
        sample["leaving"] = [1]
        sample["logoutProof"]["accepted"] = False
        with self.assertRaises(ValueError):
            sim.ending(game)

    def test_frozen_source_and_legacy_data(self):
        p = w.initial(self.root.parent)
        source = self.root.parent / "autonomous/state.json"
        model = a.initial()
        a.write(source, dict(champion=model, digest=a.checkpoint_id(model)))
        prior = source.read_bytes()
        state = w.run(self.root, 1, 1, lambda: True)
        self.assertEqual(state["champion"], p)
        self.assertEqual(source.read_bytes(), prior)
        state["champion"]["intent"][0][0] = 3
        a.write(self.root / "state.json", state)
        with self.assertRaises(ValueError):
            w.run(self.root, 1, 1, lambda: True)

    def test_disjoint_matched_and_direct(self):
        def rows(start, direct):
            return [
                dict(
                    trial=i,
                    seed=s,
                    side=k,
                    rival=1 - i if direct else 2,
                    kit="a",
                    end="win" if i else "death",
                    level=22 if s % 2 else 30,
                    opening=[s, k],
                    loadout=str(s),
                    changes=0,
                    returns=0,
                    intent=[1, 0, 0],
                )
                for s in range(start, start + 8)
                for k in range(2)
                for i in range(2)
            ]

        match, direct = rows(0, False), rows(10, True)
        result = ref.judge(match, direct, [2])
        self.assertTrue(result["passed"])
        self.assertEqual(len(result["checks"]), 6)
        direct[0]["end"] = "win"
        for r in direct:
            r["end"] = "win"
        self.assertFalse(ref.judge(match, direct, [2])["checks"]["headToHead"])
        with self.assertRaises(ValueError):
            ref.judge(match, rows(0, True), [2])
        with self.assertRaises(ValueError):
            ref.judge(match[:-1], direct, [2])
        match[0]["loadout"] = "wrong"
        with self.assertRaises(ValueError):
            ref.judge(match, direct, [2])

    def test_no_double_count_or_replay(self):
        stage = self.root / "cycle-000000/round-01"
        blocks = w.blocks(3200000000, 16)
        pool = [w.initial(self.root.parent)]
        with self.assertRaises(a.Paused):
            w.play(stage, blocks, pool, [(0, 0)], 1, lambda: True)
        for block in blocks:
            _, cell, first, n = block
            rows = [
                dict(
                    seed=s,
                    side=i,
                    trial=0,
                    rival=0,
                    level=int(cell[-2:]),
                    end="win",
                    changes=0,
                    returns=0,
                    intent=[1, 0, 0],
                    opponentIntent=[1, 0, 0],
                )
                for s in range(first, first + n)
                for i in (0, 1)
            ]
            sim.P.save(a.destination(stage, block), rows)
        a.status(self.root, phase="self-play", cycle=0, generation=1)
        self.assertEqual(progress.wilderness_snapshot(self.root, 0)["fights"], 32)
        rows = w.play(stage, blocks, pool, [(0, 0)], 1, lambda: False)
        w.finish(stage, dict(games=32, winner=0, scores=w.board(rows, 1)))
        self.assertEqual(progress.wilderness_snapshot(self.root, 0)["fights"], 32)
        with self.assertRaises(ValueError):
            w.play(stage, blocks, pool, [(0, 1)], 1, lambda: False)
        a.destination(stage, blocks[0]).write_bytes(gzip.compress(b"[]"))
        with self.assertRaises(ValueError):
            w.play(stage, blocks, pool, [(0, 0)], 1, lambda: False)

    @skipUnless(
        os.environ.get("PVP_WILDERNESS_REPLAY"), "requires the built local simulator"
    )
    def test_live_orders_and_logout_proof(self):
        seed = 3300700000
        parent = w.initial(self.root.parent)
        pool = w.population(parent, seed, 0, 1)
        rows = w.play(
            self.root / "smoke",
            w.blocks(seed, 16, practice=True)[:1],
            pool + [parent, pool[1]],
            [(i, j) for i in (1, 2) for j in (9, 10)],
            1,
            lambda: False,
        )
        self.assertEqual(len(rows), 64)
        for key in ("intent", "opponentIntent"):
            for i in range(3):
                self.assertTrue(any(r[key][i] for r in rows))
        self.assertTrue(any(r["returns"] for r in rows))
        logouts = [
            r for r in rows if r["end"] == "escape" and r["terminal"] == "logout"
        ]
        self.assertTrue(logouts)
        for r in logouts:
            self.assertIn(r["side"], r["withdrawal"])
            self.assertTrue(r["logout"]["accepted"])
            self.assertTrue(r["logout"]["combatLocked"])
            self.assertEqual(r["logout"]["clearTicks"], 11)

    @skipUnless(
        os.environ.get("PVP_WILDERNESS_REPLAY"), "requires the built local simulator"
    )
    def test_north_square_contact(self):
        # Recreate the positions at the cycle 59 failure, without depending on
        # the private trainer checkpoint or changing the map/visibility guard.
        root = self.root / "sim"
        root.mkdir(parents=True)
        parent = w.initial(self.root.parent)
        sim.stage(
            root,
            [
                dict(
                    a.seq.policy(parent["combat"]),
                    w=parent["w"],
                    spells=parent["spells"],
                )
            ],
        )
        a.b.bench.edit(
            root / sim.P.LOCK / "pvp.ts",
            [
                ("p.members = true;", "p.x = 3113; p.z = 3759 + i; p.members = true;"),
                (
                    "p.x !== (lane ? lane.x + 3 * i : spec.mobile ? spawn(gear?.[i], i).x : 3100 + i)",
                    "p.x !== 3113",
                ),
                (
                    "p.z !== (lane ? lane.z : spec.mobile ? spawn(gear?.[i], i).z : 3540)",
                    "p.z !== 3759 + i",
                ),
            ],
        )
        folder = self.root / "contact"
        folder.mkdir()
        rows = sim.simulate(
            root,
            folder,
            ("escape30", 4140241819, 1),
            [parent["intent"]],
            [(0, 0)],
            False,
        )
        self.assertEqual(
            sorted(r["opening"] for r in rows),
            [[3113, 3759, 3113, 3760], [3113, 3760, 3113, 3759]],
        )
        self.assertTrue(all(r["ticks"] > 0 for r in rows))

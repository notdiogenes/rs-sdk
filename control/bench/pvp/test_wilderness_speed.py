"""Check practice-only staging and the worker's completion signal."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

import speed
import wilderness as w
import wilderness_speed as fast


class PracticeWorker(TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.parent = w.initial(self.root)
        self.stage = self.root / "cycle-000000"

    def staged(self, name):
        folder = self.stage / name / "worker"
        folder.mkdir(parents=True)
        model = self.parent
        w.sim.stage(
            folder,
            [
                dict(
                    w.a.seq.policy(model["combat"]),
                    w=model["w"],
                    spells=model["spells"],
                )
            ],
        )
        return folder

    def test_stages(self):
        for name in ("validation", "referee", "round-01"):
            with self.subTest(name=name):
                root = self.staged(name)
                src = root / "server/engine/src"
                original = src.resolve()
                runner = Path("engine/script/ScriptRunner.ts")
                before = (original / runner).read_bytes()
                speed.enable_streams(root)
                enabled = name == "round-01"
                self.assertEqual((root / "practice-ready").exists(), enabled)
                self.assertFalse((root.parent / "practice-optimized").exists())
                self.assertEqual(src.is_symlink(), not enabled)
                self.assertEqual((original / runner).read_bytes(), before)
                self.assertEqual(
                    (src / runner).read_text().count("case ScriptOpcode.")
                    - before.count(b"case ScriptOpcode."),
                    15 if enabled else 0,
                )
                kit = root / w.sim.P.LOCK / "combat-loadout.ts"
                self.assertEqual("calculateSupplies" in kit.read_text(), enabled)

    def test_unreviewed_handler_falls_back(self):
        root = self.staged("round-01")
        with patch.dict(fast.SOURCES, {"handlers/CoreOps.ts": "changed"}):
            speed.enable_streams(root)
        self.assertTrue((root / "server/engine/src").is_symlink())
        self.assertFalse((root / "practice-ready").exists())
        self.assertNotIn(
            "cachedSupplies", (root / w.sim.P.LOCK / "combat-loadout.ts").read_text()
        )

    @skipUnless(os.environ.get("PVP_WORKER_SMOKE"), "requires built engine")
    def test_completed_batch_is_reported(self):
        path = self.stage / "round-01"
        rows = w.play(
            path,
            [("wilderness", "escape30", 3200000000, 1)],
            [self.parent],
            [(0, 0)],
            1,
            lambda: False,
        )
        self.assertEqual({r["side"] for r in rows}, {0, 1})
        self.assertTrue((path / "practice-optimized").is_file())

    @skipUnless(os.environ.get("PVP_WORKER_SMOKE"), "requires built engine")
    def test_blocked_route_heartbeat(self):
        # Hold both seats on empty routes beyond the server's no-response limit.
        root = self.staged("round-04")
        speed.enable_streams(root)
        lock = root / w.sim.P.LOCK
        speed.replace(
            lock / "pvp.ts",
            "const action = decisions[i];",
            """if (frame === 1010) {
                const stats = sample as any;
                if (players.every(p => World.currentTick-p.lastResponse === 1)
                    && [stats.full, stats.rivalFull].every(s => s.emptyPaths === frame))
                    throw Error('Verified 1010 blocked walks per client');
                throw Error('Missing heartbeat or blocked walks');
            }
            const action = {walk:[players[i].x,players[i].z]};""",
        )
        speed.replace(
            lock / "pvp.ts",
            "done ? null : decide[i](frame, v)",
            "null",
        )
        engine = speed.Engine()
        self.addCleanup(engine.close)
        with (
            patch.object(speed, "engines", [engine], create=True),
            patch.object(speed, "venue", "wilderness", create=True),
            patch.object(speed.bench.LocalGame, "_spawn", speed.field_spawn),
            self.assertRaisesRegex(RuntimeError, "Verified 1010 blocked walks per client"),
        ):
            w.sim.simulate(
                root, self.root, ("escape30", 3200004324, 1),
                [self.parent["intent"]], [(0, 0)], False,
            )


class ArenaRecovery(TestCase):
    def test_reused_world_preflight(self):
        import json
        import sys

        # Exercise the actual subprocess protocol with deterministic failures.
        program = """
import sys
from pathlib import Path
log = Path('requests')
for request in sys.stdin:
    with log.open('a') as f:
        f.write(request)
    count = len(log.read_text().splitlines())
    if count in (int(n) for n in sys.argv[1]):
        print('BATCH_ERROR Error: ' + sys.argv[2], flush=True)
        sys.exit(1)
    print('BATCH_DONE', flush=True)
"""
        guard = "Expected a trimmed arena"
        cases = [
            ("2", guard, "wilderness", "false", 3, True),
            ("23", guard, "wilderness", "false", 3, False),
            ("1", guard, "wilderness", "false", 1, False),
            ("2", "Lost fighter", "wilderness", "false", 2, False),
            ("2", guard, "wilderness", "true", 2, False),
            ("2", guard, "arena", "false", 2, False),
        ]
        for failures, reason, venue, ge, count, success in cases:
            with self.subTest(case=(failures, reason, venue, ge)), TemporaryDirectory() as tmp:
                engine = speed.Engine()
                args = ((venue, True), [sys.executable, "-c", program, failures, reason],
                        tmp, dict(os.environ, GE_ENABLED=ge))
                try:
                    if failures != "1":
                        engine.send(*args, {"seed": 1})
                    if success:
                        engine.send(*args, {"seed": 2})
                    else:
                        with self.assertRaisesRegex(RuntimeError, reason):
                            engine.send(*args, {"seed": 2})
                finally:
                    engine.close()
                rows = (Path(tmp) / "requests").read_text().splitlines()
                self.assertEqual([json.loads(row)["seed"] for row in rows],
                                 [2] if failures == "1" else [1, 2, 2][:count])

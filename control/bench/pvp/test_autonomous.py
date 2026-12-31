from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import autonomous as a


def result(wins=9, timeouts=0):
    return dict(wins=wins, timeouts=timeouts, byVenue={k: wins // 3 for k in a.VENUES})


class Pipeline(TestCase):
    def setUp(self):
        t = TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root = Path(t.name)

    def test_disjoint(self):
        seen = a.archived.seeds(a.archived.DESIGN)
        for i in (0, 1, 2, 35000):
            tr, v, (m, d, f) = a.schedule(i, 32)
            blocks = sum(tr, []) + v + m + d + f
            seeds = a.archived.seeds(blocks)
            self.assertEqual(len(seeds), sum(z[-1] for z in blocks))
            self.assertFalse(seeds & seen)
            seen.update(seeds)
            self.assertEqual(len(a.archived.seeds(m + d + f)), 416)
        with self.assertRaises(ValueError):
            a.schedule(50000, 8)

    def test_guard(self):
        c = result()
        loss = result(18)
        loss["byVenue"]["duel"] = 2
        self.assertIsNone(a.promising([c, c, c, loss, result(18, 1)]))
        self.assertIsNone(a.promising([c, result(12), result(12)]))
        self.assertEqual(a.promising([c, c, result(15), result(18)]), 3)

    def test_lock(self):
        with a.exclusive(self.root):
            with self.assertRaisesRegex(RuntimeError, "active"), a.exclusive(self.root):
                pass
        with a.exclusive(self.root):
            pass

    def test_recovery(self):
        z = a.schedule(0, 1)[0][0][0]
        folder = self.root
        path = a.destination(folder, z)
        with self.assertRaises(a.Paused):
            a.simulate(folder, [z], [a.PARENT], None, 1, stop=lambda: True)
        path.write_bytes(b"ok")
        pool = [a.PARENT]
        with patch.object(a, "ProcessPoolExecutor", side_effect=AssertionError):
            a.simulate(folder, [z], pool, None, 1)
        with self.assertRaisesRegex(ValueError, "Changed inputs"):
            a.simulate(folder, [z], [a.initial()], None, 1)
        a.save_stage(folder, dict(phase="ready"))
        self.assertEqual(a.load_stage(folder)["phase"], "ready")
        path.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "Changed simulation"):
            a.load_stage(folder)

    def test_resume_and_rejection(self):
        def rejected(*args):
            return dict(outcome="rejected")

        with patch.object(a, "cycle", side_effect=rejected):
            state = a.run(self.root, 2, 1, 2, lambda: False)
            self.assertEqual(state["next"], 2)
            self.assertEqual(state["champion"], a.initial())
            self.assertEqual(a.run(self.root, None, 1, 1, lambda: True)["next"], 2)
            with self.assertRaisesRegex(ValueError, "rounds"):
                a.run(self.root, 1, 1, 1, lambda: False)
            self.assertEqual(a.run(self.root, None, 1, 1, lambda: False)["next"], 3)

    def pipeline(self, outcome):
        def fake_sim(folder, *args, **kwargs):
            a.write(folder / "inputs.json", {})

        def advance(i, h, pool):
            return a.weights(pool[1]), dict(policy=a.checkpoint_id(pool[1]), selected=1)

        def validate(folder, blocks, pool, workers, stop):
            fake_sim(folder)
            score = [
                dict(
                    result(8 if j == 2 and outcome == "screened-out" else 9 + j),
                    digest=a.checkpoint_id(p),
                )
                for j, p in enumerate(pool)
            ]
            return dict(scores=score, winner=a.promising(score))

        def judge(folder, design, candidate, workers, stop):
            fake_sim(folder)
            stats = {
                k: dict(
                    success=dict(delta=0.01, interval975=[0.002, 0.02]),
                    timeout=dict(delta=0),
                    incumbent=dict(success=40),
                    challenger=dict(success=41),
                )
                for k in [
                    "combat",
                    "duel",
                    "arena",
                    "wilderness",
                    "competing",
                    "unseen",
                    "native",
                    "reconstructed",
                    "direct",
                ]
            }
            if outcome == "rejected":
                stats["direct"]["success"]["delta"] = 0
            checks = a.observer.gate(stats)
            return dict(
                comparison=stats,
                checks=checks,
                passed=all(checks.values()),
                baseline=a.checkpoint_id(a.PARENT),
                candidate=a.checkpoint_id(candidate),
            )

        with patch.object(a, "simulate", side_effect=fake_sim), patch.object(
            a.train, "advance", side_effect=advance
        ), patch.object(a, "validate", side_effect=validate), patch.object(
            a, "qualify", side_effect=judge
        ) as referee:
            state = a.run(
                self.root,
                1,
                1,
                2 if outcome == "breakthrough" else 1,
                lambda: False,
                True,
            )
            self.assertEqual(referee.call_count, int(outcome != "screened-out"))
            self.assertEqual(state["last"], outcome)
            self.assertEqual(state["next"], 1)
            self.assertEqual(
                (self.root / "cycle-000000" / "breakthrough.json").exists(),
                outcome == "breakthrough",
            )
            self.assertEqual(
                state["champion"] == a.initial(), outcome != "breakthrough"
            )

    def test_screened(self):
        self.pipeline("screened-out")

    def test_referee_rejection(self):
        self.pipeline("rejected")

    def test_breakthrough(self):
        self.pipeline("breakthrough")

    def test_orphan(self):
        (self.root / "cycle-000000").mkdir()
        with self.assertRaisesRegex(ValueError, "Missing state"):
            a.run(self.root, 1, 1, 1, lambda: False)

    def test_failed_worker(self):
        with patch.object(a, "cycle", side_effect=ValueError("simulator failed")):
            with self.assertRaises(ValueError):
                a.run(self.root, 1, 1, 1, lambda: False)
            self.assertEqual(a.read(self.root / "status.json")["phase"], "failed")
            self.assertEqual(a.read(self.root / "state.json")["next"], 0)

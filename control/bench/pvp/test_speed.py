from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import speed as s

a = s.a


class Scheduling(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.blocks = [("arena", "deathmatch22", 100, 8), ("duel", "duel", 110, 8)]
        self.pool = [a.initial()]

    def test_resume(self):
        # Stock input manifest and one completed Arena block.
        with self.assertRaises(a.Paused):
            s.original(self.root, self.blocks, self.pool, None, 1, stop=lambda: True)
        old = a.destination(self.root, self.blocks[0])
        old.write_bytes(b"keep")
        calls = []

        def worker(folder, z):
            calls.append(z)
            a.b.parity.save(
                a.destination(folder, z),
                [
                    dict(trial=t, seed=i)
                    for t in range(2)
                    for i in range(z[2], z[2] + z[3])
                ],
            )
            return 1

        def threads(count, **kwargs):
            return s.futures.ThreadPoolExecutor(count)

        session = s.Session(2, 1, 4)
        with patch.object(s.futures, "ProcessPoolExecutor", threads), patch.object(
            s, "fragment", worker
        ):
            session.simulate(self.root, self.blocks, self.pool, None)
        self.assertEqual(old.read_bytes(), b"keep")
        self.assertEqual(len(calls), 2)
        rows = a.train.read(a.destination(self.root, self.blocks[1]))
        self.assertEqual(
            [(r["trial"], r["seed"]) for r in rows],
            [(t, n) for t in range(2) for n in range(110, 118)],
        )
        s.original(self.root, self.blocks, self.pool, None, 1, stop=lambda: True)
        with self.assertRaisesRegex(ValueError, "Changed inputs"):
            session.simulate(self.root, self.blocks, [a.PARENT], None)

    def test_referee_keeps_original(self):
        with patch.object(s, "original") as original:
            s.Session(2, 1, 4).simulate(
                self.root, self.blocks, self.pool, None, 1, design="full"
            )
            original.assert_called_once()

    def test_tuner(self):
        path = self.root / "report.json"

        def fake(folder, config, *_):
            return dict(
                fights=1728,
                config=config,
                digest="same",
                seconds=10 if config == (3, 1, 8) else 20,
            )

        with patch.object(s, "capacity", return_value=6), patch.object(
            s, "timed", fake
        ):
            s.tune(path)
        self.assertEqual(a.read(path)["winner"]["config"], [3, 1, 8])
        self.assertTrue(all(c[0] * c[1] <= 4 for c in s.candidates(4, (4, 1, 8))))

    def test_refuse_mismatch(self):
        path = self.root / "report.json"
        with patch.object(s, "capacity", return_value=4), patch.object(
            s,
            "timed",
            side_effect=[
                dict(fights=1728, seconds=10, digest="base"),
                dict(digest="different"),
            ],
        ):
            with self.assertRaisesRegex(ValueError, "mismatch"):
                s.tune(path)
        self.assertFalse(path.exists())

    def test_drain_only_started_blocks(self):
        seen = []

        def run(folder, part):
            seen.append(part)
            a.b.parity.save(a.destination(folder, part), [dict(trial=0, seed=part[2])])
            return 1

        session = s.Session(1, 1, 4)
        with TemporaryDirectory() as tmp, s.futures.ThreadPoolExecutor(1) as executor:
            with patch.object(s, "fragment", run), self.assertRaises(a.Paused):
                session.schedule(
                    self.root, Path(tmp), self.blocks, executor, lambda: bool(seen)
                )
        self.assertEqual(seen, s.split(self.blocks[1], 4))
        self.assertFalse(a.destination(self.root, self.blocks[0]).exists())
        self.assertTrue(a.destination(self.root, self.blocks[1]).exists())

    def test_keep_stock_if_faster(self):
        path = self.root / "tuning.json"

        def fake(folder, config, *_):
            return dict(
                fights=1728, config=config, digest="same", seconds=11 if config else 10
            )

        with patch.object(s, "capacity", return_value=3), patch.object(
            s, "timed", fake
        ):
            s.tune(path)
        self.assertIsNone(a.read(path)["winner"]["config"])

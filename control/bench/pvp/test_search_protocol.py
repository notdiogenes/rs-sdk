import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import search_protocol as protocol
import pursuit_search as p
import pursuit_entry
import rs_pvp_referee as ref
import near_misses as search
import mechanics

a = protocol.a


class Protocol(unittest.TestCase):
    def test_separate_seeds(self):
        def seeds(blocks):
            return [i for _, _, s, n in blocks for i in range(s, s + n)]

        with protocol.weapons(), patch.object(a.archived, "DIRECT", ref.DIRECT):
            for rounds in (1, 8, 32):
                train, validation, design = a.schedule(100, rounds)
                self.assertEqual(design, protocol.schedule_v1(100, rounds)[2])
                ids = seeds(
                    [b for panel in [*train, validation, *design] for b in panel]
                )
                self.assertEqual(len(seeds(validation)), 192)
                self.assertEqual(len(ids), len(set(ids)))
                self.assertFalse(
                    set(ids) & set(seeds(search.extra_blocks(100, rounds, 0)))
                )
        rounds, val, match, runner = protocol.pursuit_schedule(p, 20, p.schedule)
        self.assertEqual((match, runner), p.schedule(20)[2:])
        ids = seeds([b for group in [*rounds, val, match, runner] for b in group])
        self.assertEqual(len(ids), len(set(ids)))
        self.assertLess(max(ids), p.schedule(21)[0][0][0][2])
        self.assertEqual((len(rounds), len(seeds(val))), (8, 128))

    def test_resume_and_reject_changed_manifest(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            spec = protocol.WEAPONS
            self.assertTrue(protocol.begin(root, spec))
            a.write(root / "round-01/inputs.json", {})
            self.assertTrue(protocol.begin(root, spec))
            with self.assertRaises(ValueError):
                protocol.begin(root, protocol.PURSUIT)
            path = root / "cycle-000003/round-01/inputs.json"
            a.write(path, {})

            def observe(*args):
                return len(p.schedule(args[1])[0]), p.ROUNDS

            with patch.object(pursuit_entry, "original", observe):
                self.assertEqual(pursuit_entry.cycle(root, 3, None, 1, None), (4, 4))
                self.assertEqual(pursuit_entry.cycle(root, 4, None, 1, None), (8, 8))
            self.assertEqual(p.ROUNDS, 4)

    def test_energy_crosses_all_omissions(self):
        for pair in range(8):
            for seat in (0, 1):
                seen = []
                for block in range(10):
                    seed = 4140000000 + 16 * block + pair * 2 + seat
                    _, one, two = protocol.practice(seed, False)
                    for kit in (one, two):
                        pack = {x for x, _ in kit["pack"]}
                        self.assertNotIn(1305, pack | set(kit["worn"].values()))
                        self.assertEqual(
                            set(protocol.kits.WEAPONS) - pack,
                            set(protocol.kits.WEAPONS[pair : pair + 1]),
                        )
                    seen.append(one.get("strata", {}).get("energy"))
                self.assertCountEqual(seen, [None] * 5 + [0, 25, 50, 75, 100])

    def test_controls_and_threshold(self):
        def row(w):
            return dict(
                wins=w,
                timeouts=0,
                byVenue=dict.fromkeys(a.VENUES, w),
                byKit=dict(native=w),
                paired=[dict(delta=4, se=3), dict(delta=2, se=1)],
            )

        rows = [row(10), row(12), row(14)]
        self.assertEqual(protocol.promising(rows), 2)
        rows[2]["byKit"]["native"] = 11
        self.assertIsNone(protocol.promising(rows))
        rows[2] = row(14)
        rows[2]["paired"][1]["se"] = 2
        self.assertIsNone(protocol.promising(rows))
        group = [dict(seed=s, win=1) for s in range(192)]
        self.assertEqual(protocol.margins(group, [group])[0], dict(delta=0, se=0))

    def test_new_cycle_reproducible(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            h = [a.weights(a.initial())] * 3

            def observe(*args):
                self.assertIs(a.train.training_kits, mechanics.practice)
                pool = a.population(h, 4140000000, 2, 8)
                self.assertEqual(pool[0], a.seq.policy(mechanics.expand(h[0])))
                for model in pool:
                    for row in (1, 4):
                        self.assertEqual(a.weights(model)[row], h[0][row])
                return pool

            state = dict(
                next=0,
                rounds=8,
                champion=a.initial(),
                baseline=a.checkpoint_id(a.PARENT),
                digest=a.checkpoint_id(a.initial()),
            )
            with patch.object(search, "original_cycle", observe):
                self.assertEqual(
                    search.cycle(root, state, 1, None),
                    search.cycle(root, state, 4, None),
                )

    def test_batch_timing(self):
        import progress
        import os

        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            stage = root / "referee"
            a.write(stage / "inputs.json", dict(blocks=[1, 2, 3]))
            os.utime(stage / "inputs.json", (100, 100))
            for i in (1, 2):
                path = stage / f"{i}.json.gz"
                path.touch()
                os.utime(path, (100 + 10 * i, 100 + 10 * i))
            stats = progress.telemetry(root, dict(phase="referee"), 130)
            self.assertEqual(
                stats, dict(stage="referee", batches=2, total=3, age=10, eta=None)
            )
            stage.rename(root / "validation")
            self.assertEqual(
                progress.telemetry(root, dict(phase="validation"), 130)["eta"], 10
            )

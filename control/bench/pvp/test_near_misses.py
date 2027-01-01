"""Population selection, qualification isolation and pinned resume contracts."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import numpy as np

import near_misses as search
import progress

a = search.a


class NearMiss(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.champion = a.initial()
        self.history = [a.weights(self.champion)]
        self.state = dict(
            next=8,
            rounds=8,
            champion=self.champion,
            digest=a.checkpoint_id(self.champion),
            baseline=a.checkpoint_id(a.PARENT),
        )

    def archive(self, n, seed=None):
        policy = a.population(self.history, n if seed is None else seed, 0, 8)[1]
        folder = self.root / f"cycle-{n:06d}"
        validation = folder / "validation"
        scores = [
            dict(
                games=384,
                wins=180 + 3 * i,
                timeouts=0,
                digest=a.checkpoint_id(p),
                byVenue={k: 60 + i for k in a.VENUES},
            )
            for i, p in enumerate([a.PARENT, self.champion, policy])
        ]
        a.write(validation / "inputs.json", dict(actors=[s["digest"] for s in scores]))
        a.save_stage(validation, dict(scores=scores, winner=2))
        a.write(folder / "candidate.json", policy)
        return policy

    def test_bounded_unique_excludes_current_and_old(self):
        for n in range(6):
            self.archive(n)
        self.archive(6, seed=5)
        champ = self.archive(7)
        self.state.update(champion=champ, digest=a.checkpoint_id(champ))
        self.assertEqual(
            [m["cycle"] for m in search.parents(self.root, self.state)], [6, 4, 3, 2]
        )
        self.state["next"] = 24
        self.assertEqual(search.parents(self.root, self.state), [])

    def test_no_referee_signal(self):
        self.archive(3)
        folder = self.root / "cycle-000003"
        before = search.parents(self.root, self.state)
        for path in ["summary.json", "breakthrough.json", "referee/result.json"]:
            (folder / path).parent.mkdir(exist_ok=True)
            (folder / path).write_text("forbidden invalid json")
        self.assertEqual(before, search.parents(self.root, self.state))
        self.assertEqual(before[0]["cycle"], 3)

    def test_population_budget_rotation_replay_and_controls(self):
        self.archive(1)
        self.archive(3)
        expected = search.plan(self.root, self.state)
        original = a.population

        def observe(*args):
            pools = []
            for i in range(8):
                stock = original(self.history, 100 + i, i, 8)
                pool = a.population(self.history, 100 + i, i, 8)
                self.assertEqual(len(pool), 9)
                self.assertEqual(pool[0], stock[0])
                for j in (1, 2):
                    for row in search.lineup.ACTIVE:
                        self.assertEqual(
                            a.weights(pool[j])[row], a.weights(stock[j])[row]
                        )
                for j in range(1, 7):
                    for row in (1, 4):
                        self.assertEqual(a.weights(pool[j])[row], self.history[0][row])
                self.assertNotEqual(pool[-2:], stock[-2:])
                center = np.mean([a.weights(p) for p in pool[-2:]], axis=0)
                np.testing.assert_allclose(
                    center, expected[i % 2]["weights"], atol=1e-12
                )
                pools.append(pool)
            return pools

        with patch.object(search, "original_cycle", side_effect=observe):
            first = search.cycle(self.root, self.state, 2, lambda: False)
            self.assertEqual(
                first, search.cycle(self.root, self.state, 6, lambda: False)
            )
        self.assertIs(a.population, original)
        self.assertEqual(
            a.contenders(self.history + [a.weights(first[0][7])])[:2],
            [a.PARENT, self.champion],
        )

    def test_finish_partial_legacy_cycle(self):
        self.archive(3)
        folder = self.root / "cycle-000008"
        a.write(folder / "round-01/inputs.json", dict(actors=[]))
        with patch.object(
            search, "original_cycle", side_effect=lambda *_: a.population
        ):
            self.assertIs(
                search.cycle(self.root, self.state, 2, lambda: False), a.population
            )
        self.assertFalse((folder / "population.json").exists())
        self.state["next"] += 1
        self.assertEqual(search.plan(self.root, self.state)[0]["cycle"], 3)

    def test_resume_changed_parent_and_plan(self):
        self.archive(3)
        search.plan(self.root, self.state)
        self.archive(3, seed=9)
        with self.assertRaisesRegex(ValueError, "Changed population"):
            search.plan(self.root, self.state)
        a.write(self.root / "cycle-000003/candidate.json", self.champion)
        with self.assertRaisesRegex(ValueError, "Invalid candidate"):
            search.parents(self.root, self.state)

    def test_data_for_progress(self):
        self.archive(0)
        search.plan(self.root, self.state)
        folder = self.root / "cycle-000008"
        for i, k in enumerate([7, 4, 8, 0], 1):
            a.write(folder / f"round-{i:02d}" / "result.json", dict(selected=k))
        data = progress.population_status(
            self.root, dict(phase="self-play", generation=5, cycle=8), self.state
        )
        self.assertEqual(
            data, dict(cycle=8, sources=[0], active=0, wins=2, generations=4)
        )

    def test_all_six_vetoes_stand(self):
        for check, key, field, value in [
            ("duel", "duel", "interval975", [0, 0.03]),
            ("allCombat", "combat", "interval975", [-0.01, 0.03]),
            ("noVenueLoss", "arena", "delta", -1),
            ("noKitLoss", "native", "delta", -1),
            ("headToHead", "direct", "delta", 0),
            ("noExtraTimeouts", "combat", "timeout", 1),
        ]:
            stats = {
                k: dict(
                    success=dict(interval975=[0.01, 0.03], delta=1),
                    timeout=dict(delta=0),
                )
                for k in [
                    "duel",
                    "arena",
                    "wilderness",
                    "combat",
                    "competing",
                    "native",
                    "unseen",
                    "reconstructed",
                    "direct",
                ]
            }
            if field == "timeout":
                stats[key]["timeout"]["delta"] = value
            else:
                stats[key]["success"][field] = value
            checks = a.observer.gate(stats)
            self.assertEqual(len(checks), 6)
            self.assertEqual([k for k, passed in checks.items() if not passed], [check])

    def test_coverage_reservation(self):
        for rounds in (1, 8, 32):
            train, val, design = a.schedule(7, rounds)
            used = {
                seed
                for group in (*train, val, *design)
                for _, _, start, size in group
                for seed in range(start, start + size)
            }
            for slot in range(10 if rounds == 32 else rounds * 3):
                extra = search.extra_blocks(7, rounds, slot)
                self.assertEqual(
                    [(v, c) for v, c, *_ in train[0]], [(v, c) for v, c, *_ in extra]
                )
                for v, c, start, size in extra:
                    self.assertEqual(size, 8)
                    self.assertEqual(start % 8, 0)
                    self.assertLessEqual(
                        start + size, a.schedule(8, rounds)[0][0][0][2]
                    )
                    seeds = set(range(start, start + size))
                    self.assertFalse(seeds & used)
                    used.update(seeds)
        with self.assertRaisesRegex(ValueError, "No spare"):
            search.extra_blocks(7, 32, 10)

    def test_no_recovery_for_other_errors_or_healthy_generation(self):
        with (
            patch.object(search, "original_advance") as advance,
            patch.object(a, "simulate") as sim,
        ):
            advance.return_value = self.history[0], dict(selected=0)
            self.assertEqual(
                search.advance(0, self.history, [], 7, 2, lambda: False),
                advance.return_value,
            )
            advance.side_effect = ValueError("Wrong self-play controller")
            with self.assertRaisesRegex(ValueError, "Wrong self-play controller"):
                search.advance(0, self.history, [], 7, 2, lambda: False)
            sim.assert_not_called()

    def test_inactive_side_still_blocks(self):
        folder = self.root / "cycle-000007/round-01"
        base = a.schedule(7, 8)[0]
        inactive = [
            [dict(panel=v, optionCounts=[1, int(v != "arena")]) for v in a.VENUES]
        ]
        with (
            patch.multiple(a.train, OUT=folder, TRAIN=base),
            patch.object(a.train, "ledger", return_value=inactive),
            patch.object(search, "extend") as extend,
        ):
            with self.assertRaises(a.Paused):
                search.advance(0, self.history, [], 7, 1, lambda: True)
            extend.assert_not_called()
            with self.assertRaisesRegex(ValueError, "Inactive side after 3"):
                search.advance(0, self.history, [], 7, 1, lambda: False)
            self.assertEqual(extend.call_count, 3)
            self.assertEqual(len(base[0]), 6)
            self.assertEqual(
                a.read(self.root / "status.json")["decisions"]["arena"], [1, 0]
            )
            inactive[0][0]["optionCounts"] = [1, -1]
            with self.assertRaisesRegex(ValueError, "Invalid self-play decision"):
                search.advance(0, self.history, [], 7, 1, lambda: False)
            self.assertEqual(extend.call_count, 3)

    def test_paused_recovery_preserves_original_and_scores_all(self):
        folder = self.root / "cycle-000007/round-01"
        folder.mkdir(parents=True)
        base = a.schedule(7, 8)[0]
        extra = search.extra_blocks(7, 8, 0)
        pool = a.population(self.history, base[0][0][2], 0, 8)

        def ledger(blocks, *_):
            active = len(blocks) > 6
            return [
                [
                    dict(
                        panel=v,
                        optionCounts=[1, int(active or v != "arena")],
                        win=0,
                        timeout=0,
                    )
                    for v, _, _, _ in blocks
                ]
                for _ in pool
            ]

        def run():
            return search.advance(0, self.history, pool, 7, 2, lambda: False)

        with (
            patch.multiple(a.train, OUT=folder, TRAIN=base),
            patch.object(a.train, "ledger", side_effect=ledger),
            patch.object(a, "simulate", side_effect=a.Paused) as sim,
        ):
            for block in base[0]:
                a.train.path(block).write_bytes(b"original")
            with self.assertRaises(a.Paused):
                run()
            first = a.train.path(base[0][0])
            first.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Changed fights"):
                run()
            first.write_bytes(b"original")
            for block in extra:
                a.destination(folder / "coverage-1", block).write_bytes(b"partial")
            sim.side_effect = None
            _, report = run()
            self.assertEqual(sim.call_args.args[1], extra)
            self.assertEqual(report["games"], 12 * 9)
            self.assertEqual(report["coverage"][0]["before"]["arena"], [18, 0])
            self.assertEqual(report["decisions"]["arena"], [36, 36])
            self.assertEqual(first.read_bytes(), b"original")
            a.write(folder / "inputs.json", {})
            a.save_stage(folder, report)
            self.assertEqual(len(a.load_stage(folder)["records"]), 12)
            a.train.path(extra[0]).write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Changed simulation data"):
                a.load_stage(folder)

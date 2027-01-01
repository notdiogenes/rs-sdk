"""Qualification boundaries for the installed population launcher."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import near_misses
import rs_pvp_referee as ref
import progress

a = ref.a


class Expanded(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.state = dict(next=9, rounds=8)

    def promote(self, n):
        p = a.initial()
        report = dict(
            cycle=n,
            outcome="breakthrough",
            candidate=a.checkpoint_id(p),
            checks=dict.fromkeys(
                (
                    "duel",
                    "allCombat",
                    "headToHead",
                    "noExtraTimeouts",
                    "noKitLoss",
                    "noVenueLoss",
                ),
                True,
            ),
        )
        path = self.root / f"cycle-{n:06d}/breakthrough.json"
        a.write(path, dict(report=report, model=p))
        return path

    def test_only_previous_distinct_champions(self):
        path = self.promote(0)
        self.promote(4)
        self.promote(9)
        a.write(self.root / "cycle-000006/candidate.json", a.initial())
        models = ref.roster(self.root, 9)
        self.assertEqual(
            [*ref.BUILTIN, *models],
            ["v15.3", "v16", "v16.3", "v16.4", "patched v16.5", "champion 0"],
        )
        self.assertEqual(models["patched v16.5"], a.PARENT)
        self.assertNotEqual(models["v16.4"], a.PARENT)
        saved = a.read(path)
        saved["report"]["checks"]["duel"] = False
        a.write(path, saved)
        with self.assertRaisesRegex(ValueError, "Invalid autonomous champion"):
            ref.roster(self.root, 9)

    def test_worker_publishes_each_panel_and_restores_opponents(self):
        models = ref.roster(self.root, 14)
        with patch.object(a.archived, "DIRECT", ref.DIRECT):
            design = a.schedule(14, 8)[2]
        pool = [a.PARENT, a.initial()]
        original = a.b.RIVALS
        for panel in design:
            block = panel[0]
            target = a.destination(self.root, block)
            expected = (*ref.BUILTIN, *models) if panel is design[0] else original

            def evaluate(blocks, actors):
                self.assertEqual(blocks, [block])
                self.assertEqual(actors, pool)
                self.assertEqual(a.b.RIVALS, expected)
                staged = a.observer.path(block)
                self.assertNotEqual(staged.parent, self.root)
                self.assertFalse(target.exists())
                staged.write_bytes(b"complete")

            with patch.object(a.observer, "evaluate", evaluate):
                ref.worker(models, self.root, block, pool, None, design)
            self.assertEqual(target.read_bytes(), b"complete")
            self.assertEqual(a.b.RIVALS, original)

    def test_plan_and_upgrade(self):
        old = a.schedule(9, 8)

        def inspect(*_):
            return a.schedule(9, 8)

        expanded = ref.run_cycle(inspect, self.root, self.state, 1, lambda: False)
        self.assertEqual(expanded[:2], old[:2])
        self.assertEqual(
            expanded, ref.run_cycle(inspect, self.root, self.state, 2, lambda: False)
        )
        self.assertEqual(a.schedule(9, 8), old)
        self.promote(1)
        with self.assertRaisesRegex(ValueError, "Changed Referee plan"):
            ref.run_cycle(inspect, self.root, self.state, 2, lambda: False)
        self.state["next"] = 10
        a.write(self.root / "cycle-000010/round-01/inputs.json", {})
        self.assertEqual(
            ref.run_cycle(inspect, self.root, self.state, 2, lambda: False), old
        )

    def test_all_seed_boundaries(self):
        for rounds in (1, 8, 32):
            with patch.object(a.archived, "DIRECT", ref.DIRECT):
                train, val, (match, direct, frozen) = a.schedule(9, rounds)
                self.assertEqual(len(a.archived.seeds(match + direct + frozen)), 704)
                self.assertEqual(len(a.archived.seeds(direct)) * 2, 768)
                for v in a.VENUES:
                    self.assertEqual(sum(n * 2 for k, _, _, n in direct if k == v), 256)
                all_blocks = sum(train, []) + val + match + direct + frozen
                used = a.archived.seeds(all_blocks)
                self.assertEqual(len(used), sum(b[3] for b in all_blocks))
                self.assertFalse(
                    used & a.archived.seeds(near_misses.extra_blocks(9, rounds, 0))
                )
                for size in [1, 6, 8, 16]:
                    self.assertEqual(
                        a.archived.seeds(ref.batches(match, size)),
                        a.archived.seeds(match),
                    )

    def test_expanded_and_legacy_progress(self):
        refrow = dict(
            incumbent=dict(success=100, starts=576),
            challenger=dict(success=101, starts=576),
        )
        vs = dict(
            incumbent=dict(success=375, starts=768),
            challenger=dict(success=381, starts=768),
        )
        comparison = dict.fromkeys((*a.VENUES, "combat"), refrow)
        comparison["direct"] = vs
        names = list((*ref.BUILTIN, *ref.roster(self.root, 1)))
        for name in names:
            comparison["against/" + name] = refrow
        result = dict(candidate="x", checks={}, comparison=comparison)
        self.assertFalse(progress.referee(result)["opponents"])
        report = progress.referee(dict(result, opponents=names))
        self.assertEqual(list(report["opponents"]), names)
        self.assertEqual(report["rates"]["direct"]["games"], 768)
        self.assertEqual(report["opponents"]["v16"]["games"], 576)
        self.assertEqual(report["opponents"]["patched v16.5"]["candidate"], 101)

    def test_reserving_extra_starts_never_reaches_direct(self):
        with patch.object(a.archived, "DIRECT", ref.DIRECT):
            for slot in range(4):
                near_misses.extra_blocks(7, 32, slot)
            with self.assertRaisesRegex(ValueError, "No spare"):
                near_misses.extra_blocks(7, 32, 4)

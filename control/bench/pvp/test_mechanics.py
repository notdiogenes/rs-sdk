"""Protocol 3 resumes old cycles and changes only temporary training actors."""

import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

import mechanics as m
import near_misses as search
import progress

a = m.a


class Mechanics(unittest.TestCase):
    def test_protocol_boundary(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            a.write(root / "round-01/inputs.json", {})
            self.assertEqual(m.begin(root), 1)
            a.write(root / "search.json", m.protocol.WEAPONS)
            self.assertEqual(m.begin(root), 2)
            fresh = root / "fresh"
            self.assertEqual(m.begin(fresh), 3)
            a.write(fresh / "round-01/inputs.json", {})
            self.assertEqual(m.begin(fresh), 3)
            a.write(fresh / "search.json", dict(m.SPEC, controller="changed"))
            with self.assertRaisesRegex(ValueError, "Changed search protocol"):
                m.begin(fresh)

    def test_existing_v2_cycle_keeps_old_actors(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            model = a.initial()
            state = dict(
                next=0,
                rounds=8,
                champion=model,
                digest=a.checkpoint_id(model),
                baseline=a.checkpoint_id(a.PARENT),
            )
            a.write(root / "cycle-000000/search.json", m.protocol.WEAPONS)

            def inspect(*args):
                self.assertIs(a.train.stage, m.original_stage)
                self.assertIs(a.train.training_kits, m.protocol.practice)
                self.assertEqual(len(a.weights(model)), 7)

            with patch.object(search, "original_cycle", inspect):
                search.cycle(root, state, 1, None)

    def test_legacy_champion_mixed_parents_and_symmetry(self):
        model = a.read(Path(__file__).parent / "breakthroughs/cycle-000019/model.json")
        digest = a.checkpoint_id(model)
        old = a.weights(model)
        extended = m.expand(old)
        self.assertTrue(m.valid(extended))
        self.assertFalse(m.valid(extended[:-1]))
        bad = m.expand(old)
        bad[-1][0] = float("nan")
        self.assertFalse(m.valid(bad))
        self.assertFalse(np.any(extended[7:]))
        changed = set()
        with m.training():
            self.assertEqual(a.weights(model), extended)
            parent = m.expand(old)
            parent[-1][1] = 0.125
            for i in range(8):
                pool = m.population([old], 4140000000, i, 8, parent)
                self.assertEqual(len(pool), 9)
                for j in (1, 3, 5, 7):
                    plus, minus = (np.asarray(a.weights(p)) for p in pool[j : j + 2])
                    center = parent if j == 7 else extended
                    np.testing.assert_allclose((plus + minus) / 2, center, atol=1e-14)
                    rows = set(np.flatnonzero(np.any(plus != minus, axis=1)))
                    self.assertFalse(rows & {1, 4})
                    if j in (3, 5):
                        self.assertIn(rows, [set(g) for g in m.GROUPS])
                        changed.update(rows)
        self.assertEqual(changed, set(range(m.ROWS)) - {1, 4})
        self.assertEqual(a.checkpoint_id(model), digest)
        self.assertIs(a.train.stage, m.original_stage)
        self.assertIs(a.weights, m.original_weights)

    def test_practice_coverage(self):
        subsets, daggers, books, stacks = set(), set(), set(), set()
        for seed in range(4140000000, 4140000000 + 16 * 14):
            for kit in m.practice(seed, False)[1:]:
                pack = dict(kit["pack"])
                self.assertEqual(len(pack), len(kit["pack"]))
                self.assertLessEqual(len(pack), 28)
                self.assertNotIn(1305, set(pack) | set(kit["worn"].values()))
                daggers.update(set(pack) & {1231, 1215})
                mask = (
                    int(1231 in pack or 1215 in pack)
                    + 2 * (4151 in pack)
                    + 4 * (4153 in pack)
                )
                subsets.add((seed % 2, mask))
                books.add((kit["ancient"], mask))
                if not kit["ancient"]:
                    self.assertIn(1383, pack)
                    stacks.add(pack[561])
        expected = {(seat, k) for seat in range(2) for k in range(1, 8)}
        self.assertEqual(subsets, expected)
        self.assertEqual(books, expected)
        self.assertEqual(daggers, {1215, 1231})
        self.assertEqual(stacks, {3, 80})

    def test_post_run_groups_require_matching_kits(self):
        with m.lineup.lineup():
            rows = []
            for seed in range(4140000000, 4140000000 + 80):
                label, x, y = a.panel.held(seed, True)
                if label == "native":
                    continue
                for side in (0, 1):
                    pair = [y, x] if side else [x, y]
                    rows.append(dict(seed=seed, side=side, kit=a.b.parity.digest(pair)))
            tags = m.transfer_groups(rows)
            self.assertEqual(
                len(tags["Loadout / No whip"]) + len(tags["Loadout / Whip available"]),
                len(rows),
            )
            self.assertIn("Loadout / Dagger without whip / Standard", tags)
            self.assertIn("Loadout / Maul available / Ancients", tags)
            self.assertIn("Loadout / No maul / Standard", tags)
            rows[-1]["kit"] = "bad"
            with self.assertRaisesRegex(ValueError, "Unmatched transfer kit"):
                m.transfer_groups(rows)

    def test_portal_preserves_the_archived_verdict(self):
        path = Path(__file__).parent / "breakthroughs/cycle-000019/confirmation.json"
        ref = a.read(path)
        expected = a.observer.gate(ref["comparison"])
        name = "Loadout / Maul available / Ancients"
        ref["comparison"][name] = ref["comparison"]["maul"]
        view = progress.referee(ref)
        self.assertEqual(a.observer.gate(ref["comparison"]), expected)
        self.assertEqual(view["checks"], expected)
        self.assertEqual(
            set(view["diagnostics"][name]["observations"]),
            {"snareStarts", "underStarts", "weaponChanges"},
        )

    @unittest.skipUnless(shutil.which("bun"), "Bun is required for simulator checks")
    def test_staged_controllers(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            m.stage(path, dict(pool=[a.initial()], temperature=1.0))
            lock = path / a.b.parity.LOCK
            for module in ("full-combat.ts", "loadout.ts", "mechanics.ts"):
                self.assertEqual(
                    (lock / module).read_bytes(),
                    (lock.parent / "prior" / module).read_bytes(),
                )
            shutil.copyfile(
                Path(__file__).with_name("test_mechanics.ts.in"), lock / "check.ts"
            )
            subprocess.run(["bun", "check.ts"], cwd=lock, check=True, timeout=30)

from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import training_lineup as kits
import pursuit_search
import rotation as rot

a = kits.a


class Lineup(TestCase):
    def test_kit_pairs_and_energy_balanced(self):
        counts = Counter()
        energy = set()
        for seed in range(4140000000, 4140000080):
            label, one, two = kits.practice(seed, True)
            self.assertEqual(label, "competing")
            for kit in (one, two):
                items = [i for i, _ in kit["pack"]]
                self.assertNotIn(1305, items)
                self.assertNotIn(1305, kit["worn"].values())
                self.assertEqual(len(items), len(set(items)))
                counts[(seed % 2, tuple(i for i in kits.WEAPONS if i in items))] += 1
                energy.add(kit.get("strata", {}).get("energy"))
        self.assertEqual(energy, {None, 0, 25, 50, 75, 100})
        self.assertEqual(len(counts), 8)
        self.assertEqual(sorted(counts.values()), [10] * 6 + [50] * 2)

    def test_clean_both_roles_and_native(self):
        active = a.panel.held
        with kits.lineup():
            for s in range(4140000000, 4140000064):
                for f in (a.panel.held, pursuit_search.gear.outfits):
                    for kit in f(s, True)[1:]:
                        if kit:
                            self.assertNotIn(1305, kit["worn"].values())
                            self.assertFalse(any(i == 1305 for i, n in kit["pack"]))
            for side in (0, 1):
                for mixed in (False, True):
                    game = dict(seed=4140000007, side=side)
                    fields = dict(
                        defender=dict(pack=[[1305, 1]], worn={}),
                        attacker=dict(pack=[], worn={"3": 1305}),
                    )
                    if mixed:
                        game["mixed"] = fields
                    else:
                        game.update(fields)
                    with patch.object(a.b.prior, "outfits", a.panel.held):
                        games = a.b.prev.prev._original_expand([game], False, False, {})
                    self.assertTrue(games)
                    for g in games:
                        for role in ("attacker", "defender"):
                            k = g.get("mixed", g)[role]
                            self.assertNotIn(1305, k["worn"].values())
                            self.assertFalse(any(i == 1305 for i, n in k["pack"]))
        self.assertIs(a.panel.held, active)

    def test_focused_pair_rotates_all_active_options(self):
        history = [a.weights(a.initial())]
        changed = []
        for i in range(5):
            pool = kits.focus(a.population(history, 91, i, 8), history, 0, i, 8, None)
            self.assertEqual(pool[0], a.initial())
            self.assertEqual(len(pool), 9)
            different = [
                j for j, row in enumerate(a.weights(pool[5])) if row != history[0][j]
            ]
            self.assertEqual(len(different), 1)
            changed.extend(different)
        self.assertEqual(sorted(changed), [0, 2, 3, 5, 6])

    def test_existing_manifest_and_legacy_boundary(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            a.write(root / "round-01/inputs.json", {})
            self.assertFalse(kits.enabled(root))
            other = root / "next"
            self.assertTrue(kits.enabled(other))
            a.write(other / "round-01/inputs.json", {})
            self.assertTrue(kits.enabled(other))
            a.write(other / "lineup.json", {})
            with self.assertRaises(ValueError):
                kits.enabled(other)


class Rotation(TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(
            patch.multiple(
                rot,
                ROOT=root,
                STATE=root / "rotation.json",
                STOP=root / "rotation.stop",
            )
        )

    def test_crash_and_checkpoint_recovery(self):
        with patch.object(rot, "launch", return_value=1) as task:
            with self.assertRaises(RuntimeError):
                rot.rotate()
            task.assert_called_once_with("weapons")
        self.assertEqual(a.read(rot.STATE)["phase"], "failed")
        seen = []

        def simulate(task):
            seen.append(task)
            if len(seen) == 3:
                rot.STOP.touch()
            else:
                name = "autonomous" if task == "weapons" else "pursuit"
                a.write(rot.ROOT / name / "state.json", dict(next=1))
            return 0

        with patch.object(rot, "launch", side_effect=simulate):
            rot.rotate()
        self.assertEqual(seen, ["weapons", "pursuit", "weapons"])
        self.assertEqual(
            a.read(rot.STATE), dict(task="weapons", cycle=1, phase="paused")
        )
        with patch.object(rot, "launch", return_value=0) as task:
            rot.rotate()
            task.assert_called_once_with("weapons")

    def test_crash_between_commit_and_handoff(self):
        rot.save(dict(task="weapons", cycle=17))
        a.write(rot.ROOT / "autonomous/state.json", dict(next=18))
        with patch.object(rot, "launch", return_value=0) as task:
            rot.rotate()
            task.assert_called_once_with("pursuit")
        self.assertEqual(a.read(rot.STATE)["phase"], "paused")

    def test_missing_checkpoint(self):
        rot.save(dict(task="pursuit", cycle=4))
        with self.assertRaises(ValueError):
            rot.rotate()

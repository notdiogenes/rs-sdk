"""Check the multi-release transfer protocol without playing additional games."""

import json
import unittest
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import zero_transfer_referee as trial


class TransferRefereeTest(unittest.TestCase):
    def test_disjoint(self):
        held = trial.check_split(trial.DESIGN)
        self.assertEqual(
            held,
            {3_710_000_000 + 500 * b + 1000 * c + i for b, c, i in product(range(2), range(4), range(16))},
        )
        for base in (3_690_000_000, 3_700_000_000, 3_720_000_000, 3_749_000_000):
            with self.assertRaises(ValueError):
                trial.check_split([trial.bt.blocks(base + 500 * b, 16) for b in range(2)])

    def test_no_development_overlap(self):
        def receipts(path):
            if path.name == "probes.json.gz":
                return [{"row": {"seed": 1}}]
            if path.name.startswith("round-"):
                return [{"seed": 2}]
            return [{"rows": [{"seed": 3}]}]

        with patch.object(trial, "read", side_effect=receipts):
            trial.check_development({4}, trial.BASE)
            for seed in (1, 2, 3):
                with self.assertRaisesRegex(ValueError, "development"):
                    trial.check_development({seed}, trial.BASE)

    def test_unchanged_exchange_matches_timed(self):
        # Historical mirror records are fixtures only. Never inspect pending
        # transfer outcomes in protocol tests.
        old = trial.common.read(trial.previous.BASE / "referee")
        seed, cell = old[0]["seed"], old[0]["cell"]
        mirror = [r for r in old if r["seed"] == seed and r["arm"] == "mirror"]
        arms = ("timed", "contrast")
        rows = []
        with patch.object(trial, "DESIGN", [[(cell, seed, 1)]]):
            for _, _, _, arm, side, rival in trial.fixtures(arms):
                r = dict(mirror[side], arm=arm, rival=rival, swapped=-1)
                if arm == "contrast":
                    r["steps"] = r["ticks"]
                if rival == "interceptor":
                    r.update(oppHeld=-1, oppHolds=-1)
                rows.append(r)
            trial.check(rows, arms)
            rows[-1]["endPrayer"] -= 1
            with self.assertRaisesRegex(ValueError, "unchanged"):
                trial.check(rows, arms)
            rows[-1]["swapped"] = 0
            trial.check(rows, arms)

    def test_all_opponents_both_sides_and_spellbooks(self):
        models, hashes = trial.freeze_stage("controls", trial.BASE)
        self.assertEqual(hashes["timed"], trial.RIVAL_HASHES["timed"])
        for name in ("red", "blue"):
            models[name] = models["timed"]
        models["contrast"] = {"weights": [0] * 53}
        for arm in trial.ARMS:
            models.setdefault(arm, models["plain0"])
        actual = []
        for b, group in enumerate(trial.DESIGN):
            for cell, first, n in group:
                for arms in trial.STAGES.values():
                    actors = {a: models[a] for a in arms}
                    games, nets = trial.schedule(actors, models["plain0"], cell, first, n)
                    for g in games:
                        a, i, v = g["candidate"], g["side"], g["rival"]
                        actual.append((b, cell, g["seed"], a, i, v))
                        self.assertEqual(g["safety"], 50)
                        self.assertEqual(g["gear"][i]["spare"], 4675)
                        self.assertEqual(g["gear"][1 - i]["spare"], 2415 if v == "interceptor" else 4675)
                        self.assertEqual(
                            bool(g["encounter"]["rivalPolicy"]["pressure"].get("ice")), v != "interceptor"
                        )
                        if a == "contrast":
                            self.assertEqual(g["zero"]["actor"], cell + "-zero-plain0")
                            self.assertEqual(g["zero"]["contrast"], models["contrast"])
                            self.assertEqual(nets["zero-plain0"], models["plain0"])
                        elif a in ("timed", "red", "blue"):
                            self.assertNotIn("zero", g)
                        else:
                            self.assertEqual(g["zero"], {"actor": cell + "-zero-" + a})
        self.assertEqual(len(actual), 18432)
        self.assertCountEqual(actual, trial.fixtures(trial.ARMS))

    def test_reject_corrupt_gate(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / "contrast").mkdir()
            path = base / "contrast/gate.json"
            for weights in ([1] * 52, [1] * 52 + [float("nan")]):
                path.write_text(json.dumps({"weights": weights}))
                with self.assertRaisesRegex(ValueError, "gate"):
                    trial.freeze_stage("contrast", base)

    def test_standard_ledger(self):
        bind = {"side": 1, "style": "bind", "accurate": True, "protected": False}
        raw = {
            "side": 0,
            "rolls": [bind, dict(bind, style="melee", protected=True, damage=7)],
            "landed": [[], [[3, 7]]],
        }
        stats = trial.standard_ledger(raw)
        self.assertEqual((stats["oppDamage"], stats["oppMelee"], stats["oppCasts"]), (7, 1, 1))
        self.assertEqual((stats["oppHeld"], stats["oppHolds"]), (-1, -1))
        bind["style"] = "barrage"
        with self.assertRaises(ValueError):
            trial.standard_ledger(raw)

    def test_primary_family_keeps_three_releases_together(self):
        # All three pairs of single actors and all three pairs of five
        # learners have the same improvement when facing v11/v12 only.
        rows = []
        for b, cell, seed, arm, side, rival in trial.fixtures(trial.ARMS):
            first = arm in ("red", "blue", "contrast") or arm.startswith("control")
            # Reverse the sign for both descendants of control.
            success = first and rival != "interceptor" and side == (seed % 2)
            rows.append(
                {
                    "block": b,
                    "cell": cell,
                    "seed": seed,
                    "arm": arm,
                    "side": side,
                    "rival": rival,
                    "utility": (9 if cell.startswith("escape") else 5) * int(success),
                    "win": int(success),
                }
            )
        results = list(trial.family(rows))
        self.assertEqual(len(results), 18)
        self.assertAlmostEqual(trial.TAIL, 1 / 720)
        expected = {
            ("contrast", "timed"),
            ("red", "timed"),
            ("blue", "timed"),
            ("control", "plain"),
            ("subgoal", "control"),
            ("credit", "control"),
        }
        self.assertEqual({(r["candidate"], r["reference"]) for r in results}, expected)
        for r in results:
            direction = -1 if r["reference"] == "control" else 1
            delta = {"escape": 0.6, "deathmatch": 1 / 3, "normalized": 100 / 3}[r["cell"]] * direction
            for k in ("change", "low", "high"):
                self.assertAlmostEqual(r[k], delta)
        for meta, actors in trial.panels(rows):
            if meta["rival"] == "distinct":
                pair = trial.paired(actors["red"], actors["timed"], False)
                self.assertEqual(pair["startsPerStage"], 256)
                self.assertAlmostEqual(pair["scoreChange"], 0.45)
                break
        else:
            self.fail("Missing equal distinct policy sensitivity")
        with self.assertRaisesRegex(ValueError, "Repeated"):
            list(trial.family(rows + [rows[0]]))
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            list(trial.family(rows[1:]))

    def test_frozen_panel(self):
        dest = trial.BASE / "referee"
        study = trial.read(dest / "study.json")
        models = {}
        for name in trial.STAGES:
            models.update(trial.freeze_stage(name, trial.BASE)[1])
        self.assertEqual(models, study["actors"])
        self.assertEqual(study["opponents"], trial.RIVAL_HASHES)
        rows = trial.common.read(dest)
        trial.check(rows, trial.ARMS)
        self.assertEqual(study["startsSHA256"], trial.ref.digest(trial.common.csv_bytes(rows)))
        self.assertEqual((dest / "family.csv").read_bytes(), trial.common.csv_bytes(list(trial.family(rows))))

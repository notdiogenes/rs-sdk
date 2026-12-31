"""Regression checks for the archived paired controller experiment."""

import unittest
from itertools import product

import freeze_parity_referee as ref


class FreezeParityTest(unittest.TestCase):
    def test_receipt(self):
        report = ref.verify()
        self.assertEqual(report["starts"], 2560)
        self.assertEqual(report["seeds"], 640)
        self.assertEqual(report["baseline"], ref.BASE)

    def test_unpaired_and_invalid_starts_rejected(self):
        rows = ref.load("updated")
        with self.assertRaisesRegex(ValueError, "Missing"):
            ref.validate(rows[:-1])
        for key in ("seed", "opening", "kit", "cell", "side"):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "Unpaired"):
                ref.compare(rows, [{**rows[0], key: None}, *rows[1:]])
        with self.assertRaisesRegex(ValueError, "Invalid cast"):
            ref.validate(
                [{**rows[0], "adjacentSnare": rows[0]["casts"] + 1}, *rows[1:]]
            )
        for r in rows:
            if r["unconfirmed"]:
                self.assertEqual(ref.score(r), 0)

    def test_controlled_adjacent_frames(self):
        spells = {("arena", "ancient"): 12891}
        for venue in ("wilderness", "duel"):
            for kit, spell in (("snare", 1582), ("entangle", 1592), ("ancient", 12871)):
                spells[venue, kit] = spell
        for arm in ref.ARMS:
            rows = ref.read(ref.OUT / (arm + "-probes.json"))
            self.assertCountEqual(
                [((r["venue"], r["kit"]), r["prayer"], r["hit"]) for r in rows],
                list(product(spells, ["switch", "melee", "none"], (True, False))),
            )
            for r in rows:
                with self.subTest(arm=arm, probe=r):
                    cast = {"none": -1, "melee": 3, "switch": 1}[r["prayer"]]
                    if arm == "original" and r["kit"] != "ancient":
                        cast = -1
                    self.assertEqual(r["cast"], cast)
                    self.assertEqual(
                        r["spell"], spells[r["venue"], r["kit"]] if cast >= 0 else 0
                    )
                    landed = cast >= 0 and r["hit"]
                    self.assertEqual(r["under"], cast + 1 if landed else -1)
                    self.assertEqual(r["release"], cast + 4 if landed else -1)

    def test_staff_fights(self):
        a, b = ([r for r in ref.load(arm) if r["cell"] == "staff"] for arm in ref.ARMS)
        self.assertEqual(len(a), 64)
        self.assertFalse(any(r["adjacentSnare"] for r in a))
        self.assertTrue(any(r["adjacentSnare"] for r in b))
        self.assertTrue(any(r["under"] and r["stacked"] for r in b))


if __name__ == "__main__":
    unittest.main()

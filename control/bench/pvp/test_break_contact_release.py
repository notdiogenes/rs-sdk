"""Verify that the published default uses the exact Arena qualification inputs."""

import unittest

import aligned_arena_referee as ref
import arena


class BreakContactRelease(unittest.TestCase):
    def test_model_and_kit_parity(self):
        self.assertTrue(ref.read(ref.OUT / "qualification.json")["decision"]["promote"])
        models = {"v14": ref.read(ref.browser.MODEL), "v13": None}
        ladder = arena.fleet_ladder()
        key = ladder["frontier"]
        self.assertEqual(ladder["names"][key], "Tribrid v14 · Break Contact")
        for cell, first, _ in ref.DESIGN:
            dm, mid = cell.startswith("deathmatch"), cell.endswith("22")
            kits, bot = arena.fleet_match(key, 50, True, dm, mid)
            games, networks = ref.schedule(models, cell, first, 1)
            self.assertEqual(bot["generation"], 14)
            self.assertEqual(bot["selection"], key)
            self.assertEqual(arena.round_policy(bot["policy"], dm), networks["v13-base"])
            self.assertEqual(kits, arena.fleet_match("blue", 50, True, dm, mid)[0])
            for game in games:
                if game["candidate"] == "v14":
                    self.assertEqual(bot["weights"], game["mixed"]["weights"])
                    self.assertEqual(game["safety"], 50)

    def test_settings(self):
        for safety, deep in ((0, True), (100, True), (50, False)):
            with self.assertRaises(ValueError):
                arena.fleet_match("break-contact", safety, deep)

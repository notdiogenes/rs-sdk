"""Compare the actual Fleet entry with both frozen qualification fixtures."""

import json
import unittest

import arena
import timed_v12
import zero_escape_referee as referee
from zero_transfer_referee import z


class IcePursuitReleaseTests(unittest.TestCase):
    def test_frozen_fighter(self):
        decision = z.read(referee.BASE / "qualification.json")
        self.assertEqual(decision["escapeQualified"], ["blue"])
        net = json.loads((arena.HERE / "zero-replay/blue.json").read_text())
        self.assertEqual(z.digest(net), decision["actors"]["blue"])
        self.assertEqual(net["deathmatch"], z.TIMED["deathmatch"])
        self.assertEqual(z.digest(net["deathmatch"]), decision["deathmatchSHA256"])
        self.assertEqual(arena.fleet_ladder()["names"]["blue"], "Tribrid v13 · Ice Pursuit")
        for mode in ("escape", "deathmatch"):
            self.assertNotIn("blue", arena.fleet_ladder()["ratings"][mode]["50"])

    def test_invalid_settings(self):
        for dm in (False, True):
            for safety, deep in ((0, True), (100, True), (50, False)):
                with self.assertRaises(ValueError):
                    arena.fleet_match("blue", safety, deep, dm)

    def test_qualification_parity(self):
        models, _ = referee.freeze()
        for dm in (False, True):
            for mid in (False, True):
                cell = ("deathmatch" if dm else "escape") + ("22" if mid else "30")
                kit, bot = arena.fleet_match("blue", 50, True, dm, mid)
                self.assertEqual((bot["selection"], bot["generation"]), ("blue", 13))
                if dm:
                    games, nets = timed_v12.schedule("arena", cell, 10, 1, candidate=z.TIMED)
                else:
                    games, nets = referee.schedule(models, cell, 10, 1)
                seats = set()
                for g in games:
                    if g["candidate"] != ("timed" if dm else "blue"):
                        continue
                    s = g["side"]
                    seats.add(s)
                    start = dict(kit[s], deep=True, deathmatch=dm, studyLevel=int(cell[-2:]))
                    self.assertEqual(start.pop("midReplay"), mid)
                    self.assertEqual(start, g["gear"][s])
                    self.assertEqual(start["spare"], 4675)
                    actor = dict(
                        g["mobile"][s], network=nets[g["agents"][s]], adaptive=g["encounter"]["successor"]
                    )
                    self.assertEqual(arena.round_policy(bot["policy"], dm), actor)
                self.assertEqual(seats, {0, 1})

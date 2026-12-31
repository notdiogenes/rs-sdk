"""Outcome ordering, paired credit, fixture separation and ledger checks."""

import gzip
import json
import unittest
from collections import Counter

import v15_agency as train
import v15_agency_referee as ref


def terminal(kind, side=0):
    f = [0] * 22
    f[1] = f[3] = 3690
    f[17], f[20] = 2, 70
    return {
        "side": side,
        "outcome": kind,
        "dead": [False, False],
        "sample": {"frames": [f, f.copy()]},
    }


class Agency(unittest.TestCase):
    def test_terminal_values(self):
        r = terminal("ko")
        r["dead"] = [False, True]
        r["sample"]["frames"][-1][17:21] = [0] * 4
        self.assertEqual(train.outcome(r, False)[2], 1)
        r["side"] = 1
        self.assertEqual(train.outcome(r, True)[2], -1)
        r = terminal("exit")
        r["sample"]["frames"][-1][1] = 3519
        self.assertAlmostEqual(train.outcome(r, True)[2], 0.4)
        with self.assertRaises(ValueError):
            train.outcome(r, False)
        self.assertLess(train.outcome(terminal("timeout"), True)[2], 0)

    def test_either_seat_and_ties(self):
        for side in (0, 1):
            for seats in ([1], [0], [0, 1]):
                r = terminal("logout", side)
                r["sample"].update(
                    clearSeats=seats,
                    logoutProof={
                        "seat": seats[0],
                        "accepted": True,
                        "clearTicks": 11,
                        "combatLocked": True,
                    },
                )
                self.assertEqual(
                    train.outcome(r, True)[0],
                    "mutual"
                    if len(seats) > 1
                    else "escape"
                    if side in seats
                    else "opponentEscape",
                )
                r["sample"]["logoutProof"]["clearTicks"] = 10
                with self.assertRaises(ValueError):
                    train.outcome(r, True)

    def test_credit(self):
        w = train.initial()
        a = {
            "seed": 0,
            "side": 0,
            "cell": "escape22",
            "venue": "arena",
            "depth": None,
            "reward": 1,
            "ending": "win",
            "casts": 0,
            "castChoices": 0,
            "audit": {},
        }
        with self.assertRaises(ValueError):
            train.update(w, [a, dict(a, side=1)])
        self.assertEqual(train.update(w, [a, a])[0], w)

    def test_matched_openings(self):
        w = train.initial()
        for cell in train.v.CELLS:
            games, _ = train.design(cell, 1234, 1, w, w)
            for g, h in zip(games[::2], games[1::2], strict=True):
                a, b = g["mixed"], h["mixed"]
                self.assertFalse(
                    any(a.get(k) for k in ("pursuing", "hunter", "southProbe"))
                )
                self.assertEqual(bool(a.get("autonomous")), cell.startswith("escape"))
                self.assertNotEqual(a["explore"], b["explore"])
                self.assertEqual(g, dict(h, mixed=dict(b, explore=a["explore"])))

    def test_scorecard(self):
        models, digest = ref.audit()
        self.assertEqual(models["step0"], train.initial())
        self.assertNotEqual(models["step0"][-241:-1], models["step8"][-241:-1])
        report = ref.read(ref.OUT / "qualification.json")
        self.assertEqual(report["model"], digest)
        blob = (ref.OUT / "starts.json.gz").read_bytes()
        self.assertEqual(ref.sha(blob), report["sha256"])
        rows = json.loads(gzip.decompress(blob))
        self.assertEqual(ref.summary(rows), report["panels"])
        self.assertEqual(
            Counter(bool(r.get("excluded")) for r in rows), {False: 2752, True: 192}
        )
        self.assertEqual(len({r["seed"] for r in rows}), 416)
        for row in rows:
            if row.get("excluded"):
                continue
            if row["arm"].startswith("step"):
                self.assertEqual(sum(row["modes"]), (row["steps"] + 5) // 6)
            if row["panel"].startswith("open") or row["panel"] == "repeatBrowser":
                self.assertIsNotNone(row["foeModes"])

from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import elastic as e
import opponents as o

a, w, r = o.a, o.w, o.r


def synthetic(folder, block, pool, history, size, scratch):
    _, cell, start, n = block
    rows = []
    for seed in range(start, start + n):
        for seat in (0, 1):
            for i, k in history["pairs"]:
                # Different pooled winners for the two rosters.
                win = i == (1 if k == 10 else 2) and k > 9
                rows.append(
                    {
                        "seed": seed,
                        "side": seat,
                        "trial": i,
                        "rival": k,
                        "level": int(cell[-2:]),
                        "kit": "native",
                        "opening": [],
                        "loadout": "fixture",
                        "end": "win" if win else "death",
                        "intent": [1, 0, 0],
                        "opponentIntent": [1, 0, 0],
                        "changes": 0,
                        "returns": 0,
                        "ticks": 3,
                    }
                )
    w.sim.P.save(a.destination(folder, block), rows)


class Opponents(TestCase):
    def test_balanced(self):
        design = w.blocks(r.BASE, 64)
        for arm in o.ARMS:
            history = {"count": 9, "rotation": o.schedule(design, arm)}
            for half in (design[:4], design[4:]):
                counts = Counter(
                    k for b in half for i, k in o.assign(history, b)["pairs"] if i == 0
                )
                self.assertEqual(
                    counts,
                    {9: 4, 10: 4}
                    if arm == "single"
                    else {9: 4, 10: 1, 11: 1, 12: 1, 13: 1},
                )
        with self.assertRaises(ValueError):
            o.schedule(design[:4], "rotation")
        legacy = {"pairs": [(0, 1)]}
        self.assertIs(o.assign(legacy, design[0]), legacy)

    def test_dispatch_and_resume(self):
        home = Path(self.enterContext(TemporaryDirectory()))
        source = home / "wilderness"
        parent = w.initial(home)
        key = a.checkpoint_id(parent)
        state = {
            "champion": parent,
            "origin": parent,
            "digest": key,
            "initial": key,
            "source": w.version(),
            "next": 0,
        }
        a.write(source / "state.json", state)
        n = e.queue.add(home, "intent" + o.SUFFIX, 2)
        root = home / f"study-{n:03d}"
        with (
            patch.object(e, "bounds", return_value={"cpus": 2, "memory_slots": 2}),
            patch.object(e, "perform", synthetic),
        ):
            first = e.Dispatcher(home, source, [2, 1, 4])
            dispatch = first.dispatch

            def pause():
                dispatch()
                if first.meter.fights:
                    first.stop.touch()

            first.dispatch = pause
            first.run()
            self.assertEqual(e.queue.read(home)[0]["status"], "paused")
            before = {p: p.read_bytes() for p in root.glob("round-*/*.json.gz")}
            self.assertTrue(before)
            first.stop.unlink()
            second = e.Dispatcher(home, source, [2, 1, 4])
            second.run()
            self.assertTrue(all(p.read_bytes() == data for p, data in before.items()))
        report = a.read(root / "review.json")
        self.assertEqual(report["phase"], "review")
        self.assertIn("opponentRunner", report["manifest"]["plan"])
        self.assertEqual(a.read(source / "state.json"), state)
        self.assertEqual([x["games"] for x in report["rounds"]], [2304] * 8)
        for group in report["branches"]:
            self.assertEqual([group[k]["winner"] for k in o.ARMS], [1, 2])
        self.assertEqual(len(report["validation"]["checkpoints"]), 2)
        self.assertEqual(report["outcome"], "screened-out")
        self.assertEqual(
            first.meter.fights + second.meter.fights,
            18432 + report["validation"]["games"],
        )
        for p in report["rounds"]:
            for item in p["effects"]:
                self.assertEqual(
                    sum(item["byOpponent"].values()),
                    p["scores"][item["index"]]["points"] - p["scores"][0]["points"],
                )

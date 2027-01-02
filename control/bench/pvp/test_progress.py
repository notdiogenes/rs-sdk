import gzip
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

import progress as p


class Progress(TestCase):
    def test_active_revision_json(self):
        self.root = self.root / "autonomous"
        self.cycle = self.root / "cycle-000000"
        import sys
        from contextlib import redirect_stdout
        from io import StringIO
        from unittest.mock import patch

        self.save("../status.json", dict(phase="self-play", cycle=0, generation=1))
        self.save("../running.json", dict(pid=os.getpid(), revision="abc123"))
        original = Path.read_bytes

        def read(path):
            if path == Path(f"/proc/{os.getpid()}/cmdline"):
                return b"python\x00/bin/rs-pvp-near-misses.py\x00run\x00"
            return original(path)

        output = StringIO()
        with (
            patch.object(p, "ROOT", self.root),
            patch.object(sys, "argv", ["progress", "--json"]),
            patch.object(Path, "read_bytes", read),
            redirect_stdout(output),
        ):
            p.main()
        self.assertEqual(json.loads(output.getvalue())["running"], "abc123")

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cycle = self.root / "cycle-000000"

    def save(self, path, data, timestamp=990):
        path = self.cycle / path
        path.parent.mkdir(parents=True, exist_ok=True)
        raw = json.dumps(data).encode()
        path.write_bytes(gzip.compress(raw) if path.suffix == ".gz" else raw)
        os.utime(path, (timestamp, timestamp))

    def test_study_phases(self):
        self.cycle = self.root / "study-001"
        self.save("review.json", dict(plan=dict(generations=8)))
        self.save("validation-revision.json", dict(runner="new", previous="old"))

        def manifest(stage, actors, seeds):
            self.save(
                stage + "/inputs.json",
                dict(
                    actors=["a"] * actors,
                    blocks=[
                        ["wilderness", "escape30", i, 8] for i in range(0, seeds, 8)
                    ],
                ),
            )

        manifest("round-01", 23, 64)
        self.save("round-01/result.json", dict(games=5376))
        manifest("round-02", 23, 64)
        self.save("round-02/batch.json.gz", [0] * 672)
        phases = p.research_snapshot(self.root, 1000)["phases"]
        self.assertEqual(phases["practice"], dict(goal=43008, saved=6048))
        self.assertIsNone(phases["validation"]["goal"])
        manifest("validation", 10, 128)
        self.save("validation/result.json", dict(games=5376))
        manifest("referee", 5, 640)
        self.save("referee/result.json", dict(fights=5632))
        phases = p.research_snapshot(self.root, 1000)["phases"]
        self.assertEqual(phases["validation"], dict(goal=5376, saved=5376))
        self.assertEqual(phases["referee"], dict(goal=5632, saved=5632))

    def test_empty(self):
        root = self.root / "missing"
        self.assertEqual(p.snapshot(root, 1000)["cycles"], 0)
        self.assertFalse(root.exists())

    def test_partial_and_resumed_batches(self):
        self.save("round-01/a.json.gz", [1, 2], 500)
        self.save("round-01/b.json.gz", [1])
        self.save("round-01/tmp/b.json.gz", [1])
        self.save("round-01/result.tmp", {})
        self.save("round-02/c.json.gz", [1, 2])
        for _ in range(2):
            data = p.snapshot(self.root, 1000)
            self.assertEqual(data["fights"], 5)
            self.assertEqual(data["fps"], 3 / 300)
            self.assertEqual(data["cycles"], 0)
            self.save("round-01/result.json", {"games": 3})
        self.assertEqual(p.snapshot(self.root, 2000)["fps"], 0)

    def test_throughput_windows(self):
        # Exercise both cutoff boundaries and both committed and open stages.
        self.save("round-01/old.json.gz", [0] * 40, 699)
        self.save("round-01/long.json.gz", [0] * 30, 700)
        self.save("round-01/recent.json.gz", [0] * 20, 939)
        self.save("round-01/short.json.gz", [0] * 10, 940)
        self.save("round-01/result.json", {"games": 100})
        self.save("round-02/new.json.gz", [0] * 50, 995)
        self.save("round-02/tmp/new.json.gz", [0] * 50, 995)
        data = p.snapshot(self.root, 1000)
        self.assertEqual(data["fights"], 150)
        self.assertEqual(data["fps_60s"], 60 / 60)
        self.assertEqual(data["fps"], 110 / 300)
        self.assertEqual(data["window_seconds"], 300)
        later = p.snapshot(self.root, 1056)
        self.assertEqual(later["fps_60s"], 0)
        self.assertEqual(later["fps"], 80 / 300)

    def test_results(self):
        base = dict(games=12, wins=6, byVenue={v: 2 for v in p.VENUES})
        winner = dict(games=12, wins=7, byVenue=dict(base["byVenue"], duel=3))
        self.save("validation/result.json", dict(scores=[base, base, winner], winner=2))
        row = dict(
            incumbent=dict(starts=8, success=3), challenger=dict(starts=8, success=5)
        )
        direct = dict(
            incumbent=dict(starts=4, success=3), challenger=dict(starts=4, success=1)
        )
        comparison = {v: row for v in (*p.VENUES, "combat")}
        checks = {"duel": True, "headToHead": False}
        self.save(
            "referee/result.json",
            dict(
                fights=3200,
                candidate="abc",
                checks=checks,
                comparison=dict(comparison, direct=direct),
            ),
        )
        self.save("summary.json", dict(outcome="rejected"))
        self.save("../cycle-000001/summary.json", dict(outcome="screened-out"))
        snap = p.snapshot(self.root, 1000)
        self.assertEqual(snap["cycles"], 2)
        self.assertEqual(snap["fights"], 3236)
        self.assertEqual(snap["validation"]["selected"]["duel"]["delta_pp"], 25)
        self.assertEqual(snap["referee"]["rates"]["direct"]["delta_pp"], -50)
        self.assertEqual(snap["referee"]["checks"], checks)
        self.assertEqual(snap["referee"]["cycle"], 0)
        self.assertFalse(snap["breakthroughs"])

    def test_breakthroughs(self):
        for n in (0, 3):
            self.save(
                f"../cycle-{n:06d}/summary.json",
                dict(outcome="breakthrough", candidate=str(n)),
            )
        self.assertEqual(
            [x["cycle"] for x in p.snapshot(self.root, 1000)["breakthroughs"]], [0, 3]
        )

    def test_cpu_memory(self):
        usage = p.system_usage(
            (20, 10), (120, 30), "MemTotal: 100 kB\nMemAvailable: 40 kB"
        )
        self.assertEqual(usage["cpu_pct"], 80)
        self.assertEqual(usage["ram_pct"], 60)

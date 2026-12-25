"""Deterministic counters and failure paths for the shared fixture monitor."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from bench_resources import Counters, ResourceMonitor, campaign_resources, host_cpu, host_memory, pressure
from main import run_fixture


def stat(birth, cpu, pages=5):
    fields = ["S"] + ["0"] * 21
    fields[11], fields[12], fields[19], fields[21] = map(str, (cpu, 2, birth, pages))
    return "123 (private ) task) " + " ".join(fields)


class BenchResourcesTest(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name)
        self.proc = self.root / "proc"
        self.proc.mkdir()

    def test_cpu_partition_reset_memory_and_optional_pressure(self):
        self.assertEqual(host_cpu([0]*8, [25, 0, 5, 40, 10, 0, 5, 15]),
                         dict(busyPct=35, stealPct=15, ioWaitPct=10))
        self.assertEqual(host_cpu([1]*8, [2]*7 + [0]), {})
        self.assertEqual(host_cpu([1]*8, [1]*8), {})
        self.assertEqual(host_memory("MemAvailable: 10 kB\nMemFree: 1 kB"), {"availableBytes": 10240})
        self.assertEqual(pressure("some avg10=3.25 avg60=0.1", "some"), 3.25)
        self.assertIsNone(pressure("", "full"))

    @patch("bench_resources.os.sysconf", create=True, side_effect=[100, 4096])
    def test_cpu_scales_by_elapsed_time_and_never_bridges_a_reused_pid_or_missing_read(self, _):
        reader = Counters(self.proc)
        task = SimpleNamespace(pid=123, returncode=None)
        path = self.proc / "123/stat"
        path.parent.mkdir()

        def sample():
            return reader.workers([(task, "script")], 2).get("script", {})

        path.write_text(stat(10, 1))
        self.assertEqual(sample(), dict(rssBytes=20480, processes=1))
        path.write_text(stat(10, 301))
        self.assertEqual(sample()["cpuPct"], 150)
        path.write_text(stat(11, 501))
        self.assertNotIn("cpuPct", sample())
        path.unlink()
        self.assertEqual(sample(), {})
        path.write_text(stat(11, 901))
        self.assertNotIn("cpuPct", sample())
        task.returncode = 0
        self.assertEqual(sample(), {})

    def test_failure_keeps_original_error_and_diagnostic_trace(self):
        args = SimpleNamespace(output=self.root, candidate=self.root, engine=self.root,
                               world=1, lockstep=False)
        case = {"id": "broken"}
        adapter = SimpleNamespace(seed_config=lambda _: None)
        receipt = run_fixture(args, {}, case, 1, adapter, {"accountTag": "123456"}, "bun")
        self.assertEqual(receipt["outcome"], "fail")
        self.assertEqual(receipt["error"], "Adapter did not return a save configuration")
        directory = self.root / "001-broken"
        self.assertEqual(json.loads((directory / "receipt.json").read_text()), receipt)
        info = receipt["resources"]
        if "trace" in info:
            text = (directory / info["trace"]).read_text()
            self.assertNotIn(receipt["account"], text)
            self.assertEqual(json.loads(text.splitlines()[0])["phase"], "setup")
        else:
            self.assertEqual(info["status"], "unavailable")

    def test_unavailable_and_trace_creation_error_are_nonfatal(self):
        monitor = ResourceMonitor(self.root, [], self.root / "missing")
        monitor.start()
        self.assertEqual(monitor.finish()["status"], "unavailable")
        with patch("bench_resources.os.sysconf", return_value=100, create=True):
            monitor = ResourceMonitor(self.root / "missing", [], self.proc)
            monitor.start()
            self.assertEqual(monitor.finish()["error"], "FileNotFoundError")

    @patch("bench_resources.os.sysconf", create=True, side_effect=[100, 4096])
    def test_same_sample_peaks_and_overlapping_fixtures(self, _):
        workers = [(SimpleNamespace(pid=pid, returncode=None), role)
                   for pid, role in [(123, "script"), (124, "engine")]]
        for worker, _ in workers:
            (self.proc / str(worker.pid)).mkdir()
        monitor = ResourceMonitor(self.root, workers, self.proc)
        monitor.counters = Counters(self.proc)
        with monitor.path.open("x") as monitor.stream, \
             patch("bench_resources.time.monotonic", side_effect=[1, 2, 5]):
            for step, pages in enumerate([(10, 20), (20, 10), (5, 15)]):
                (self.proc / "stat").write_text(f"cpu {step} 0 0 {step} 0 0 0 0 50 50")
                (self.proc / "meminfo").write_text(f"MemAvailable: {90-step} kB")
                for (worker, _), rss in zip(workers, pages):
                    (self.proc / str(worker.pid) / "stat").write_text(stat(100, step * 50, rss))
                monitor.sample()
        rows = [json.loads(line) for line in monitor.path.read_text().splitlines()]
        self.assertEqual([r["gapMs"] for r in rows], [0, 1000, 3000])
        self.assertNotIn("private", monitor.path.read_text())
        self.assertEqual(rows[-1]["workers"]["cpuPct"], 33.33)
        info = monitor.summary
        self.assertEqual(info["workers"], dict(peakCpuPct=100, peakRssBytes=30*4096))
        self.assertEqual(info["host"]["peakBusyPct"], 50)
        self.assertEqual(info["roles"]["script"]["peakRssBytes"], 20*4096)
        results = campaign_resources([dict(resources=dict(info, status="ok"))] * 2)
        self.assertEqual(results["ok"], 2)
        self.assertEqual(results["peakFixtureRssBytes"], 30*4096)
        self.assertEqual(results["minHostAvailableBytes"], 88*1024)
        self.assertEqual(results["maxGapMs"], 3000)

"""Opt-in integration smoke tests against a prepared local engine."""

from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
from tempfile import mkdtemp
import unittest

from doric import DORIC_ADAPTER, DORIC_SPEC, MELEE_SETUP
from suite import ROOT, bootstrap, load, write


TUTORIAL_ADAPTER = MELEE_SETUP + '''
STARTS = {"fresh": (3094, 0), "designed-west": (3093, 1), "designed-east": (3095, 1)}

def seed_config(case):
    x, progress = STARTS[case["values"]["start"]]
    return {"skills": MELEE, "position": {"x": x, "z": 3106, "level": 0}, "varps": {"281": progress}}

def tile(state):
    return [state["player"][key] for key in ("worldX", "worldZ", "level")]

def arrived(state):
    x, z, plane = tile(state)
    return 3200 <= x <= 3255 and 3190 <= z <= 3250 and plane == 0

def exercise(game, case, initial):
    verify_melee(initial)
    x, _ = STARTS[case["values"]["start"]]
    assert tile(initial) == [x, 3106, 0], f"Unexpected tutorial entry tile {tile(initial)}"
    assert game.start_script("control/tasks/skip-tutorial.ts", env={"RS_BENCH_STOP": case["steps"][-1]}).wait() == 0, "See task.log"
    observed = game.wait_for_state(arrived)
    evidence = {"arrival": tile(observed)}
    return {"outcome": "pass", "checks": {"handoff-1": evidence},
            "handoffs": [{"step": case["steps"][0], "tick": observed["tick"], "evidence": evidence}]}

def verify_reload(game, case, live, reloaded):
    assert arrived(reloaded)
    assert tile(live) == tile(reloaded)
    return {"saved-checkpoint": {"position": tile(reloaded)}}
'''


@unittest.skipUnless(os.environ.get("SCRIPT_BENCH_ENGINE"), "Set SCRIPT_BENCH_ENGINE for local game smoke tests")
class LiveScriptSuiteTest(unittest.TestCase):
    def run_smoke(self, spec, adapter, cohort_id, passes, dimensions=None, *, lockstep=False):
        root = Path(os.environ["SCRIPT_BENCH_SMOKE_OUTPUT"]).resolve() if "SCRIPT_BENCH_SMOKE_OUTPUT" in os.environ else None
        if root:
            root.mkdir(parents=True, exist_ok=True)
        directory = Path(mkdtemp(dir=root, prefix=spec["slug"] + "-"))
        if root is None:
            self.addCleanup(shutil.rmtree, directory)
        project = bootstrap(spec, directory)
        (project / "adapter.py").write_text(adapter)
        suite = project / "suite.json"
        manifest = load(suite)
        cohort = manifest["cohorts"][cohort_id]
        cohort["coverage"] = {name: {"inapplicable": "Scoped runtime smoke test"}
                              for name in cohort["coverage"]}
        cohort["cases"][0].update(fixture={}, dimensions=dimensions or {})
        write(suite, manifest)
        run = directory / "run"
        command = [sys.executable, Path(__file__).with_name("main.py"), "run", suite, cohort_id, run,
                   "--engine", os.environ["SCRIPT_BENCH_ENGINE"],
                   "--bun", os.environ.get("SCRIPT_BENCH_BUN", "bun"),
                   "--jobs", os.environ.get("SCRIPT_BENCH_JOBS", "1")]
        # Exercise both manifest defaults and the explicit quest qualification path.
        if not lockstep and spec["kind"] == "quest":
            command.append("--realtime")
        subprocess.run(command, cwd=ROOT, check=True)
        summary = load(run / "summary.json")
        self.assertEqual(summary["freshGatePasses"], 0 if lockstep else passes)
        self.assertEqual(summary["gate"], "simulation" if lockstep else "pass")
        self.assertEqual(load(run / "coverage.json")["gate"], summary["gate"])
        if "dependencyScopes" in spec:
            self.assertEqual(summary["scope"]["cohort"], cohort_id)
            dependencies = load(run / "dependencies.json")
        else:
            self.assertNotIn("scope", summary)
        receipts = [json.loads(path.read_text()) for path in run.glob("*/receipt.json")]
        if "dependencyScopes" in spec:
            for row in receipts:
                self.assertTrue(row["sdkCalls"])
                self.assertTrue(set(row["sdkCalls"]) <= dependencies.keys())
                self.assertEqual(row["scope"], summary["scope"])
        self.assertEqual(len({receipt["account"] for receipt in receipts}), passes)
        self.assertEqual(len({receipt["case"]["seed"] for receipt in receipts}), passes)
        self.assertTrue(all(receipt["candidateChecksums"] == summary["candidateChecksums"] for receipt in receipts))

    def test_quest_reward_survives_reload(self):
        self.run_smoke(DORIC_SPEC, DORIC_ADAPTER, "end-to-end", 1)

    def test_default_doric_reload_uses_lockstep_without_credit(self):
        self.run_smoke(DORIC_SPEC, DORIC_ADAPTER, "end-to-end", 1, lockstep=True)

    def test_activity_checkpoint_runs_each_fresh_variant(self):
        spec = {
            "slug": "tutorial-smoke", "title": "Tutorial exit smoke", "kind": "activity",
            "goal": "Leave Tutorial Island and verify arrival in Lumbridge.",
            "script": "control/tasks/skip-tutorial.ts", "sources": ["control/tasks/tutorial.ts"],
            "checksumFiles": ["control/tasks/tutorial.ts", "control/dashboard-task-catalog.ts", "sdk/runner.ts"],
            "dependencyScopes": {"stopEnv": "RS_BENCH_STOP", "stages": {"leave-island": []}},
            "checkpoints": [{"id": "leave-island", "kind": "setup", "entry": "Tutorial Island",
                             "effect": "Arrival on the Lumbridge surface",
                             "resume": "Observe the saved Lumbridge tile", "next": []}],
        }
        self.run_smoke(spec, TUTORIAL_ADAPTER, "leave-island", 3,
                       {"start": ["fresh", "designed-west", "designed-east"]})

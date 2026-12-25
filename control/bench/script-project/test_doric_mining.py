"""Doric shared resolver regression. Exercise the three targets in one controller run."""

from collections import Counter
from copy import deepcopy
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import mkdtemp
import unittest
from unittest.mock import patch

from doric import DORIC_SPEC
import doric_mining as mining
from main import verify_outcome
from suite import ROOT, bootstrap, load, plan, write


def mining_fixture(directory):
    fallbacks = [
        dict(cohort="end-to-end", item=name, itemId=item, count=count, sourceCoverage="behavior",
             resolver="control/tasks/supply-sources.ts#resolveItemSupply",
             limits="Mining 41 with a rune pickaxe", handoff="Deliver all three materials to Doric",
             sources=[dict(id="doric-mine", requires="Mining level and usable pickaxe", behavior="mine-rock",
                           fault="No materials carried or banked", case=f"mine-{item}")])
        for item, (name, count, _) in mining.ITEMS.items()
    ]
    files = [*DORIC_SPEC["checksumFiles"], mining.STOCK_READER, "control/tasks/supply-sources.ts",
             "control/tasks/supply-requirements.ts", "sdk/requirements.ts", "sdk/mining-tools.ts"]
    entry = dict(DORIC_SPEC["checkpoints"][0], entry="Untouched journal, rune pickaxe and empty bank")
    spec = dict(DORIC_SPEC, slug="doric-mine", title="Doric mining regression", checksumFiles=files,
                itemFallbacks=fallbacks, checkpoints=[entry])
    project = bootstrap(spec, directory)
    shutil.copyfile(mining.__file__, project / "adapter.py")
    suite = project / "suite.json"
    manifest = load(suite)
    for case in manifest["cohorts"]["end-to-end"]["cases"]:
        if "I02" in case["scenarios"]:
            case.update(fixture={"noMaterials": True})
            case["checks"].append("all-mined")
    write(suite, manifest)
    return suite


def verify_all(manifest, observation):
    # The normal runner already checks the selected case. Validate each projection
    # against its own declared target without creating any extra gameplay passes.
    proofs = observation["checks"]["all-mined"]
    for item in mining.ITEMS:
        case, = plan(manifest, "end-to-end", 101, only=f"mine-{item}")
        checks = {**proofs[str(item)], "all-mined": proofs}
        verify_outcome(dict(observation, checks=checks), case)


class DoricMiningTest(unittest.TestCase):
    def prepare_fixture(self, root=None):
        if root:
            Path(root).mkdir(parents=True, exist_ok=True)
        self.directory = Path(mkdtemp(dir=root, prefix="doric-mine-")).resolve()
        if not root:
            self.addCleanup(shutil.rmtree, self.directory)
        self.suite = mining_fixture(self.directory)
        self.manifest = load(self.suite)
        self.case, = plan(self.manifest, "end-to-end", 101, only="mine-440")

    @unittest.skipUnless(os.environ.get("SCRIPT_BENCH_ENGINE"), "Set SCRIPT_BENCH_ENGINE for local game tests")
    def test_live_mining_reload(self):
        self.prepare_fixture(os.environ.get("SCRIPT_BENCH_SMOKE_OUTPUT"))
        out = self.directory / "run"
        command = [sys.executable, Path(__file__).with_name("main.py"), "run", self.suite, "end-to-end", out,
                   "--engine", Path(os.environ["SCRIPT_BENCH_ENGINE"]).resolve(),
                   "--bun", os.environ.get("SCRIPT_BENCH_BUN", "bun"),
                   "--lockstep", "--seed", "101", "--case", "mine-440"]
        subprocess.run(command, cwd=ROOT, check=True)
        summary = load(out / "summary.json")
        self.assertEqual((summary["gate"], summary["verified"], summary["freshGatePasses"]), ("simulation", 1, 0))
        self.assertEqual(load(out / "coverage.json")["scenarios"]["I02"],
                         dict(policy="apply", planned=1, triggered=1, verified=1))
        receipt = load(out / "001-mine-440/receipt.json")
        verify_all(self.manifest, receipt["observation"])
        self.assertNotEqual(receipt["saveSha256"], receipt["checkpointSaveSha256"])
        self.assertEqual(receipt["reloadChecks"]["saved-checkpoint"]["bag"], {"1275": 1, "995": 180})
        self.assertEqual(receipt["reloaded"]["questJournal"]["7336"], "complete")
        self.assertEqual(receipt["reloaded"]["questPoints"], receipt["initial"]["questPoints"] + 1)
        self.assertEqual(mining.mining_xp(receipt["reloaded"]), mining.mining_xp(receipt["final"]))

    def test_combined_checks_and_partial_evidence(self):
        self.prepare_fixture()
        rows = []
        for tick, (name, count, rock) in enumerate([("Clay", 6, 2108), ("Copper ore", 4, 2090), ("Iron ore", 2, 2093)], 1):
            source = dict(goal=name, source="doric-mine")
            start = dict(source, path=[source], before=0, requested=count)
            rows.extend([dict(start, name="requirement-source"),
                         dict(kind="action", name="interactLoc", parameters=dict(locId=rock, optionIndex=1),
                              before=dict(tick=tick), outcome="dispatched"),
                         dict(start, name="requirement-source-outcome", outcome="complete", acquired=count,
                              remaining=0, after=count),
                         dict(source, name="requirement-satisfied", carried=count, remaining=0)])
        full = dict(tick=4, held={434: 6, 436: 4, 440: 2}, journal="in-progress")
        checks = mining.mining_checks(self.case, rows, full)
        observation = dict(outcome="pass", faults={"I02": {"missing": full["held"]}}, checks=checks,
                           handoffs=[dict(step="completion", tick=5, evidence={"quest": "complete"})])
        verify_outcome(observation, self.case)
        write(self.directory / "observation.json", observation)
        verify_all(self.manifest, load(self.directory / "observation.json"))
        with self.assertRaisesRegex(ValueError, "all-mined"):
            verify_outcome(dict(observation, checks=checks["all-mined"][440]), self.case)
        for index, change in [(1, dict(outcome="failed")), (2, dict(acquired=5)), (3, dict(remaining=1)),
                              (5, dict(before=dict(tick=6))), (6, dict(source="bank")), (9, dict(option="Examine"))]:
            broken = deepcopy(rows)
            broken[index].update(change)
            with self.subTest(index=index), self.assertRaises(ValueError):
                mining.mining_checks(self.case, broken, full)
        with self.assertRaisesRegex(ValueError, "pre-delivery"):
            mining.mining_checks(self.case, rows, dict(full, held={434: 6, 436: 3, 440: 2}))

    def test_reload_rejects_lost_rewards_or_saved_ore(self):
        state = dict(questJournal={"7336": "complete"}, questPoints=1,
                     skills=[dict(name="Mining", experience=53749)],
                     inventory=[dict(id=1275, count=1), dict(id=995, count=180)])
        with patch.object(mining.stock, "check_reload", return_value=dict(bag=Counter({995: 180, 1275: 1}),
                                                                         worn={}, bank={})) as reader:
            mining.verify_reload(None, {}, state, state)
            for change in [dict(questPoints=0), dict(questJournal={"7336": "in-progress"}),
                           dict(inventory=state["inventory"][:1]), dict(skills=[dict(name="Mining", experience=21249)])]:
                with self.subTest(change=change), self.assertRaises(ValueError):
                    mining.verify_reload(None, {}, state, dict(state, **change))
            reader.return_value["bank"] = {440: 1}
            with self.assertRaises(ValueError):
                mining.verify_reload(None, {}, state, state)

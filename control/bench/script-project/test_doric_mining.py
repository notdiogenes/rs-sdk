"""Doric shared resolver regression. Exercise the three targets in one controller run."""

from collections import Counter
from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import mkdtemp
import unittest
from unittest.mock import patch

from doric_fixture import mining_fixture, verify_all
import doric_mining as mining
from main import TICK_MS, verify_outcome
from suite import ROOT, load, plan, write


class DoricMiningTest(unittest.TestCase):
    def prepare_fixture(self, root=None, probe=None):
        if root:
            Path(root).mkdir(parents=True, exist_ok=True)
        self.directory = Path(mkdtemp(dir=root, prefix="doric-mine-")).resolve()
        if not root:
            self.addCleanup(shutil.rmtree, self.directory)
        self.suite = mining_fixture(self.directory, probe)
        self.manifest = load(self.suite)
        self.case, = plan(self.manifest, "end-to-end", 101, only="mine-440")

    @unittest.skipUnless(os.environ.get("SCRIPT_BENCH_ENGINE"), "Set SCRIPT_BENCH_ENGINE for local game tests")
    def test_live_mining_reload(self):
        self.live_run(101)

    @unittest.skipUnless(os.environ.get("SCRIPT_BENCH_ENGINE"), "Set SCRIPT_BENCH_ENGINE for local game tests")
    def test_iron_loss_lockstep(self):
        self.live_run(102, "iron-loss")

    @unittest.skipUnless(os.environ.get("SCRIPT_BENCH_ENGINE"), "Set SCRIPT_BENCH_ENGINE for local game tests")
    def test_iron_loss_realtime(self):
        self.live_run(102, "iron-loss", lockstep=False)

    def live_run(self, seed, probe=None, lockstep=True):
        self.prepare_fixture(os.environ.get("SCRIPT_BENCH_SMOKE_OUTPUT"), probe)
        out = self.directory / "run"
        command = [sys.executable, Path(__file__).with_name("main.py"), "run", self.suite, "end-to-end", out,
                   "--engine", Path(os.environ["SCRIPT_BENCH_ENGINE"]).resolve(),
                   "--bun", os.environ.get("SCRIPT_BENCH_BUN", "bun"),
                   "--seed", str(seed), "--case", "mine-440"]
        if not lockstep:
            command.append("--realtime")
        subprocess.run(command, cwd=ROOT, check=True)
        summary = load(out / "summary.json")
        self.assertEqual((summary["status"], summary["correctness"], summary["coverageGaps"]), ("PASS", "PASS", []))
        self.assertEqual((summary["gate"], summary["verified"], summary["freshGatePasses"]),
                         ("simulation" if lockstep else "replay", 1, 0))
        self.assertEqual(summary["simulationTickMs"], TICK_MS if lockstep else None)
        self.assertEqual(summary["tickMs"], None if lockstep else TICK_MS)
        self.assertEqual(load(out / "coverage.json")["scenarios"]["I02"],
                         dict(policy="apply", planned=1, triggered=1, verified=1))
        receipt = load(out / "001-mine-440/receipt.json")
        resources = receipt["resources"]
        self.assertEqual(summary["resources"][resources["status"]], 1)
        self.assertIn("runner/bench_resources.py", receipt["suiteChecksums"])
        if resources["status"] == "ok":
            lines = (out / "001-mine-440" / resources["trace"]).read_text().splitlines()
            self.assertEqual(len(lines), resources["samples"])
            self.assertEqual(summary["resources"]["peakFixtureRssBytes"], resources["workers"]["peakRssBytes"])
            self.assertEqual(summary["resources"]["maxGapMs"], max(json.loads(line)["gapMs"] for line in lines))
        verify_all(self.manifest, receipt["observation"], receipt["campaignSeed"])
        if probe == "iron-loss":
            self.assertEqual(receipt["case"]["seed"], 190357881916493)
            self.assertTrue(receipt["observation"]["checks"]["iron-loss"]["loss"]["depleted"])
        self.assertNotEqual(receipt["saveSha256"], receipt["checkpointSaveSha256"])
        bonus = receipt["observation"]["handoffs"][0]["evidence"]["gems"]
        self.assertTrue(set(map(int, bonus)) <= set(mining.GEMS))
        self.assertEqual(receipt["reloadChecks"]["saved-checkpoint"]["bag"], {"1275": 1, "995": 180, **bonus})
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
        verify_all(self.manifest, load(self.directory / "observation.json"), 101)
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

    def test_active_iron_loss_needs_a_matching_target_and_a_retry_before_any_iron(self):
        def click(tick):
            return dict(kind="action", name="interactLoc", outcome="dispatched", before=dict(tick=tick),
                        parameters=dict(x=2971, z=3237, optionIndex=1, locId=2093))

        def check(ticks=(258, 285, 293), first_ore=290, **change):
            loss = dict(rock=2093, x=2971, z=3237, target=True, depleted=True)
            event = "IRON_LOSS " + json.dumps({**loss, **change})
            samples = [dict(tick=first_ore, held={"440": 1})]
            return mining.iron_loss_check(event, [click(t) for t in ticks], samples, first_ore + 10)

        self.assertEqual(check()["retryAfterTicks"], 27)
        for invalid in (dict(depleted=False), dict(target=False), dict(x=2972), dict(rock=2092),
                        dict(ticks=(258, 293)), dict(first_ore=264), dict(ticks=(258, 557, 564), first_ore=560)):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                check(**invalid)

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

    def test_only_observed_uncut_gems_may_persist(self):
        base = dict(questJournal={"7336": "complete"}, questPoints=1,
                    skills=[dict(name="Mining", experience=53749)],
                    inventory=[dict(id=1275, count=1), dict(id=995, count=180)])
        for gem in mining.GEMS:
            state = dict(base, inventory=base["inventory"] + [dict(id=gem, count=1)] * 2)
            self.assertTrue(mining.rewarded(state, {gem: 2}))
            self.assertFalse(mining.rewarded(state, {}))
            self.assertFalse(mining.rewarded(state, {gem: 1}))
            with patch.object(mining.stock, "check_reload",
                              return_value=dict(bag=Counter({995: 180, 1275: 1, gem: 2}), worn={}, bank={})):
                self.assertEqual(mining.verify_reload(None, {}, state, state)["saved-checkpoint"]["gems"], {gem: 2})
                other = dict(base, inventory=base["inventory"] + [dict(id=gem, count=1)])
                for bad in (base, other, dict(base, inventory=base["inventory"] + [dict(id=gem + 2, count=2)])):
                    with self.assertRaises(ValueError):
                        mining.verify_reload(None, {}, state, bad)
        for item in (440, 1618, 1625, 995, 1275):
            self.assertFalse(mining.rewarded(dict(base, inventory=base["inventory"] + [dict(id=item, count=1)])))

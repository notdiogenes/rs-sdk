"""Offline checks for the bench selector and observed mining effects."""

from itertools import combinations
from random import Random
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from doric_seeds import behaviors, main, mining_fixture, ore_rolls, probe_status, screen
from suite import load, load_suite, write
from seed_coverage import explore, minimize, summarize, verify_diagnostic


class CoverageTest(unittest.TestCase):
    def test_exact_beats_greedy_and_uses_first_equivalent_case(self):
        rows = {name: set(labels) for name, labels in [
            ("big", "abcd"), ("left", "abe"), ("right", "cdf"), ("duplicate", "abe")]}
        self.assertEqual(minimize(rows), (["left", "right"], "exact"))
        self.assertEqual(minimize({}), ([], "exact"))

    def test_exhaustive_check_of_small_random_matrices(self):
        rng = Random(101)
        for _ in range(50):
            rows = {n: {a for a in range(9) if rng.randrange(3) == 0} for n in range(8)}
            target = set.union(*rows.values())
            optimal = next(length for length in range(len(rows) + 1)
                           if any(set().union(*subset) == target for subset in combinations(rows.values(), length)))
            chosen, method = minimize(rows)
            self.assertEqual((len(chosen), method), (optimal, "exact"))
            self.assertEqual(set().union(*(rows[i] for i in chosen)), target)

    def test_large_results_are_labeled(self):
        self.assertEqual(minimize({i: {i} for i in range(20)}), (list(range(20)), "greedy"))

    def test_separate_failures_and_mandatory_baseline(self):
        passed = dict(outcome="pass", gate="simulation", freshGatePasses=0)
        runs = [dict(passed, id="base", evidence={"a": 1}), dict(passed, id="both", evidence={"a": 2, "b": 4}),
                dict(id="bug", outcome="fail", evidence={"c": True})]
        result = summarize(dict(a="", b="", c=""), runs, ["base"])
        self.assertEqual(result["selected"], ["both"])
        self.assertEqual(result["keep"], ["base", "both", "bug"])
        self.assertEqual(result["uncovered"], ["c"])
        self.assertEqual((result["correctness"], result["status"], result["coverageGaps"]), ("FAIL", "FAIL", ["c"]))
        for change in [dict(gate="pass"), dict(freshGatePasses=1), dict(evidence={"a": False})]:
            with self.assertRaises(ValueError):
                summarize(dict(a=""), [dict(runs[0], **change)])

    def test_replay_credits_a_different_passing_witness_without_lowering_targets(self):
        passed = dict(outcome="pass", gate="simulation", freshGatePasses=0)
        trials = [dict(passed, id="1", evidence={"a": 1}), dict(passed, id="2", evidence={"b": 1})]
        registry = dict(a="", b="", c="")
        search = summarize(registry, trials)
        self.assertEqual((search["status"], search["coverageGaps"]), ("COVERAGE GAP", ["c"]))
        replay = summarize(registry, trials, expected={"1": ["b"], "2": ["a"]})
        self.assertEqual(replay["missedOnReplay"], {"1": ["b"], "2": ["a"]})
        self.assertEqual(replay["uncovered"], ["c"])
        self.assertEqual((replay["correctness"], replay["status"], replay["coverageGaps"]), ("PASS", "PASS", []))
        for expected in ({"1": ["a"]}, {"1": [], "2": ["unknown"]}):
            with self.assertRaises(ValueError):
                summarize(registry, trials, expected=expected)

    def test_budget_no_duplicate_world_and_stop_on_observed_effect(self):
        ranking = [dict(seed=i, world=i // 2, gems=10-i) for i in range(6)]
        def run(seed, faults):
            return dict(seed=seed, outcome="pass", evidence={"gem": 1} if seed == 2 else {"retry": 1})
        for budget in (1, 5):
            trials = []
            explore(ranking, trials, [({"gem"}, ("gems",), [])], budget, run)
            self.assertEqual([r["seed"] for r in trials], [0, 2][:budget])

    def test_credits_need_confirmed_reload(self):
        receipt = dict(case={}, faults=[], mode="lockstep", outcome="pass", simulation={"confirmed": True},
                       saveSha256="before", checkpointSaveSha256="after", reloadChecks={"saved": True},
                       scriptExits=[{"exit": 0}])
        summary = dict(unchanged=True, gate="simulation", verified=1, freshGatePasses=0)
        verify_diagnostic(receipt, summary, {}, [])
        for change in [dict(mode="realtime"), dict(simulation={"confirmed": False}), dict(reloadChecks={}),
                       dict(checkpointSaveSha256="before"), dict(scriptExits=[{"exit": 1}])]:
            with self.assertRaises(ValueError):
                verify_diagnostic(dict(receipt, **change), summary, {}, [])


class ObservedMiningTest(unittest.TestCase):
    def setUp(self):
        self.rolls = [dict(kind="mining", roll="ore", tick=i + 10, rock=rock, x=rock, z=1, result=1)
                      for i, rock in enumerate([2108] * 6 + [2090] * 4 + [2092] * 2)]

    def observed(self, *extra):
        return behaviors([*extra, *self.rolls], dict(tick=30, evidence={"gems": {}}), {"gems": {}})

    def test_competition_requires_active_target_and_later_mining(self):
        loss = dict(kind="competition-roll", tick=5, target=True, depleted=True, rock=2108, x=2108, z=1)
        self.assertIn("reclaimed", self.observed(loss))
        self.assertIn("reselected", self.observed(dict(loss, x=9)))
        for change in [dict(target=False), dict(depleted=False), dict(tick=35)]:
            self.assertFalse({"reclaimed", "reselected"} & self.observed(dict(loss, **change)).keys())

    def test_retries_need_consecutive_failures_on_the_same_rock(self):
        a = dict(self.rolls[0], tick=3, result=0)
        b = dict(a, tick=6)
        self.assertIn("first-pass", self.observed())
        self.assertEqual(self.observed(a, b)["multiple-retries"]["misses"], [3, 6])
        self.assertNotIn("multiple-retries", self.observed(dict(a, x=4), b))
        self.assertNotIn("retry", self.observed(dict(a, x=4)))
        self.assertNotIn("first-pass", self.observed(a))

    def test_bonus_roll_without_a_gem_is_not_a_drop(self):
        evidence = self.observed(dict(kind="mining", roll="gem", result=88))
        self.assertNotIn("gem", evidence)
        self.assertNotIn("first-pass", evidence)
        with self.assertRaises(ValueError):
            behaviors(self.rolls, dict(tick=9, evidence={"gems": {"1623": 1}}), {"gems": {}})

    def test_probe_markers_have_no_result_and_do_not_count_as_rolls(self):
        before = dict(kind="mining-probe", tick=4, roll="ore", original=1, value=0)
        after = dict(self.rolls[0], tick=4, result=0)
        self.assertEqual(ore_rolls([before, after]), [after])
        self.assertIn("retry", self.observed(before, after))

    def test_missing_injection_cannot_earn_credit_or_mask_a_lost_gem(self):
        trial = dict(outcome="pass", evidence={"gem": {"1623": 1}}, checkpoint={"gems": {"1623": 1}})
        marker = dict(kind="mining-probe", roll="gem")
        missing = probe_status("sapphire", trial, [])
        self.assertEqual((missing["correctness"], missing["status"], missing["coverageGaps"]),
                         ("PASS", "COVERAGE GAP", ["gem"]))
        self.assertEqual(probe_status("sapphire", trial, [marker])["status"], "PASS")
        lost = probe_status("sapphire", dict(trial, checkpoint={"gems": {}}), [marker])
        self.assertEqual((lost["status"], lost["outcome"]), ("FAIL", "fail"))
        failed = probe_status("retry", {"outcome": "fail"}, [])
        self.assertEqual(failed["status"], "FAIL")

    def test_partial_competition_probe_names_the_missing_recovery(self):
        events = [dict(kind="competition-roll", target=True, depleted=True, forced=True, rock=r)
                  for r in (2108, 2092)]
        trial = dict(outcome="pass", evidence={"reclaimed": 1})
        result = probe_status("competition", trial, events)
        self.assertTrue(result["probeTriggered"])
        self.assertEqual((result["status"], result["coverageGaps"]), ("COVERAGE GAP", ["reselected"]))


class SeedScreenTest(unittest.TestCase):
    def test_recorded_doric_replays_lose_one_behavior_across_three_changed_seeds(self):
        saved = load(Path(__file__).with_name("reports") / "doric-seeds.json")
        original = {t["id"]: t["evidence"] for t in saved["trials"]}
        replay = [dict(t, id=t["originalId"]) for t in saved["replays"]]
        targets = {t["id"]: sorted(original[t["id"]]) for t in replay}
        result = summarize(saved["registry"], replay, expected=targets)
        self.assertEqual((result["correctness"], result["status"]), ("PASS", "COVERAGE GAP"))
        self.assertEqual(result["coverageGaps"], ["multiple-retries"])
        self.assertEqual(set(result["missedOnReplay"]), {"15472", "16065", "8014-compete"})
        self.assertEqual(result["failures"], [])

    @unittest.skipUnless(shutil.which("bun"), "Bun required for offline roll screening")
    def test_ranking_uses_planner_and_actual_random_implementations(self):
        with TemporaryDirectory() as tmp:
            manifest = load_suite(mining_fixture(Path(tmp)))
            # Recorded seed 101 copper miss at world tick 234, anchor tick 2.
            draws = [dict(kind="anchor", tick=2),
                     dict(kind="mining", roll="bonus", tick=234, index=86, rock=2090)]
            competition = [dict(kind="competition-roll", target=True, index=1100, rock=2108)]
            rows = screen(manifest, 102, draws, competition, "bun")
            self.assertEqual(rows[100], dict(seed=101, world=574805134, fixture=238441900434126,
                                             gems=0, misses=1, losses=0))
            self.assertEqual(rows[101]["losses"], 0)

    def test_failed_calibration_is_retained_and_cannot_start_screening(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp) / "search"
            runs = [dict(id="101", seed=101, gate="simulation", freshGatePasses=0,
                         outcome="pass", evidence={"delivery": 123}),
                    dict(id="102-compete", seed=102, outcome="fail")]
            cmd = ["seeds", str(out), "--engine", ".", "--budget", "2"]
            with patch.object(sys, "argv", cmd), patch("doric_seeds.subprocess.run") as start, \
                    patch("doric_seeds.observe", side_effect=runs), patch("builtins.print"):
                start.side_effect = [subprocess.CompletedProcess([], code) for code in (0, 1)]
                self.assertEqual(main(), 1)
            report = load(out / "seed-coverage.json")
            self.assertEqual((report["status"], report["screened"], report["ran"]), ("FAIL", 0, 2))
            self.assertEqual(report["failures"], ["102-compete"])
            self.assertEqual(report["keep"], ["101", "102-compete"])

    def test_repeated_gap_is_nonfatal_but_a_failed_run_still_exits_one(self):
        with TemporaryDirectory() as tmp:
            old = Path(tmp) / "input.json"
            run = dict(id="101", seed=101, faults=[], fixture=238441900434126, outcome="pass",
                       gate="simulation", freshGatePasses=0, evidence={"delivery": 100})
            write(old, dict(keep=["101"], trials=[dict(run, evidence={"delivery": 90, "retry": 12})]))
            for i in range(3):
                failed = i == 2
                result = dict(run, outcome="fail") if failed else dict(run)
                out = Path(tmp) / str(i)
                cmd = ["seeds", str(out), "--engine", ".", "--replay", str(old)]
                with patch.object(sys, "argv", cmd), patch("doric_seeds.subprocess.run") as start, \
                        patch("doric_seeds.observe", return_value=result), patch("builtins.print"):
                    start.return_value.returncode = int(failed)
                    self.assertEqual(main(), int(failed))
                old = out / "seed-coverage.json"
                report = load(old)
                self.assertEqual(report["coverageTargets"], ["delivery", "retry"])
                self.assertEqual(report["coverageGaps"], ["delivery", "retry"] if failed else ["retry"])
                self.assertEqual(report["missedOnReplay"], {"101": report["coverageGaps"]})
                self.assertEqual(report["status"], "FAIL" if failed else "COVERAGE GAP")
                self.assertEqual(report["correctness"], "FAIL" if failed else "PASS")

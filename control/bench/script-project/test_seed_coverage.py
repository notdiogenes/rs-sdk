"""Offline checks for the bench selector and observed mining effects."""

from itertools import combinations
from random import Random
import unittest

from doric_seeds import behaviors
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
        for change in [dict(gate="pass"), dict(freshGatePasses=1), dict(evidence={"a": False})]:
            with self.assertRaises(ValueError):
                summarize(dict(a=""), [dict(runs[0], **change)])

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

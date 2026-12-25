from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from main import coverage_matrix, parser, simulation_evidence, simulation_options
from local_game import LocalGame
from suite import bootstrap, load, plan
from test_suite import specification


class LockstepTest(unittest.TestCase):
    def options(self, *args):
        return simulation_options(parser().parse_args(["run", "suite.json", "prepare", "out", "--engine", ".", *args]))

    def test_opt_in_only(self):
        self.assertEqual(self.options(), [])
        self.assertEqual(self.options("--case", "clean", "--seed", "102"), [])
        with self.assertRaisesRegex(ValueError, "Chaos requires"):
            self.options("--case", "clean", "--seed", "102", "--chaos", "compete")
        self.assertEqual(self.options("--lockstep", "--chaos", "restart", "--drop-at", "4"), ["restart"])
        for args in [("--chaos",), ("--case", "clean"), ("--lockstep", "--chaos", "dead"),
                     ("--lockstep", "--chaos", "drop,drop"), ("--lockstep", "--chaos", "--drop-at", "4"),
                     ("--lockstep", "--chaos", "drop", "--drop-at", "0")]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                self.options(*args)

    def test_early_case_preserves_its_requirements_and_full_plan_stays_strict(self):
        with TemporaryDirectory() as directory:
            spec = load(bootstrap(specification("quest"), Path(directory)) / "suite.json")
        cohort = spec["cohorts"]["prepare"]
        cohort["cases"][1]["fixture"] = {}
        selected = plan(spec, "prepare", 123, only="bread-shop")
        self.assertEqual(selected, plan(spec, "prepare", 123, only="bread-shop"))
        self.assertEqual(selected[0]["supplyTarget"], dict(id=2309, count=1, source="baker"))
        with self.assertRaisesRegex(ValueError, "unresolved"):
            plan(spec, "prepare", 123)
        for key in ("clean", "absent"):
            with self.assertRaises(ValueError):
                plan(spec, "prepare", 123, only=key)
        cohort["cases"][1]["checks"] = ["required-items"]
        with self.assertRaisesRegex(ValueError, "source and required"):
            plan(spec, "prepare", 123, only="bread-shop")

    def test_switches_and_world_events_alone_never_prove_scenario_recovery(self):
        cases = [dict(id="sample", seed=i, scenarios=["N01"]) for i in range(4)]
        results = [
            dict(case=cases[0], outcome="fail", observation=dict(faults=dict(N01=True))),
            dict(case=cases[1], outcome="pass", observation=dict(faults=dict(N01={"tick": 9}))),
            dict(case=cases[2], outcome="fail", simulation=dict(events=[dict(kind="doors", changed=0),
                 dict(kind="jitter", ticks=1)])),
        ]
        summary = dict(gate="fail", faults=["doors", "jitter", "drop"], freshGatePasses=0)
        matrix = coverage_matrix({"N01": "apply", "N02": None}, cases, results, summary)
        self.assertEqual(matrix["scenarios"]["N01"], dict(policy="apply", planned=4, triggered=2, verified=1))
        self.assertEqual(matrix["scenarios"]["N02"]["planned"], 0)
        self.assertEqual(matrix["cases"][2]["notObserved"], ["doors", "drop"])
        self.assertEqual(matrix["cases"][3]["outcome"], "incomplete")
        self.assertEqual(matrix["freshGatePasses"], 0)
        self.assertEqual(matrix["status"], "FAIL")
        self.assertEqual(matrix["coverageGaps"], ["doors", "drop", "jitter"])

    def test_campaign_disturbance_coverage_uses_all_verified_cases(self):
        cases = [dict(id="sample", seed=i, scenarios=[]) for i in range(2)]
        results = [dict(case=cases[0], outcome="pass", simulation=dict(events=[dict(kind="jitter")])),
                   dict(case=cases[1], outcome="block", simulation=dict(events=[dict(kind="flip")]))]
        summary = dict(gate="simulation", faults=["doors", "jitter", "drop"], freshGatePasses=0)
        matrix = coverage_matrix({}, cases, results, summary)
        self.assertEqual((matrix["correctness"], matrix["status"], matrix["coverageGaps"]),
                         ("PASS", "COVERAGE GAP", ["drop"]))
        results[0]["simulation"]["events"].append(dict(kind="drop"))
        self.assertEqual(coverage_matrix({}, cases, results, summary)["status"], "PASS")

    def test_engine_alone_cannot_confirm_lockstep(self):
        with TemporaryDirectory() as directory:
            game = LocalGame.__new__(LocalGame)
            game.directory = Path(directory)
            game.simulation = {"seed": 123}
            (game.directory / "simulation.jsonl").write_text(
                '{"kind":"engine"}\n{"kind":"anchor"}\n{"kind":"barrier"}\n{"kind"')
            self.assertFalse(simulation_evidence(game)["confirmed"])
            (game.directory / "controller.ack.seen").write_text("4\n")
            self.assertTrue(simulation_evidence(game)["confirmed"])
            self.assertEqual(len(game.simulation_events()), 3)

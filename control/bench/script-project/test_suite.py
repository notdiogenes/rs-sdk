import copy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from main import verify_outcome
from scopes import fragments
from suite import ROOT, bootstrap, cohort_layout, issue_body, load, load_suite, plan, validate_spec, write


def specification(kind):
    return {
        "slug": "sample-script", "title": "Sample script", "goal": "Produce the requested game result.",
        "kind": kind, "script": "control/tasks/example.ts", "sources": ["Example game source"],
        "itemFallbacks": [{
            "cohort": "prepare", "item": "Bread", "itemId": 2309, "count": 1,
            "resolver": "shared-bread", "limits": "Reserve the loaf for payment",
            "handoff": "Verify the prepared kit",
            "sources": [
                {"id": "baker", "requires": "Coins", "fault": "Empty bank", "case": "bread-shop"},
                {"id": "bakery-stall", "requires": "Thieving 5", "fault": "Empty bank | Baker\nno stock",
                 "case": "bread-stall"},
            ],
        }],
        "checkpoints": [
            {"id": "prepare", "kind": "prep", "entry": "Empty pack", "effect": "Prepared kit",
             "resume": "Keep existing kit", "next": ["work", "finish"]},
            {"id": "work", "kind": "journal" if kind == "quest" else "work", "entry": "Prepared kit",
             "effect": "Observed work result", "resume": "Resume from observed output", "next": ["finish"]},
            {"id": "finish", "kind": "finish", "entry": "Ready to finish", "effect": "Observed completion",
             "resume": "Preserve completion", "next": []},
        ],
    }


class ScriptSuiteTest(unittest.TestCase):
    def setUp(self):
        self.scratch = TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.project = bootstrap(specification("quest"), Path(self.scratch.name))
        self.spec = load(self.project / "suite.json")

    def ready_cohort(self, key):
        cohort = self.spec["cohorts"][key]
        for name in cohort["coverage"]:
            if cohort["coverage"][name] is None:
                cohort["coverage"][name] = {"inapplicable": "Outside this synthetic planning test"}
        for case in cohort["cases"]:
            case["fixture"] = {"position": {"x": 1, "z": 2}}
        return cohort

    def test_bootstrap_quest_and_activity_create_edges_and_handoff(self):
        for kind in ("quest", "activity"):
            with self.subTest(kind=kind), TemporaryDirectory() as scratch:
                spec = specification(kind)
                if kind == "activity":
                    spec["checkpoints"][1]["next"].append("work")
                project = bootstrap(spec, Path(scratch))
                suite = load(project / "suite.json")
                self.assertEqual(suite["cohorts"]["prepare--work"]["steps"], ["prepare", "work"])
                self.assertIn("prepare--finish", cohort_layout(suite))
                self.assertEqual("work--work" in suite["cohorts"], kind == "activity")
                self.assertEqual(set(path.name for path in project.iterdir()),
                                 {"suite.json", "README.md", "ISSUE.md", "adapter.py"})
                issue = (project / "ISSUE.md").read_text()
                self.assertIn("same-run death and catastrophic loss recovery", issue)
                self.assertIn("no scheduled timeout", issue)
                self.assertIn("## Open test tasks and fallback gaps", issue)
                self.assertNotIn("0/10", issue)
                status = issue.split("## Stage and pair status\n", 1)[1].split("\n## ", 1)[0]
                self.assertIn("| `prepare` | 🟡 Planned | Prepared kit |", status)
                self.assertIn("| `work` | 🟡 Planned | Observed work result |", status)
                self.assertIn("| `prepare--work` | 🟡 Planned |", status)
                ids = {line.split("`")[1] for line in status.splitlines() if line.startswith("| `")}
                self.assertEqual(ids, set(cohort_layout(suite)) - {"end-to-end"})
                self.assertIn("## Release status", issue)
                with self.assertRaisesRegex(ValueError, "already exists"):
                    bootstrap(spec, Path(scratch))
                self.assertEqual((project / "ISSUE.md").read_text(), issue)

    def test_issue_and_manifest_pair_each_source_with_a_pending_recovery_case(self):
        for kind in ("quest", "activity"):
            with self.subTest(kind=kind), TemporaryDirectory() as scratch:
                spec = specification(kind)
                project = bootstrap(spec, Path(scratch))
                suite = load(project / "suite.json")
                self.assertEqual(suite["version"], 2)
                self.assertEqual(suite["itemFallbacks"], spec["itemFallbacks"])
                issue = (project / "ISSUE.md").read_text()
                rows = [line for line in issue.splitlines() if line.startswith("|") and "2309" in line]
                self.assertEqual(len(rows), 2)
                self.assertIn("shared-bread", rows[0])
                self.assertIn("Thieving 5", rows[1])
                cohort = suite["cohorts"]["prepare"]
                self.assertEqual(cohort["coverage"]["I02"], "apply")
                cases = {case["id"]: case for case in cohort["cases"]}
                self.assertEqual(set(cases), {"clean", "bread-shop", "bread-stall"})
                for rank, (row, source) in enumerate(zip(rows, spec["itemFallbacks"][0]["sources"]), 1):
                    for value in ("Bread", source["id"], f"`prepare` ({rank})", source["requires"]):
                        self.assertIn(value, row)
                    case = cases[source["case"]]
                    self.assertIsNone(case["fixture"])
                    self.assertEqual(case["outcome"], "pass")
                    self.assertIn("I02", case["scenarios"])
                    self.assertIn("source-" + source["id"], case["checks"])
                    self.assertIn("required-items", case["checks"])

    def test_manual_and_generated_issues_share_item_review_and_acceptance_criteria(self):
        template = (ROOT / ".github/ISSUE_TEMPLATE/script-project.md").read_text()
        spec = specification("activity")
        del spec["itemFallbacks"]
        generated = issue_body(spec)
        section = template.split("## Open test tasks and fallback gaps\n", 1)[1].split("## Release status", 1)[0]
        self.assertIn("Item review pending", section)
        self.assertIn("## Open test tasks and fallback gaps\n" + section, generated)
        self.assertIn("Qualify each representative I02 behavior through the normal controller.", generated)

    def test_shared_item_source_lists_each_checkpoint_without_duplicate_rows(self):
        spec = specification("quest")
        reused = copy.deepcopy(spec["itemFallbacks"][0])
        reused["cohort"] = "work"
        reused["sources"].reverse()
        spec["itemFallbacks"].append(reused)
        generated = issue_body(spec)
        rows = [line for line in generated.splitlines() if line.startswith("| Bread")]
        self.assertEqual(len(rows), 2)
        self.assertIn("`prepare` (1), `work` (2)", rows[0])
        self.assertIn("`prepare` (2), `work` (1)", rows[1])

    def test_item_requirements_reject_invalid_quantities_and_ambiguous_sources(self):
        for field, value in (("count", 0), ("count", True), ("count", 1.5), ("itemId", -1),
                             ("itemId", "2309"), ("cohort", "unknown"), ("sources", []),
                             ("resolver", " "), ("limits", ""), ("handoff", "")):
            with self.subTest(field=field, value=value):
                spec = specification("quest")
                spec["itemFallbacks"][0][field] = value
                with self.assertRaises(ValueError):
                    validate_spec(spec)
        for field, value in (("id", "Bad ID"), ("id", "baker"), ("case", "Bad ID"), ("case", "bread-shop"),
                             ("case", "clean"), ("requires", ""), ("fault", " ")):
            with self.subTest(field=field, value=value):
                spec = specification("quest")
                spec["itemFallbacks"][0]["sources"][1][field] = value
                with self.assertRaises(ValueError):
                    validate_spec(spec)

    def test_i02_requires_a_passing_regression_for_every_declared_source(self):
        self.ready_cohort("prepare")
        fixtures = plan(self.spec, "prepare", 7)
        self.assertEqual({row["id"] for row in fixtures}, {"clean", "bread-shop", "bread-stall"})
        for invalid in ("missing", "blocked", "no-scenario", "inapplicable", "no-items", "wrong-cohort",
                        "source-bakery-stall", "required-items"):
            with self.subTest(invalid=invalid):
                spec = copy.deepcopy(self.spec)
                cohort = spec["cohorts"]["prepare"]
                stall = next(case for case in cohort["cases"] if case["id"] == "bread-stall")
                if invalid == "missing":
                    cohort["cases"].remove(stall)
                elif invalid == "blocked":
                    stall.update(outcome="block", reason="Baker has no stock")
                elif invalid == "no-scenario":
                    stall["scenarios"] = []
                elif invalid == "inapplicable":
                    cohort["coverage"]["I02"] = {"inapplicable": "Skipped"}
                    cohort["cases"] = [case for case in cohort["cases"] if case["id"] == "clean"]
                elif invalid == "no-items":
                    spec["itemFallbacks"] = []
                elif invalid == "wrong-cohort":
                    spec["itemFallbacks"][0]["cohort"] = "work"
                else:
                    stall["checks"].remove(invalid)
                with self.assertRaises(ValueError):
                    plan(spec, "prepare", 7)

    def test_source_behavior_plans_one_route_and_ignores_pickup_evidence(self):
        self.ready_cohort("prepare")
        spec = self.spec
        item = spec["itemFallbacks"][0]
        item["sourceCoverage"] = "behavior"
        first, second = item["sources"]
        first["behavior"] = "shop-purchase"
        second.update(behavior="shop-purchase", candidateReason="Same route and action",
                      pickupEvidence="evidence/local-pickup.json")
        del second["case"]
        spec["cohorts"]["prepare"]["cases"].pop()
        self.assertEqual({case["id"] for case in plan(spec, "prepare", 7)}, {"clean", "bread-shop"})
        scope = fragments(spec, "prepare")
        second["pickupEvidence"] = "evidence/new-pickup.json"
        self.assertEqual(fragments(spec, "prepare"), scope)
        with self.assertRaisesRegex(ValueError, "one representative per distinct behavior"):
            second["case"] = "bread-other-shop"
            plan(spec, "prepare", 7)
        del second["case"]
        route = spec["cohorts"]["prepare"]["cases"][1]
        route["diagnostic"] = True
        with self.assertRaisesRegex(ValueError, "normal controller route"):
            plan(spec, "prepare", 7)

    def test_archived_source_policy_preserves_historical_cases_and_other_scenarios(self):
        self.ready_cohort("prepare")
        path = self.project / "suite.json"
        policy = path.with_suffix(".sources.json")
        write(policy, {"prepare": {"2309": {"representatives": {"baker": "shop-purchase"},
                                            "candidateReason": "Outside the supported stockout route"}}})
        write(path, self.spec)
        self.assertEqual({case["id"] for case in plan(load_suite(path), "prepare", 7)}, {"clean", "bread-shop"})
        self.assertEqual([case["id"] for case in load(path)["cohorts"]["prepare"]["cases"]],
                         ["clean", "bread-shop", "bread-stall"])
        self.spec["cohorts"]["prepare"]["cases"][-1]["scenarios"].append("T01")
        write(path, self.spec)
        with self.assertRaisesRegex(ValueError, "also covers another scenario"):
            load_suite(path)

    def test_item_fallback_requires_fault_source_and_quantity_evidence(self):
        self.ready_cohort("prepare")
        fixture = next(row for row in plan(self.spec, "prepare", 7) if row["id"] == "bread-stall")
        result = {"outcome": "pass", "faults": {"I02": {"stock": 0}},
                  "checks": {"source-bakery-stall": {"tick": 5}, "required-items": {"id": 2309, "count": 1}},
                  "handoffs": [{"step": "prepare", "tick": 6, "evidence": {"kit": True}}]}
        verify_outcome(result, fixture)
        for key in ("I02", "source-bakery-stall", "required-items"):
            with self.subTest(missing=key):
                incomplete = copy.deepcopy(result)
                del incomplete["faults" if key == "I02" else "checks"][key]
                with self.assertRaises(ValueError):
                    verify_outcome(incomplete, fixture)
        for key, invalid in (
            ("required-items", {"id": 1891, "count": 1}),
            ("required-items", {"id": 2309, "count": 0}),
            ("source-bakery-stall", {"tick": 7}),
            ("source-bakery-stall", {"tick": "5"}),
        ):
            with self.subTest(check=key, value=invalid):
                incorrect = copy.deepcopy(result)
                incorrect["checks"][key] = invalid
                with self.assertRaises(ValueError):
                    verify_outcome(incorrect, fixture)

    def test_only_legacy_suites_can_replay_i02_without_item_specs(self):
        self.ready_cohort("prepare")
        del self.spec["itemFallbacks"]
        with self.assertRaisesRegex(ValueError, "itemFallbacks"):
            plan(self.spec, "prepare", 7)
        self.spec["version"] = 1
        self.assertTrue(plan(self.spec, "prepare", 7))

    def test_unreviewed_or_unwired_cohort_cannot_plan(self):
        with self.assertRaisesRegex(ValueError, "unresolved applicability"):
            plan(self.spec, "work", 4)
        cohort = self.ready_cohort("work")
        cohort["coverage"]["H01"] = "apply"
        with self.assertRaisesRegex(ValueError, "missing cases for H01"):
            plan(self.spec, "work", 4)
        cohort["cases"][0]["fixture"] = None
        with self.assertRaisesRegex(ValueError, "no runnable fixture"):
            plan(self.spec, "work", 4)

    def test_fresh_plan_covers_legal_pairs_and_adds_expected_blocks(self):
        cohort = self.ready_cohort("work")
        clean = cohort["cases"][0]
        clean["dimensions"] = {"pack": ["full", "empty"], "ui": ["menu", "clear"], "tile": ["east", "west"]}
        clean["exclude"] = [{"pack": "empty", "ui": "menu"}]
        cohort["coverage"]["I01"] = "apply"
        blocked = dict(clean, id="full-pack", outcome="block", reason="Every slot is protected",
                       scenarios=["I01"], dimensions={}, exclude=[])
        cohort["cases"].append(blocked)
        fixtures = plan(self.spec, "work", 17)
        self.assertEqual(fixtures, plan(self.spec, "work", 17))
        self.assertNotEqual(fixtures, plan(self.spec, "work", 18))
        self.assertEqual(6, len({case["seed"] for case in fixtures}))
        self.assertEqual(1, sum(case["outcome"] == "block" for case in fixtures))
        variants = [case["values"] for case in fixtures if case["outcome"] == "pass"]
        self.assertEqual(5, len(variants))
        self.assertEqual({("full", "menu"), ("full", "clear"), ("empty", "clear")},
                         {(values["pack"], values["ui"]) for values in variants})
        self.assertEqual(4, len({(values["pack"], values["tile"]) for values in variants}))
        self.assertEqual(4, len({(values["ui"], values["tile"]) for values in variants}))
        archived = plan(self.spec, "work", 17, legacy=True)
        self.assertEqual(10, sum(case["outcome"] == "pass" for case in archived))
        self.assertEqual(1, sum(case["outcome"] == "block" for case in archived))

    def test_cohort_cannot_change_declared_pair_order(self):
        cohort = self.ready_cohort("prepare--work")
        cohort["steps"].reverse()
        with self.assertRaisesRegex(ValueError, "declared handoff order"):
            plan(self.spec, "prepare--work", 4)

    def test_result_requires_fault_proof_and_ordered_game_effects(self):
        fixture = {"outcome": "pass", "checks": ["inventory"], "scenarios": ["A01"], "steps": ["prep", "work"]}
        result = {"outcome": "pass", "checks": {"inventory": {"count": 0}}, "faults": {"A01": {"tick": 2}},
                  "handoffs": [{"step": "prep", "tick": 4, "evidence": {"kit": True}},
                               {"step": "work", "tick": 5, "evidence": {"done": True}}]}
        verify_outcome(result, fixture)
        missing = dict(result, faults={})
        with self.assertRaisesRegex(ValueError, "fault trigger"):
            verify_outcome(missing, fixture)
        reordered = dict(result, handoffs=list(reversed(result["handoffs"])))
        with self.assertRaisesRegex(ValueError, "required order"):
            verify_outcome(reordered, fixture)
        stale = copy.deepcopy(result)
        stale["handoffs"][0]["tick"] = 6
        with self.assertRaisesRegex(ValueError, "ticks are out of order"):
            verify_outcome(stale, fixture)

    def test_expected_block_requires_specific_reason_and_protected_state(self):
        fixture = {"outcome": "block", "checks": ["preserved"], "scenarios": ["I02"], "reason": "No stock"}
        result = {"outcome": "block", "checks": {"preserved": {"lost": 0}}, "faults": {"I02": {"stock": 0}},
                  "reason": "No stock"}
        verify_outcome(result, fixture)
        with self.assertRaisesRegex(ValueError, "Unexpected prerequisite block"):
            verify_outcome(dict(result, reason="Unexpected client exit"), fixture)
        with self.assertRaisesRegex(ValueError, "live check"):
            verify_outcome(dict(result, checks={}), fixture)


if __name__ == "__main__":
    unittest.main()

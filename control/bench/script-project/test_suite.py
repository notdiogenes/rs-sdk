import copy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from main import verify_outcome
from suite import bootstrap, cohort_layout, load, plan


def specification(kind):
    return {
        "slug": "sample-script", "title": "Sample script", "goal": "Produce the requested game result.",
        "kind": kind, "script": "control/tasks/example.ts", "sources": ["Example game source"],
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
            cohort["coverage"][name] = {"inapplicable": "Outside this synthetic planning test"}
        cohort["cases"][0]["fixture"] = {"position": {"x": 1, "z": 2}}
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
                self.assertIn("Prepared kit → Observed work result", issue)
                self.assertIn("death and catastrophic loss recovery in one invocation", issue)
                self.assertIn("no scheduled timeout", issue)
                self.assertIn("0/10", issue)
                stage_heading = "Journal and scene stages" if kind == "quest" else "Activity checkpoints"
                sections = dict(section.split("\n", 1) for section in issue.split("\n### ")[1:])
                self.assertIn("| `prepare` | 🟡 Pending | prep |", sections["Preparation and supply checkpoints"])
                self.assertIn(f"| `work` | 🟡 Pending | {spec['checkpoints'][1]['kind']} |", sections[stage_heading])
                self.assertIn("| `prepare--work` | 🟡 Pending | pair |", sections["Overlapping checkpoint pairs"])
                self.assertIn("| `end-to-end` | 🟡 Pending | lifecycle |", sections["Completion and rerun"])
                for section in sections.values():
                    self.assertIn("| Evidence | Stage report |", section)
                    rows = [line for line in section.splitlines() if line.startswith("| `")]
                    self.assertTrue(rows)
                    self.assertTrue(all(row.endswith("| — | — |") for row in rows))
                self.assertIn("`stage-reports/<cohort-id>.md`", issue)
                self.assertIn("\n## Test reports\n", issue)
                with self.assertRaisesRegex(ValueError, "already exists"):
                    bootstrap(spec, Path(scratch))
                self.assertEqual((project / "ISSUE.md").read_text(), issue)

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
        cohort["coverage"]["I02"] = "apply"
        blocked = dict(clean, id="no-tool", outcome="block", reason="Missing required tool",
                       scenarios=["I02"], dimensions={}, exclude=[])
        cohort["cases"].append(blocked)
        fixtures = plan(self.spec, "work", 17)
        self.assertEqual(fixtures, plan(self.spec, "work", 17))
        self.assertNotEqual(fixtures, plan(self.spec, "work", 18))
        self.assertEqual(11, len({case["seed"] for case in fixtures}))
        self.assertEqual(1, sum(case["outcome"] == "block" for case in fixtures))
        variants = [case["values"] for case in fixtures if case["outcome"] == "pass"]
        self.assertEqual(10, len(variants))
        self.assertEqual({("full", "menu"), ("full", "clear"), ("empty", "clear")},
                         {(values["pack"], values["ui"]) for values in variants})
        self.assertEqual(4, len({(values["pack"], values["tile"]) for values in variants}))
        self.assertEqual(4, len({(values["ui"], values["tile"]) for values in variants}))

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

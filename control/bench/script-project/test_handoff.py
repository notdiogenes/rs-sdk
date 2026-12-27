"""The manual issue and both project kinds must support the same takeover workflow."""

import re
import shlex
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from suite import HANDOFF, HANDOFF_FIELDS, ROOT, bootstrap, issue_body, validate_handoff
from test_suite import specification


def filled(body):
    """Replace the publication fields that cannot be known before the initial commit."""
    return re.sub(r"^\*\*([^*]+)\*\* TODO .*", lambda match: {
        "Baseline": "**Baseline** main at " + "a" * 40,
        "Working branch": "**Working branch** Create quest/sample from main.",
        "As of": "**As of** 2026-12-13 UTC.",
    }[match[1]], body, flags=re.M)


class HandoffTest(unittest.TestCase):
    def test_manual_and_both_generated_templates_require_the_same_opening(self):
        manual = (ROOT / ".github/ISSUE_TEMPLATE/script-project.md").read_text().split("---\n", 2)[2].strip()
        for body in [manual, issue_body(specification("quest")), issue_body(specification("activity"))]:
            self.assertTrue(body.startswith(HANDOFF + "\n"))
            opening, rest = body.split("## Stage and pair status", 1)
            self.assertEqual(re.findall(r"^\*\*([^*]+)\*\*", opening, re.M), list(HANDOFF_FIELDS))
            self.assertIn("## Evidence and history", rest)
            self.assertIn("99 Attack, 99 Strength, 99 Defence and 99 Hitpoints", opening)
            self.assertIn("Keep structured audit logs", opening)
            self.assertIn("Develop quests in lockstep by default", opening)
            self.assertIn("`--realtime`", opening)
            with self.assertRaisesRegex(ValueError, "TODO|Baseline|Next assignment"):
                validate_handoff(body)
            for name in ("Required checks", "Update rule"):
                line = next(row for row in manual.splitlines() if row.startswith(f"**{name}**"))
                self.assertIn(line, opening)

    def test_only_the_current_handoff_counts(self):
        body = filled(issue_body(specification("quest")))
        validate_handoff(body + "\n## Historical evidence\nTODO next test\n")
        validate_handoff(body.replace("\n", "\r\n"))
        for name in HANDOFF_FIELDS:
            with self.subTest(name=name), self.assertRaises(ValueError):
                validate_handoff(body.replace(f"**{name}**", "", 1) + f"\n**{name}** Old result")
        for invalid in ("## Goal\n" + body, body + "\n" + body,
                        body.replace("a" * 40, "abcdef0"), body.replace("main at", "TODO main at"),
                        body.replace("**Working branch** Create quest/sample from main.", "**Working branch**"),
                        body.replace("no scheduled timeout", "a deadline", 1),
                        body.replace("higher-priority sources unavailable", "stocked shops", 1),
                        body.replace("without relaunch", "after a restart", 1),
                        body.replace("assignment and merge", "assignment", 1),
                        body.replace("python3 ", "# python3 ", 1),
                        body.replace(" list ", " plan <cohort> ", 1),
                        body.replace(" list ", " list /workspace/scratch/old-run/", 1),
                        body.replace(" list ", " list ../heroes-pair.ddKKvGUi/bird/", 1),
                        body.replace("🟡 Planned | Prepared kit", "Planned | Prepared kit"),
                        body.replace("🟡 Planned | Prepared kit", "🔴 Planned | Prepared kit"),
                        body.replace("| `work` | 🟡 Planned", "| `prepare` | 🟡 Planned", 1),
                        body.replace("## Release status", "## Stage and pair status")):
            with self.subTest(first_line=invalid.splitlines()[0]), self.assertRaises(ValueError):
                validate_handoff(invalid)

    def test_new_adapter_preserves_non_melee_inputs_and_checks_login(self):
        from main import load_adapter
        with TemporaryDirectory(dir=ROOT) as folder:
            project = bootstrap(specification("quest"), Path(folder))
            adapter = load_adapter(project / "adapter.py")
            fixture = {"skills": {"Attack": 1, "Smithing": 15}, "bank": []}
            adapter.checkpoint_config = lambda case: fixture
            self.assertEqual(adapter.seed_config({}), {"skills": {
                "Attack": 99, "Strength": 99, "Defence": 99, "Hitpoints": 99, "Smithing": 15}, "bank": []})
            self.assertEqual(fixture["skills"]["Attack"], 1)
            skills = [{"name": name, "baseLevel": 99, "level": 80} for name in adapter.MELEE]
            with self.assertRaises(NotImplementedError):
                adapter.exercise(None, {}, {"skills": skills})
            skills[0]["baseLevel"] = 1
            with self.assertRaisesRegex(ValueError, "maxed melee"):
                adapter.exercise(None, {}, {"skills": skills})

    def test_status_rows_cover_the_entire_suite(self):
        spec = specification("quest")
        body = filled(issue_body(spec))
        validate_handoff(body, spec)
        missing = "\n".join(line for line in body.splitlines() if not line.startswith("| `work--finish`"))
        with self.assertRaisesRegex(ValueError, "Missing: work--finish"):
            validate_handoff(missing, spec)

    def test_init_and_issue_render_the_real_project_path_and_first_checkpoint(self):
        cli = ROOT / "control/bench/script-project/main.py"
        for kind in ("quest", "activity"):
            with self.subTest(kind=kind), TemporaryDirectory(prefix="project with spaces ", dir=ROOT) as folder:
                spec = specification(kind)
                spec.pop("itemFallbacks")
                spec["checkpoints"] = [spec["checkpoints"][-1]]
                project = bootstrap(spec, Path(folder))
                draft = (project / "ISSUE.md").read_text()
                readme = (project / "README.md").read_text()
                self.assertIn(HANDOFF, readme)
                self.assertIn("**Next assignment** Seed a disposable local account at `finish`", draft)
                self.assertIn("wire them to the adapter for `control/tasks/example.ts`", draft)
                self.assertIn("docs/agents/scoped-validation.md", readme)
                self.assertIn("docs/agents/lockstep.md", readme)
                self.assertIn("--lockstep --case clean", draft)
                self.assertIn("--lockstep --qualify-lockstep" if kind == "quest" else "fresh 400 ms campaign", draft)
                self.assertIn("Ready to finish", draft.split("## Stage and pair status")[0])
                rendered = subprocess.check_output([sys.executable, cli, "issue", project / "suite.json"], text=True)
                self.assertEqual(draft, rendered)
                replay = draft.split("```sh\n", 1)[1].split("\n```", 1)[0]
                self.assertIn(replay, readme)
                args = shlex.split(replay)
                self.assertEqual(args[0], "python3")
                listing = subprocess.check_output([sys.executable, *args[1:]], text=True, cwd=ROOT)
                self.assertIn("finish\tfinish", listing)
                path = project / "ISSUE.md"
                check = [sys.executable, cli, "check-handoff", path, "--suite", project / "suite.json"]
                rejected = subprocess.run(check, capture_output=True, text=True)
                self.assertNotEqual(rejected.returncode, 0)
                self.assertIn("Baseline", rejected.stderr)
                path.write_text(filled(draft))
                self.assertIn("structure verified", subprocess.check_output(check, text=True))

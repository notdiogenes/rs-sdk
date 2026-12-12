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
        "Last verified": "**Last verified** Manifest listed. Gameplay still pending.",
    }[match[1]], body, flags=re.M)


class HandoffTest(unittest.TestCase):
    def test_manual_and_both_generated_templates_require_the_same_opening(self):
        manual = (ROOT / ".github/ISSUE_TEMPLATE/script-project.md").read_text().split("---\n", 2)[2].strip()
        for body in [manual, issue_body(specification("quest")), issue_body(specification("activity"))]:
            self.assertTrue(body.startswith(HANDOFF + "\n"))
            opening, rest = body.split("## Script goal", 1)
            self.assertEqual(re.findall(r"^\*\*([^*]+)\*\*", opening, re.M), list(HANDOFF_FIELDS))
            self.assertIn("Validate the updated handoff with `check-handoff`", rest)
            self.assertIn("Verify structured audit logs", rest)
            with self.assertRaisesRegex(ValueError, "Baseline"):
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
                        body.replace(" list ", " plan <cohort> ", 1)):
            with self.subTest(first_line=invalid.splitlines()[0]), self.assertRaises(ValueError):
                validate_handoff(invalid)

    def test_init_and_issue_render_the_real_project_path_and_first_checkpoint(self):
        cli = ROOT / "control/bench/script-project/main.py"
        for kind in ("quest", "activity"):
            with self.subTest(kind=kind), TemporaryDirectory(prefix="project with spaces ") as folder:
                spec = specification(kind)
                spec.pop("itemFallbacks")
                spec["checkpoints"] = [spec["checkpoints"][-1]]
                project = bootstrap(spec, Path(folder))
                draft = (project / "ISSUE.md").read_text()
                readme = (project / "README.md").read_text()
                self.assertIn(HANDOFF, readme)
                self.assertIn("**Next assignment** Declare `dependencyScopes` for `finish`", draft)
                self.assertIn("wire its fixture and adapter for `control/tasks/example.ts`", draft)
                self.assertIn("docs/agents/scoped-validation.md", readme)
                self.assertIn("Ready to finish", draft.split("## Script goal")[0])
                rendered = subprocess.check_output([sys.executable, cli, "issue", project / "suite.json"], text=True)
                self.assertEqual(draft, rendered)
                replay = draft.split("```sh\n", 1)[1].split("\n```", 1)[0]
                self.assertIn(replay, readme)
                args = shlex.split(replay)
                self.assertEqual(args[0], "python3")
                listing = subprocess.check_output([sys.executable, *args[1:]], text=True, cwd=ROOT)
                self.assertIn("finish\tfinish", listing)
                path = project / "ISSUE.md"
                check = [sys.executable, cli, "check-handoff", path]
                rejected = subprocess.run(check, capture_output=True, text=True)
                self.assertNotEqual(rejected.returncode, 0)
                self.assertIn("Baseline", rejected.stderr)
                path.write_text(filled(draft))
                self.assertIn("structure verified", subprocess.check_output(check, text=True))

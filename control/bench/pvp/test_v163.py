"""Guards for the role split and matched-opening experiment."""

import unittest
import v163_bench as b
import v163_referee as ref
import v163_train as t
from v163_ablation import crossed


class JointTraining(unittest.TestCase):
    def setUp(self):
        self.rows = ref.read(b.OUT / "round-1.json.gz")
        self.parent = b.initial()

    def group(self, role):
        return [r for r in self.rows if r["cell"].startswith(role)]

    def test_both_heads_learn(self):
        for role in b.ROLES:
            model, stats = t.update(
                self.parent[role], self.group(role), b.schedule(1), role
            )
            self.assertGreater(stats["mixed"], 0)
            for component in ("attack", "motion"):
                self.assertNotEqual(model[component], b.PARENT[component])
            self.assertEqual(self.parent, b.initial())

    def test_escape_requires_survival_and_separation(self):
        r = dict(
            self.rows[0],
            dead=0,
            away=0,
            win=1,
            violations=0,
            premature=0,
            errors=0,
            timeout=0,
        )
        self.assertEqual(t.reward(r, "escape"), 0)
        self.assertEqual(t.reward(r, "pursuit"), 1)
        r.update(away=1, win=0)
        self.assertEqual(t.reward(r, "escape"), 1)
        self.assertEqual(t.reward(r, "pursuit"), 0)
        for k in ("timeout", "dead", "errors", "premature", "violations"):
            self.assertEqual(t.reward(dict(r, **{k: 1}), "escape"), 0)

    def test_no_update_for_equal_rewards(self):
        for role in b.ROLES:
            rows = self.group(role)
            for r in rows:
                r["timeout"] = 1
            model, stats = t.update(self.parent[role], rows, b.schedule(1), role)
            self.assertEqual(stats["mixed"], 0)
            self.assertEqual(model, self.parent[role])

    def test_rejects_wrong_attack(self):
        r = next(r for r in self.rows if r["samples"])
        r["samples"][0]["action"] = (r["samples"][0]["action"] + 1) % 5
        with self.assertRaisesRegex(ValueError, "Attack replay mismatch"):
            t.attack_gradient(b.PARENT["attack"], r)

    def test_rejects_mismatched_gear(self):
        rows = self.group("pursuit")
        rows[0]["kit"] = "changed"
        with self.assertRaisesRegex(ValueError, "Changed opening"):
            t.update(self.parent["pursuit"], rows, b.schedule(1), "pursuit")

    def test_crossover_changes_one_component(self):
        joint = ref.parity.read(b.OUT / "model.json")["roles"]
        for name, other in [("attack", "motion"), ("motion", "attack")]:
            mixed = crossed(joint, name)
            for role in b.ROLES:
                self.assertEqual(mixed[role][name], joint[role][name])
                self.assertEqual(mixed[role][other], b.PARENT[other])


class Referee(unittest.TestCase):
    def test_cannot_learn_during_evaluation(self):
        block = ref.DESIGN[0]
        data = ref.read(ref.path(block))
        data[0]["collect"] = True
        with self.assertRaisesRegex(ValueError, "Exploration"):
            ref.validate(block, data)

    def test_same_score_for_identical_outcomes(self):
        rows = ref.read(ref.path(ref.DESIGN[0]))
        for r in rows:
            r["win"] = 0
        for arm, result in ref.compare(rows).items():
            if arm != b.CANDIDATE:
                self.assertEqual(result["interval95"], [0, 0])


class FixtureLoading(unittest.TestCase):
    def test_early_calls_and_role_routing(self):
        import json
        from pathlib import Path
        import shutil
        import subprocess
        import tempfile

        if not shutil.which("bun"):
            self.skipTest("Needs local Bun")
        model = ref.parity.read(b.OUT / "model.json")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            b.stage(root, model)
            for path in (b.parity.LOCK / "mixed-fixture.ts", b.parity.DUEL):
                code = (root / path).read_text()
                start = code.index("function options(version,meta,own,watch)")
                end = code.index("\n}", start) + 2
                # The duel fixture calls options before reaching its declaration.
                js = """
                const picks=[];
                for(const [arm,escape,own] of [
                    ['v16.2',true,true],['v16.3',true,true],
                    ['v16.3',true,false],['v16.3',false,true]
                ]){
                    const o=options(arm,{escape,collect:false},own,{});
                    picks.push({attack:o.v16.weights,motion:o.motion.weights});
                }
                console.log(JSON.stringify(picks));
                """ + code[start:end]
                result = json.loads(subprocess.check_output(["bun", "-e", js]))
                self.assertEqual(
                    result,
                    [
                        b.initial()["escape"],
                        model["roles"]["escape"],
                        model["roles"]["pursuit"],
                        model["roles"]["pursuit"],
                    ],
                )

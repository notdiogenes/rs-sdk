import unittest
import subprocess
import shutil
import tempfile
from pathlib import Path

import v164_recheck as check
from v164_recheck import b, learn, read


class RecoveryTests(unittest.TestCase):
    def test_route_permissions(self):
        if not shutil.which("bun"):
            self.skipTest("Bun required")
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            learn.stage(root, dict(pool=[learn.BASE]))
            js = """
            import assert from 'node:assert/strict';
            import {recovery} from './recovery.ts';
            const map={sight:()=>false},stats={routes:0};
            const setup=(wait=2)=>recovery({map,opponent:7},{wait,stats});
            const v={authorized:true,foe:{index:7,distance:3},x:3107,z:3689,foeX:3110,foeZ:3689,rules:{}};
            const draft={primary:{attack:7},extras:[{equip:1383,slot:0},{pray:1}]};
            const choose=setup();
            assert.equal(choose(v,draft,false),undefined);
            assert.deepEqual(choose(v,draft,false),{primary:{walk:[3110,3689]},extras:[{pray:1}]});
            for(const change of [{armed:true},{authorized:false},{dead:true},{rules:{noMovement:true}},
                  {foe:{index:8,distance:3}},{foeZ:3519},{foeZ:3759}]){
                assert.equal(setup(1)({...v,...change},draft,false),undefined);
            }
            assert.equal(setup(1)(v,draft,true),undefined);
            assert.equal(setup(0)(v,draft,false),undefined);
            for(const primary of [null,{eat:0},{walk:[3108,3689]},{attack:8},{cast:7,component:1582}]){
                assert.equal(setup(1)(v,{...draft,primary},false),undefined);
            }
            assert.equal(setup(1)(v,{...draft,extras:[{eat:0}]},false),undefined);
            assert.equal(choose(v,draft,false),undefined);
            assert.equal(choose({...v,foeX:3111},draft,false),undefined);
            map.sight=()=>true;
            assert.equal(choose(v,draft,false),undefined);
            map.sight=()=>false;
            assert.equal(choose(v,draft,false),undefined);
            assert.equal(stats.routes,1);
            """
            for source in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
                subprocess.run(["bun", "-e", js], cwd=source, check=True)

    def test_frozen_action_parity(self):
        block = check.NORMAL[0]
        rows = read(check.path(block))
        rows[0]["actions"] += 1
        with self.assertRaisesRegex(ValueError, "Frozen role"):
            check.validate(block, rows)

    def test_mismatched_kit(self):
        block = check.NORMAL[0]
        rows = read(check.path(block))
        rows[0]["kit"] = "changed"
        with self.assertRaisesRegex(ValueError, "loadout mismatch"):
            check.validate(block, rows)

    def test_seed_partition(self):
        self.assertEqual(len(check.seeds(check.DESIGN)), 312)
        self.assertEqual(len(check.STAFF), 24)
        self.assertFalse(
            check.seeds(check.DESIGN)
            & check.seeds(check.past.DESIGN + learn.DEV + learn.SEARCH)
        )

    def test_both_seats_at_western_edge(self):
        block = check.NORMAL[7]
        rows = read(check.path(block))
        check.validate(block, rows)
        edge = [r for r in rows if r["seed"] == 3790013007 and r["cell"] == "pursuit30"]
        self.assertEqual(len(edge), 8)
        self.assertFalse(any(r["timeout"] for r in edge))

    def test_separate_routing_comparison(self):
        import v164_routing as routing

        self.assertFalse(check.seeds(routing.DESIGN) & check.seeds(check.DESIGN))
        self.assertEqual(len(check.seeds(routing.DESIGN)), 232)
        selection = b.parity.read(learn.OUT / "selection.json")
        self.assertEqual(
            selection["search"]["ranked"][0]["policy"],
            b.parity.digest(dict(learn.BASE, wait=2)),
        )

    def test_paired_change_and_timeout(self):
        block = check.NORMAL[7]
        rows = [row for row in read(check.path(block)) if row["cell"] == "pursuit30"]
        for r in rows:
            r.update(win=1, timeout=int(r["trial"] == 0))
        result = check.compare(rows[::-1])
        self.assertEqual(result["timeout"]["interval975"], [-1, -1])
        self.assertEqual(result["success"]["interval975"], [1, 1])
        rows[0]["opening"] = ["changed"]
        with self.assertRaisesRegex(ValueError, "Unmatched"):
            check.compare(rows)

    def test_staff_spellbook_and_record(self):
        for block in check.PROBE:
            rows = read(check.path(block))
            check.validate(block, rows)
            self.assertTrue(
                all(r["loadout"] == "water-staff" and not r["entangle"] for r in rows)
            )
            for r in rows:
                if r["cell"].startswith("pursuit") or r["panel"] == "duel":
                    self.assertGreater(r["snare"], 0)

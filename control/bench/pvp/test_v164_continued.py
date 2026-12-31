import unittest
import tempfile
import subprocess
import shutil
from pathlib import Path
import v164_continue as train
import v164_confirm as referee
from v164_continue import b


class Window(unittest.TestCase):
    def test_action_constraints(self):
        if not shutil.which("bun"):
            self.skipTest("Bun required")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            train.stage(root, dict(pool=train.PARENTS))
            js = """
            import assert from 'node:assert/strict';
            import {windowPolicy} from './window.ts';
            const worn=Array(14).fill(-1); worn[3]=1305;
            const v={x:3107,z:3753,foeX:3110,foeZ:3753,hp:99,maxHp:99,food:[],
             pack:[],worn,weapon:1305,rules:{},authorized:true,foe:{index:23,distance:3},
             ancient:false,overhead:0,canWear:()=>true,magic:99,levels:[99,99,99,99,99,70,99]};
            const w=Array(96).fill(0), count=Array(7).fill(0);
            const map={walk:()=>true,sight:()=>true};
            const decide=windowPolicy({map,opponent:23},{w,count});
            const idle={primary:null,extras:[]};
            assert.equal(decide(v,idle,2,false),idle);
            w[64]=2;
            assert.deepEqual(decide(v,idle,2,false).primary.walk,[3110,3753]);
            assert.equal(decide(v,idle,2,true),idle);
            map.walk=()=>false;
            assert.equal(decide(v,idle,2,false),idle);
            map.walk=()=>true;
            for(const patch of [{armed:true},{authorized:false},{dead:true},{foeZ:3759},
              {foe:{index:55,distance:3}},{rules:{noMovement:true}}]){
                assert.equal(decide({...v,...patch},idle,2,false),idle);
            }
            for(const primary of [{eat:0},{attack:23},{cast:23,component:1582}]){
                const action={primary,extras:[]};
                assert.equal(decide(v,action,2,false),action);
            }
            w[0]=3;
            assert.deepEqual(decide(v,idle,2,false).primary,{attack:23});
            assert.equal(decide({...v,rules:{noMovement:true}},idle,2,false),idle);
            """
            for source in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
                subprocess.run(["bun", "-e", js], cwd=source, check=True)

    def test_control_is_unchanged(self):
        rows = train.read(train.OUT / "round-1.json.gz")
        for i in range(8):
            g = [r for r in rows if r["trial"] == i]
            self.assertEqual(len(g), 32)
            self.assertEqual(any(any(r["decisions"]) for r in g), i >= 4)

    def test_seed_partition(self):
        seen = set(referee.seeds(referee.DESIGN))
        self.assertEqual(len(seen), 256)
        for blocks in [train.DEV, *[train.schedule(i) for i in range(1, 9)]]:
            cases = referee.seeds(blocks)
            self.assertFalse(seen & cases)
            seen.update(cases)

    def test_no_credit_for_timeout(self):
        row = dict(
            timeout=1, win=1, cell="pursuit30", violations=0, errors=0, premature=0
        )
        self.assertEqual(referee.ref.score(row), 0)

    def test_unmatched_opening(self):
        block = referee.DESIGN[0]
        rows = referee.read(referee.path(block))
        rows[0]["opening"] = ["changed"]
        with self.assertRaisesRegex(ValueError, "Changed opening"):
            referee.validate(block, rows)
        with self.assertRaisesRegex(ValueError, "Unmatched pair"):
            referee.compare(rows)

    def test_tie_has_zero_lower_bound(self):
        rows = referee.read(referee.path(referee.DESIGN[0]))
        for row in rows:
            row["win"] = row["score"] = 0
        results = referee.compare(rows)
        for name in referee.NAMES[:-1]:
            self.assertEqual(results[name]["interval975"], [0, 0])

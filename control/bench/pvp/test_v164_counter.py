from copy import deepcopy
from pathlib import Path
import shutil, subprocess, tempfile, unittest
from unittest.mock import patch
import v164_counter as train
import v164_counter_referee as judge
from v164_counter import BASE, b, OUT, read


class Counterfactual(unittest.TestCase):
    def test_prefix_and_outcomes(self):
        rows = read(OUT / "smoke.json.gz")
        original = train.pairs(rows)
        self.assertEqual(len(original), 20)
        mutated = deepcopy(rows)
        next(r for r in mutated if r.get("fork"))["fork"]["prefix"] += 1
        with self.assertRaisesRegex(ValueError, "Diverged"):
            train.pairs(mutated)
        swapped = train.pairs([dict(r, trial=1 - r["trial"]) for r in rows])
        self.assertEqual([y for f, y in swapped], [-y for f, y in original])
        import numpy as np

        w = lambda a: np.array(train.fit(a, 5, 1)["cf"]["w"])
        np.testing.assert_allclose(w(original), -w(swapped))
        np.testing.assert_allclose(w([(f, 0) for f, _ in original]), 0)

    def test_fresh(self):
        with patch.object(judge, "DESIGN", judge.DESIGN + train.blocks(3860100000, 64)):
            with self.assertRaisesRegex(ValueError, "Repeated evaluation seed"):
                judge.partition()

    @unittest.skipUnless(shutil.which("bun"), "Bun required")
    def test_legal_choices(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with judge.context():
                judge.observer.stage(root, dict(pool=[BASE]))
            js = """
            import assert from "node:assert/strict";
            import {options} from "./options.ts";
            const w=Array(165).fill(0);
            const policy={w},metrics={opportunities:0,revised:0};
            const config={map:{sight:()=>true},opponent:23};
            const choose=options({policy,metrics},config);
            const worn=Array(14).fill(-1);worn[3]=4151;
            const v={worn,weapon:4151,pack:[[0,1305,1]],rules:{},authorized:true,
                foe:{index:23,distance:1,maxHp:99,hp:99},overhead:0,canWear:()=>true,
                magic:99,ancient:false,hp:99,maxHp:99,energy:100,food:[]};
            const a={primary:{attack:23},extras:[]};
            assert.equal(choose(0,v,a),a);
            w[9]=10;
            assert.deepEqual(choose(1,v,a).extras,[{equip:1305,slot:0}]);
            for(const patch of [{armed:true},{authorized:false},{dead:true},{rules:{noEquipment:true}},{canWear:()=>false}]){
                assert.equal(choose(2,{...v,...patch},a),a);
            }
            const other={...v,worn:worn.slice(),weapon:1305,pack:[[0,4151,1]]};
            other.worn[3]=1305;
            w[9]=-10;
            assert.deepEqual(choose(3,other,a).extras,[{equip:4151,slot:0}]);
            w[9]=0;w[7]=1;
            assert.deepEqual(choose(4,other,a).extras,[{special:true,cleave:true}]);
            assert.equal(choose(5,{...other,rules:{noSpecial:true}},a),a);
            assert.equal(metrics.fork,undefined);
            """
            subprocess.run(["bun", "-e", js], cwd=root / b.parity.LOCK, check=True)

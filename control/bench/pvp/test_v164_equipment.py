import unittest, subprocess, tempfile, shutil
from pathlib import Path
import v164_equipment as train
import v164_equipment_referee as referee
from v164_equipment import b


class Equipment(unittest.TestCase):
    @unittest.skipUnless(shutil.which("bun"), "Bun required")
    def test_actions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            referee.stage(root, dict(pool=[train.BASE]))
            js = """
            import assert from 'node:assert/strict';
            import {choice} from './choice.ts';
            const weights=Array(84).fill(0);
            const metrics={opportunities:0,revised:0,prep:0,alternatives:0};
            const {select,gain}=choice({weights,metrics});
            const a={primary:{attack:23},extras:[]};
            function frame(held,other){
              const worn=Array(14).fill(-1);worn[3]=held;
              return {worn,weapon:held,pack:[[0,other,1]],rules:{},authorized:true,
                foe:{index:23,distance:1,maxHp:99,hp:99},overhead:0,canWear:()=>true,
                magic:99,ancient:false,hp:99,maxHp:99,energy:100,food:[]};
            }
            const whip=frame(4151,1305),sword=frame(1305,4151);
            assert.equal(select(whip,a,0),a);
            weights[24]=10;
            assert.deepEqual(select(whip,a,0).extras,[{equip:1305,slot:0}]);
            for(const patch of [{armed:true},{authorized:false},{dead:true},{rules:{noEquipment:true}},{canWear:()=>false}]){
              assert.equal(select({...whip,...patch},a,0),a);
            }
            const idle={primary:null,extras:[]};
            assert.equal(select(whip,idle,0),idle);
            assert.deepEqual(select(whip,idle,2).extras,[{equip:1305,slot:0}]);
            assert.equal(metrics.prep,1);
            weights[24]=-10;
            assert.deepEqual(select(sword,a,0).extras,[{equip:4151,slot:0}]);
            weights[24]=0;
            weights[27]=3;
            assert.deepEqual(select(sword,a,0).extras,[{special:true,cleave:true}]);
            for(const patch of [{energy:24},{rules:{noSpecial:true}}]){
              assert.equal(select({...sword,...patch},a,0),a);
            }
            weights[40+11]=1;
            assert.ok(gain(whip,1127,-1,'melee',0,4151,4)>0);
            """
            subprocess.run(["bun", "-e", js], cwd=root / b.parity.LOCK, check=True)

    def test_openings_and_frozen_roles(self):
        for block in [referee.MATCH[0], referee.FROZEN[0], referee.DIRECT[0]]:
            rows = train.read(referee.path(block))
            referee.validate(block, rows)
            with self.assertRaises(ValueError):
                referee.validate(block, rows[:-1])
            with self.assertRaises(ValueError):
                referee.validate(block, [dict(rows[0], opening="changed"), *rows[1:]])
            if block in referee.FROZEN:
                with self.assertRaisesRegex(ValueError, "Frozen role changed"):
                    referee.validate(block, [dict(rows[0], damage=-1), *rows[1:]])

    def test_direct_duel_counters(self):
        block = referee.DIRECT[-1]
        rows = train.read(referee.path(block))
        referee.validate(block, rows)
        self.assertTrue(
            any(r["opportunities"] for r in rows if r["arm"] == b.CANDIDATE)
        )
        next(r for r in rows if r["arm"] == train.RIVAL)["opportunities"] = 1
        with self.assertRaisesRegex(ValueError, "Learner leaked"):
            referee.validate(block, rows)

    def test_no_bump_on_tie_or_regression(self):
        keys = "combat duel arena wilderness competing native unseen reconstructed direct".split()
        stats = {
            k: dict(
                success=dict(interval975=[0.01, 0.1], delta=0.05), timeout=dict(delta=0)
            )
            for k in keys
        }
        self.assertTrue(all(referee.gate(stats).values()))
        stats["direct"]["success"]["delta"] = 0
        stats["wilderness"]["success"]["delta"] = -0.01
        stats["duel"]["success"]["interval975"][0] = 0
        checks = referee.gate(stats)
        self.assertEqual(
            {k for k in checks if not checks[k]}, {"headToHead", "noVenueLoss", "duel"}
        )

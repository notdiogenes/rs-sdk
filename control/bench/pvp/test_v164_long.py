import unittest, shutil, tempfile, subprocess
from pathlib import Path
from unittest.mock import patch
import v164_long as train
import v164_long_referee as referee


class LongComparison(unittest.TestCase):
    def test_disjoint(self):
        referee.partition()
        with patch.object(referee, "DESIGN", referee.DESIGN + train.DEV):
            with self.assertRaisesRegex(ValueError, "Overlapping seeds"):
                referee.partition()

    def test_symmetric_exploration(self):
        import numpy as np

        pool = train.population(1, train.initial())
        self.assertEqual(pool[0], train.BASE)
        for i in (2, 4):
            np.testing.assert_allclose(
                np.add(pool[i]["gear"], pool[i + 1]["gear"]),
                np.multiply(pool[1]["gear"], 2),
                atol=1e-7,
            )

    @unittest.skipUnless(shutil.which("bun"), "Bun required")
    def test_observed_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            train.stage(root, dict(pool=[train.BASE, train.initial()]))
            js = """
            import assert from 'node:assert/strict';
            import {choice} from './choice.ts';
            const weights=Array(92).fill(0);
            const metrics={opportunities:0,revised:0,prep:0,alternatives:0};
            const {select}=choice({weights,metrics});
            const attack={primary:{attack:23},extras:[]};
            function frame(held,other){
              const worn=Array(14).fill(-1);worn[3]=held;
              return {worn,weapon:held,pack:[[0,other,1]],rules:{},authorized:true,
                foe:{index:23,distance:1,maxHp:99,hp:99},overhead:0,canWear:()=>true,
                magic:99,ancient:false,hp:99,maxHp:99,energy:100,food:[]};
            }
            const whip=frame(4151,1305),sword=frame(1305,4151);
            weights[85]=1;
            assert.equal(select(whip,attack,0,0),attack);
            assert.equal(select(sword,attack,0,1).extras[0].equip,4151);
            assert.equal(select(whip,attack,0,2).extras[0].equip,1305);
            weights[85]=-1;
            assert.equal(select(whip,attack,0,3),attack);
            weights[84]=-2;
            assert.equal(select(whip,attack,0,6).extras[0].equip,1305);
            weights[84]=2;
            assert.equal(select(whip,attack,0,7),attack);
            """
            subprocess.run(
                ["bun", "-e", js], cwd=root / train.b.parity.LOCK, check=True
            )

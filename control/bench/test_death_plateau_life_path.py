"""Checks for exact kit and life accounting in the path-loss fixture."""
import copy
import importlib.util
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'script-project'))
sys.path.insert(0, str(HERE))
import suite
from main import verify_outcome

PROJECT = HERE / 'projects/death-plateau/life-path'
module = importlib.util.spec_from_file_location('plateau_life_path', PROJECT / 'adapter.py')
life = importlib.util.module_from_spec(module)
module.loader.exec_module(life)


class PlateauLifePathTests(unittest.TestCase):
    def setUp(self):
        self.case, = suite.plan(suite.load_suite(PROJECT / 'suite.json'), 'path', 228,
                                only='bank-kit-death-twice')
        self.config = life.seed_config(self.case)
        self.rows = [dict(name='plateau-path-kit', tick=10 + i * 100, lifeId=i, hp=99,
                          isDead=False, points=0, journal='in-progress', equipment=[],
                          inventory=copy.deepcopy(self.config['inventory'])) for i in range(3)]
        inventory = [[i['id'], i['count']] for i in self.config['inventory']]
        self.proof = dict(deaths=[dict(inventory=inventory, equipment=[])] * 2,
                          recovery=[dict(before=dict(life=i, tick=20 + i * 100),
                                         resumed=dict(life=i+1, tick=30 + i * 100)) for i in range(2)])

    def test_only_ordinary_goods_replaced(self):
        self.assertEqual(life.dt.counts(self.config['inventory']), life.KIT)
        self.assertEqual(life.dt.counts(self.config['bank']), {i: 2 * n for i, n in life.KIT.items()})
        self.assertEqual(self.config['varps'], {314: 10, 315: 1, 316: 51200})
        self.assertEqual(self.case['supplyTarget'], {'id': 333, 'count': 10, 'source': 'bank'})

    def test_three_lives_exact_kit(self):
        self.assertEqual(life.verify_kits(self.rows, self.proof), self.rows)
        for key, value in [('tick', 30), ('lifeId', 0), ('hp', 0), ('points', 1),
                           ('inventory', self.rows[1]['inventory'][:-1])]:
            with self.subTest(key=key):
                broken = copy.deepcopy(self.rows)
                # The equal-resume tick is legal, but prior tick is not.
                broken[1][key] = 29 if key == 'tick' else value
                with self.assertRaises(ValueError):
                    life.verify_kits(broken, self.proof)
        broken = copy.deepcopy(self.proof)
        broken['deaths'][0]['inventory'] = broken['deaths'][0]['inventory'][:-1]
        with self.assertRaises(ValueError):
            life.verify_kits(self.rows, broken)

    def test_source_tick_and_exact_per_life_bank_batch(self):
        rows = []
        for i in range(2):
            for j, (slot, amount) in enumerate([(0,3510),(1,1),(3,10),(2,10)]):
                rows.append(dict(name='bankWithdraw', outcome='dispatched',
                                 parameters=dict(slot=slot,amount=amount), before=dict(tick=50+100*i+j)))
        stock = life.dt.counts(self.config['bank'])
        proof = life.bank_sources(rows, self.rows, self.proof, stock)
        self.assertEqual(proof['tick'], 210)
        self.assertEqual(len(proof['withdrawals']), 2)
        # Test the actual runner contract on source evidence, not just a mocked result.
        result = dict(outcome='pass', checks={k: True for k in self.case['checks']},
                      faults={'I02':proof,'C01':self.proof}, handoffs=[dict(step='path',tick=300,evidence=True)])
        result['checks'].update({'source-bank':proof,'required-items':dict(id=333,count=10)})
        verify_outcome(result,self.case)
        bad = copy.deepcopy(result)
        del bad['checks']['source-bank']['tick']
        with self.assertRaises(ValueError):
            verify_outcome(bad,self.case)
        rows[-1]['parameters']['amount'] = 9
        with self.assertRaises(ValueError):
            life.bank_sources(rows,self.rows,self.proof,stock)


if __name__ == '__main__':
    unittest.main()

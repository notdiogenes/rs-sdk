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


if __name__ == '__main__':
    unittest.main()

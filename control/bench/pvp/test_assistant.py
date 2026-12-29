import json
import unittest

import assistant_referee as ref


class AssistantTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads((ref.BASE/'policies.json').read_text())
        cls.data = ref.receipts('starts.csv.gz')

    def test_rights_and_coverage(self):
        for panel,spec,arms,interrupt,_ in ref.benchmark(self.model):
            batch = [x for x in self.data if x['panel']==panel]
            ref.verify_schedule(batch,spec,arms,panel)
            self.assertEqual({x['cell'] for x in batch},set(ref.CELLS))
            self.assertEqual({x['kit'] for x in batch},set(ref.KITS))
            if interrupt:
                self.assertEqual({x['at'] for x in batch},{0,3,8,15})
                self.assertTrue(any(x['interrupted'] for x in batch))
        self.assertEqual(set(ref.KITS),set(ref.GROUP))
        before = {x['seed'] for x in ref.receipts('development.csv.gz')}
        self.assertFalse(before.intersection(r['seed'] for r in self.data))

    def test_refuse_incomplete_and_near_miss_ledgers(self):
        panel,spec,arms,_,_=next(ref.benchmark(self.model))
        data=[r for r in self.data if r['panel']==panel]
        for col in ('first','firstSwing','skull','post','stock','food','seed','orders'):
            with self.subTest(col=col),self.assertRaises(ValueError):
                ref.verify_schedule([dict(data[0],**{col:data[0][col]+1}),*data[1:]],spec,arms,panel)
        with self.assertRaises(ValueError):
            ref.verify_schedule(data[:-1],spec,arms,panel)

    def test_active_magic_and_missing_supplies(self):
        for kit,col in [('wave','outWave'),('blitz','outBlitz'),('ranged','outRanged')]:
            cases=[x for x in self.data if x['arm']=='assistant' and x['kit']==kit]
            self.assertTrue(sum(r[col] for r in cases)>0)
        self.assertFalse(any(r['outMagic'] for r in self.data if r['kit']=='dry'))
        self.assertFalse(any(r['orders'] for r in self.data if r['arm']=='native'))
        self.assertFalse(any(r['changes'] or r['steps'] for r in self.data))

    def test_rebuild(self):
        self.assertEqual(ref.verify()['starts'],len(self.data))


if __name__=='__main__':
    unittest.main()

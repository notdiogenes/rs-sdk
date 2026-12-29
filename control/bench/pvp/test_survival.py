import unittest

import survival_referee as study


class SurvivalTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = study.selected()
        cls.cases = list(study.panels(cls.models))

    def test_qualified_and_unchanged_cells(self):
        for panel, spec, arms, _, kits in self.cases:
            data = study.ref.receipts(study.BASE/(panel+'.csv.gz'))
            study.check(data, panel, spec, arms, kits)
            for arm in ('previous', 'assistant'):
                self.assertFalse(any(r['steps'] for r in data if r['arm']==arm
                                     and (arm=='previous' or r['cell'].startswith('deathmatch'))))
            if panel == 'stop':
                self.assertTrue(any(r['steps'] and r['interrupted'] for r in data))
                self.assertEqual({r['at'] for r in data}, {0, 3, 8, 15})
            else:
                for a, b in zip(data[::2], data[1::2], strict=True):
                    if panel == 'stocked' or a['cell'].startswith('deathmatch'):
                        self.assertEqual(dict(a, arm='assistant'), b)

    def test_missing_or_invalid_receipt_fails(self):
        panel, spec, arms, _, kits = self.cases[0]
        data = study.ref.receipts(study.BASE/(panel+'.csv.gz'))
        for field in ('first', 'skull', 'post', 'startZ', 'endZ', 'breakaway',
                      'exit', 'seed', 'orders', 'stock', 'moved'):
            with self.subTest(field=field), self.assertRaises(ValueError):
                bad = dict(data[0], **{field: data[0][field]+1})
                study.check([bad, *data[1:]], panel, spec, arms, kits)
        with self.assertRaises(ValueError):
            study.check(data[:-1], panel, spec, arms, kits)

    def test_unresolved_starts_do_not_earn_survival(self):
        data = study.ref.receipts(study.BASE/'development.csv.gz')
        timeouts = [r for r in data if r['result']=='timeout']
        self.assertTrue(timeouts)
        score = study.scores(timeouts)
        self.assertEqual((score['survivalPct'], score['score'], score['breaks'], score['exit']), (0, 0, 0, 0))

    def test_rebuild(self):
        results = study.verify()
        self.assertEqual(results['heldOut']['timeouts'], 0)
        self.assertEqual(results['heldOut']['seeds'], sum(n for _, spec, *_ in self.cases for _, _, n in spec))


if __name__ == '__main__':
    unittest.main()

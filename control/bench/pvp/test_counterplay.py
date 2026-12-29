"""Check paired seats, isolation, and actual activation from archived starts."""
import unittest

import counterplay as study
import counterplay_report as report


class CounterplayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = report.read(study.BASE)
        cls.scores = {(r['panel'],r['cell'],r['arm']):r for r in report.group_rows(cls.rows)}

    def test_design(self):
        seeds = set()
        for panel,cell,block,first,n in study.cases():
            self.assertFalse(seeds.intersection(range(first,first+n)))
            seeds.update(range(first,first+n))
            games,nets = study.schedule(panel,cell,first,1)
            for g in games:
                self.assertEqual(g['safety'],50)
                own,foe = g['gear'][::1-2*g['side']]
                if panel == 'south':
                    # Standard breakaway runners use the non-field tribrid kit.
                    self.assertNotIn('field',foe)
                    self.assertEqual(own,dict(foe,field=True))
                else:
                    self.assertEqual(own,foe)
                self.assertEqual(g['candidate'],g['encounter']['technique'])
                if panel in ('duel','timing','retreat'):
                    self.assertEqual(g['mobile'][0],g['mobile'][1])
                    self.assertEqual(nets['pursuit'],nets[g['candidate']])
                    self.assertEqual(g['agents'][1-g['side']], 'pursuit')
        self.assertEqual(len(seeds),1288)

    def test_pairing(self):
        report.validate(self.rows)
        with self.assertRaisesRegex(ValueError,'Unpaired'):
            report.validate([dict(self.rows[0], side=1),*self.rows[1:]])

    def test_coverage(self):
        for method in study.METHODS:
            self.assertGreater(self.scores['duel','escape30',method]['changedStarts'],0)
        for mode in study.MODES:
            cell = mode+'30'
            self.assertGreater(self.scores['duel',cell,'conceal']['concealed'],0)
            self.assertGreater(self.scores['timing',cell,'commit']['magicCycles'],0)
            self.assertGreater(self.scores['duel',cell,'spear']['shoves'],0)
            self.assertGreater(self.scores['recovery',cell,'recover']['stunned'],0)
            self.assertGreater(self.scores['stairs',cell,'route']['hunterMoves'],0)
            self.assertEqual(self.scores['stairs',cell,'control']['hunterMoves'],0)

    def test_no_trigger_equals_control(self):
        control = {}
        for r in self.rows:
            if r['panel'] != 'duel':
                continue
            key = r['cell'], r['seed'], r['side']
            if r['arm']=='control':
                control[key] = r
            elif not r['changes']:
                self.assertEqual(dict(r,arm='control'),control[key])

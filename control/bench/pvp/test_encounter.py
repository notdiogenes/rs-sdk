"""Validate paired evidence and the separation between duel and stress scores."""
import unittest

import encounter as testbed
import encounter_report as report


class EncounterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = report.read(testbed.BASE)
        cls.scores = {(r['panel'], r['cell'], r['arm']): r for r in report.summarize(cls.rows)}

    def test_schedule_and_dormant_follow(self):
        report.validate(self.rows)
        broken = [dict(self.rows[0], side=1)] + self.rows[1:]
        with self.assertRaisesRegex(ValueError, 'Unpaired'):
            report.validate(broken)

    def test_frozen_opponent_and_seats(self):
        for cell in testbed.CELLS:
            games, nets = testbed.schedule('duel', cell, 77, 1)
            self.assertEqual(len(games), 2*len(testbed.NORMAL))
            self.assertEqual(nets['pursuit'], nets['control'])
            for g in games:
                self.assertEqual(g['mobile'][0], g['mobile'][1])
                self.assertEqual(g['gear'][0], g['gear'][1])
                self.assertEqual(g['safety'], 50)
                self.assertEqual(g['agents'][1-g['side']], 'pursuit')
                self.assertEqual(g['encounter']['technique'], g['candidate'])

    def test_stair_outcomes(self):
        for cell in testbed.CELLS:
            for arm in ('control', 'follow'):
                r = self.scores['stairs', cell, arm]
                self.assertEqual(r['starts'], r['requested'])
                self.assertEqual(r['starts'], r['wins']+r['deaths']+r['logouts'])
                self.assertEqual(r['hunterMoves'] > 0, arm == 'follow')
                self.assertEqual(r['stairStarts'], r['starts'])
                self.assertGreater(r['stairMoves'], r['starts']*2)
                self.assertLessEqual(r['seenAgain'], r['lostSight'])
                self.assertTrue(all(not s['accepted'] for s in self.rows if s['panel'] != 'stairs'))

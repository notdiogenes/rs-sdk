"""Reproduce the release gates and both stages of the trigger experiment."""
import csv
import json
import unittest

import interceptor_v10 as trial
from arena import FLEET_OPPONENTS, fleet_match, round_policy


class InterceptorTest(unittest.TestCase):
    def test_failure_and_diagnostic(self):
        self.assertFalse(trial.report())
        first, revised = trial.diagnose()
        original = trial.common.read(trial.BASE)
        diagnostic = trial.common.read(trial.BASE, 'diagnostic.csv.gz')
        self.assertEqual([dict(row, arm='first') for row in original
                          if (row['panel'], row['cell'], row['arm']) == ('field', 'escape30', 'interceptor')],
                         [row for row in diagnostic if row['arm']=='first'])
        self.assertLess(revised['lost'], first['lost'])
        self.assertGreater(revised['score'], first['score'])

    def test_confirmation(self):
        self.assertTrue(trial.report(final=True))
        receipts = trial.verify_replay(trial.FINAL/'replay.json')
        self.assertEqual(len(receipts), 6)
        self.assertEqual(json.loads(trial.RELEASE.read_text()), trial.revision(trial.freeze())['interceptor'])

    def test_safety_margin_and_direct_majority(self):
        with (trial.FINAL/'scores.csv').open() as src:
            numeric = [{'panel': r['panel'], 'cell': r['cell'], 'arm': r['arm'],
                        **{k: float(r[k]) for k in ('dps','score','starts','wins','timeout','rivalExits')}}
                       for r in csv.DictReader(src)]
        for r in numeric:
            if r['cell'] == 'escape22' and r['arm'] == 'interceptor':
                if r['panel'] == 'direct':
                    r['wins'] = r['starts']/2
                if r['panel'] == 'field':
                    r.update(score=0, dps=trial.go.TARGET)
                if r['panel'] == 'south':
                    r['rivalExits'] = r['starts']
                if r['panel'] == 'plate':
                    r['timeout'] = 1
        self.assertFalse(any(trial.qualify(numeric)['escape22'].values()))

    def test_scheduled_candidate_is_fleet_policy(self):
        models = trial.revision(trial.freeze())
        self.assertEqual(FLEET_OPPONENTS['interceptor'], 'Tribrid v10 · Interceptor')
        for cell in trial.go.CELLS:
            dm, mid = cell.startswith('deathmatch'), cell.endswith('22')
            gear, bot = fleet_match('interceptor', 50, True, dm, mid)
            other, parent = fleet_match('adaptive', 50, True, dm, mid)
            self.assertEqual(gear, other)
            self.assertEqual(bot['generation'], 10)
            self.assertEqual(parent['generation'], 9)
            games, networks = trial.ix.schedule('direct', cell, 100, 1, models)
            for g in games:
                if g['candidate'] != 'interceptor':
                    continue
                for i, actor in ((g['side'], bot), (1-g['side'], parent)):
                    self.assertEqual(g['safety'], 50)
                    key = 'successor' if i==g['side'] else 'rivalPolicy'
                    plan = dict(g['mobile'][i], network=networks[g['agents'][i]], adaptive=g['encounter'][key])
                    self.assertEqual(round_policy(actor['policy'], dm), plan)
                    self.assertEqual(g['gear'][i], dict(trial.ix.GOONDELF, deep=True,
                                                        deathmatch=dm, studyLevel=22 if mid else 30))
        for safety, deep in ((0, True), (100, True), (50, False)):
            with self.assertRaises(ValueError):
                fleet_match('interceptor', safety, deep)

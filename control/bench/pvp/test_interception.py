"""Check the same opponent, settings and measurement in every paired start."""
import unittest

import interception as study
from arena import fleet_match, round_policy


class InterceptionTest(unittest.TestCase):
    def test_goondelf_on_both_seats_and_unchanged_adaptive_rival(self):
        for panel, cell, block, seed, _ in study.cases():
            if block:
                continue
            models = study.policies()
            games, networks = study.schedule(panel, cell, seed, 1, models)
            dm, level = cell.startswith('deathmatch'), int(cell[-2:])
            kit = dict(study.GOONDELF, studyLevel=level, deathmatch=dm, deep=True)
            self.assertEqual({g['side'] for g in games}, {0, 1})
            self.assertEqual({g['candidate'] for g in games}, set(study.ARMS))
            self.assertEqual(len(games), 8 if panel == 'direct' else 72)
            if panel == 'direct':
                _, bot = fleet_match('adaptive', 50, True, dm, mid=level == 22)
                expected = round_policy(bot['policy'], dm)
                expected_model = expected.pop('adaptive')
            for game in games:
                i = game['side']
                spec = game['encounter']
                self.assertEqual(game['safety'], 50)
                self.assertEqual(game['gear'][i], kit)
                if panel in ('field', 'direct', 'south'):
                    self.assertEqual(game['gear'][1-i], kit)
                if panel == 'plate':
                    worn = game['gear'][1-i]['worn']
                    self.assertEqual((worn['4'], worn['7']), (3140, 4087))
                if panel == 'direct':
                    self.assertEqual(spec['rivalPolicy'], expected_model)
                    for plan, name in zip(game['mobile'], game['agents'], strict=True):
                        self.assertEqual(dict(plan, network=networks[name]), expected)
                else:
                    self.assertNotIn('rivalPolicy', spec)
                self.assertEqual('breakaway' in game, panel == 'south')
                self.assertEqual(spec['successor'], models[game['candidate']])

    def test_only_selected_differences(self):
        arms = study.policies()
        self.assertEqual(arms['adaptive'], study.V9)
        self.assertEqual(arms['pressure'], study.model(closeGuard=True, guardTicks=5))
        selected = arms['intercept']['pressure']['intercept']
        self.assertEqual(selected, dict(lead=0, prepare=0, strike='never', reserve=False))
        self.assertEqual(arms['combined'], study.model(closeGuard=True, guardTicks=5, intercept=selected))

    def test_held_out_scorecards(self):
        study.report()

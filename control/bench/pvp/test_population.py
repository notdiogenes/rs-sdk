"""End-to-end checks of the paired self-play league."""
import json
import unittest
from collections import Counter

import population as league
import population_parent as parent
from hybrid_report import key


class PopulationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.state = json.loads(league.MODEL.read_text())

    def test_no_leakage_and_paired_mixture(self):
        seen = set()
        history = dict(red=[], blue=[])
        for name in league.TRAIN:
            role = 'red' if name.startswith('red') else 'blue'
            policies, (games, _) = league.schedule(name, history)
            multiple = 4 if name.endswith('Check') else 1
            self.assertEqual(len(games), len(policies)*40*multiple)
            self.assertEqual(len(policies), (5 if role == 'red' else 4) if multiple == 4 else
                             (12 if role == 'red' else 6))
            seeds = {g['seed'] for g in games}
            self.assertEqual(len(seeds), 20*multiple)
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
            for a, b in zip(games[::2], games[1::2], strict=True):
                self.assertEqual(key(a)[:-1], key(b)[:-1])
                self.assertEqual((a['side'], b['side']), (0, 1))
                self.assertEqual((a['safety'], b['safety']), (50, 50))
                for field in ('gear', 'mobile', 'agents'):
                    self.assertEqual(a[field], b[field][::-1])
            for candidate in policies:
                slots = [g['rival'].split('/')[0] for g in games if g['candidate'] == candidate]
                self.assertEqual(Counter(slots), Counter(league.MIX*(2*multiple)))
            if multiple == 1:
                history[role].append(self.state['history'][role][len(history[role])])
        for stage in (*league.ref.TEST, 'repeat', 'confirm30'):
            first, count, _ = league.ref.design(stage)
            seeds = set(range(first, first+count))
            self.assertTrue(seeds.isdisjoint(seen))
            seen.update(seeds)
        self.assertEqual(len(seen), 588)

    def test_rebuild_checkpoints_and_bootstrap(self):
        state = league.train(lambda stage, batch: league.archive(stage))
        self.assertEqual(self.state, state)
        self.assertEqual(league.report(state, league.archive), json.loads(league.RESULTS.read_text()))

    def test_active_and_neutral_controllers(self):
        for stage in league.ref.TEST:
            games, _ = league.fixtures(stage, self.state)
            for g in games:
                self.assertEqual(g['safety'], 50)
                for actor, i in ((g['candidate'], g['side']), (g['rival'], 1-g['side'])):
                    model = g['mobile'][i].get('population')
                    if actor in league.ROLES:
                        self.assertEqual(model, dict(role=actor, **self.state['final'][actor]['policy']))
                    else:
                        self.assertIsNone(model)
        games, _ = parent.fixtures(self.state)
        self.assertEqual(len(games), 1744)
        self.assertTrue(all('population' not in g['mobile'][g['side']] for g in games))

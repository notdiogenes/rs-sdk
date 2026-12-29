import unittest

import breakout_referee as study


class BreakoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = list(study.panels())
        cls.ledger = [r for name, *_ in cls.panels
                      for r in study.ref.receipts(study.BASE/(name+'.csv.gz'))]
        cls.delays = {arm: study.ref.receipts(study.BASE/('delay-'+arm+'.csv.gz'))
                      for arm in ('previous', 'assistant')}

    def test_both_seats_and_policies_share_the_extra_map_only_in_escape(self):
        _, spec, arms, rival, _ = self.panels[0]
        games, _ = study.ref.games([(k, s, 1) for k, s, _ in spec], arms, opponent=rival,
                                   kits=('unarmed',), verify_escape=True)
        self.assertEqual(len(games), 16)
        for g in games:
            self.assertEqual(g['assistant'].get('wideMap', False), g['cell'].startswith('escape'))
        control, _ = study.ref.games([('escape30', 1, 1)], {'escape': {'previous': study.previous.selected()['escape']}},
                                     kits=('unarmed',), verify_escape=True)
        self.assertNotIn('wideMap', control[0]['assistant'])

    def test_scorecards_rebuild_and_deep_windows_improve(self):
        run = study.verify()
        self.assertEqual(run['heldOut']['timeouts'], 0)
        self.assertEqual(run['heldOut']['starts'], len(self.ledger))
        rows, _ = study.delayed_comparison(self.ledger, self.delays)
        for panel in ('reversal', 'whipOnly'):
            for kit in ('all', 'unarmed'):
                group = {r['arm']: r for r in rows if r['panel'] == panel and r['cell'] == 'escape30'
                         and r['kit'] == kit}
                self.assertEqual(group['previous']['starts'], group['assistant']['starts'])
                self.assertGreater(group['assistant']['accepted'], group['previous']['accepted'])

    def test_replay_must_match_its_policy_seed_and_lock(self):
        trials = self.delays['previous']
        with self.assertRaises(ValueError):
            study.delayed_comparison(self.ledger, dict(self.delays, previous=trials[1:]))
        for field, value in [('side', -1), ('held', 2), ('skull', 1), ('first', 1), ('lock', 1)]:
            i = next(i for i, t in enumerate(trials) if t['result'] == 'logout')
            altered = trials.copy()
            altered[i] = dict(trials[i], **{field: value})
            with self.subTest(field=field), self.assertRaises(ValueError):
                study.delayed_comparison(self.ledger, dict(self.delays, previous=altered))

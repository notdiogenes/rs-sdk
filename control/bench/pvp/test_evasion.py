import unittest

import evasion_referee as study


class EvasionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = list(study.panels())
        cls.data = {panel: study.ref.receipts(study.BASE/(panel+'.csv.gz'))
                    for panel, *_ in cls.panels}

    def test_recompute_every_metric_and_check_controls(self):
        result = study.verify()
        self.assertEqual(result['heldOut']['timeouts'], 0)
        self.assertTrue(result['heldOut']['interrupted'])
        self.assertGreater(result['replayed'], result['accepted'])
        for panel in ('reversal', 'whipOnly'):
            for cell in ('escape22', 'escape30'):
                rows = [r for r in self.data[panel] if r['cell'] == cell]
                for kit in study.prior.WEAK:
                    escaped = [r['arm'] for r in rows if r['kit'] == kit and r['escaped']]
                    self.assertGreater(escaped.count('assistant'), escaped.count('previous'))

    def test_no_credit_for_a_gap_with_an_active_lock_or_without_contact(self):
        panel, spec, arms, _, kits = self.panels[0]
        data = self.data[panel]
        i = next(i for i, r in enumerate(data) if r['result'] == 'logout')
        for key, value in [('lastLock', 1), ('hadLock', 0), ('clearLastThree', 2),
                           ('gap', 11), ('result', 'draw'), ('skull', 1), ('firstSwing', 1)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                altered = data.copy()
                altered[i] = dict(data[i], **{key: value})
                study.check(altered, panel, spec, arms, kits)

    def test_reject_missing_and_early_replays(self):
        ledger = sum(self.data.values(), [])
        trials = study.ref.receipts(study.BASE/'delay.csv.gz')
        with self.assertRaises(ValueError):
            study.timing(ledger, trials[:-1])
        with self.assertRaises(ValueError):
            study.timing(ledger, [dict(trials[0], ticks=trials[0]['ticks']-1), *trials[1:]])

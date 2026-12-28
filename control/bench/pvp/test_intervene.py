"""Cross-check the saved Blue intervention study and engine choices."""
import json
import unittest

import intervene as study


class InterventionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = json.loads(study.MODEL.read_text())

    def test_replay_learners_and_evidence(self):
        trained = study.train(lambda stage, batch: study.archive(stage))
        self.assertEqual(self.model, trained)
        self.assertEqual(study.report(trained, study.archive), json.loads(study.RESULTS.read_text()))

    def test_tampered_decision_and_hold(self):
        batch = study.fixtures('primary', self.model)
        lines = study.archive('primary').splitlines()
        index = next(i for i, line in enumerate(lines) if b'"holdStats"' in line)
        row = json.loads(lines[index])
        for edit in (dict(choice='rush'), dict(holdStats=dict(started=2, completed=2)),
                     dict(frames=[]), dict(frames=[[1]*17])):
            bad = lines.copy()
            bad[index] = json.dumps(dict(row, **edit)).encode()
            with self.assertRaises(ValueError):
                study.checked(b'\n'.join(bad), batch)

    def test_only_fitted_features_reach_blue(self):
        for deep, dm in ((False, False), (False, True), (True, True)):
            default = study.fighter(self.model, 'frontier', deep, dm)
            for name in ('blue', 'rush'):
                self.assertEqual(study.fighter(self.model, name, deep, dm), default)
        kit, plan = study.fighter(self.model, 'blue')
        check = plan['rushRead'].pop('recheck')
        self.assertEqual((kit, plan), study.fighter(self.model, 'rush'))
        self.assertEqual(set(check['intervene']), {'weights', 'margin'})
        self.assertEqual(check['intervene'], self.model['blue']['policy'])

"""Qualification is independent of the prior model selection and validation seeds."""
from copy import deepcopy
import json
import unittest

import fixed_referee as referee
from fixed_pursuit import BASE, MODES, SOURCE, models
from mode_intercept_referee import common


class FixedPursuitTest(unittest.TestCase):
    def test_exact_policy(self):
        for mode in MODES:
            roster=deepcopy(models(mode))
            candidate=roster['fixed']
            self.assertEqual(candidate,SOURCE['deathmatch']['complete'] if mode=='deathmatch' else
                             dict(SOURCE[mode]['reserveSplit'],reentry=True,
                                  pressure=dict(SOURCE[mode]['reserveSplit']['pressure'],lateIntercept=True)))
            self.assertIs(candidate.pop('reentry'),True)
            self.assertIs(candidate['pressure'].pop('lateIntercept'),True)
            self.assertEqual(candidate,SOURCE[mode]['reserveSplit'])
            self.assertEqual(roster['previous'],SOURCE[mode]['complete'])

    def test_matrix(self):
        modern=common.read(BASE)
        gate=common.read(BASE/'gate')
        self.assertEqual((len(modern),len(gate)),(13824,12416))
        self.assertEqual(len({r['seed'] for r in modern+gate}),864)
        self.assertFalse({r['seed'] for r in modern}.intersection(r['seed'] for r in gate))
        for rows in (modern,gate):
            self.assertEqual(len({(r['seed'],r['rival'],r['side'],r['arm']) for r in rows}),len(rows))

    def test_decision_rebuild(self):
        expected=json.loads((BASE/'qualification.json').read_text())
        self.assertEqual(referee.report(),expected)
        self.assertEqual(set(expected['cells']),set(referee.ix.CELLS))
        self.assertEqual(expected['passed'],all(all(v.values()) for v in expected['cells'].values()))

    def test_missing_runner_check_is_rejected(self):
        data=[dict(panel=panel,arm=arm,rival='all',cell=c,wins=2,starts=2,timeout=0,
                   dps=4,score=1) for c in referee.ix.CELLS
              for arm in ('fixed','v9') for panel in ('field','direct')]
        with self.assertRaisesRegex(ValueError,'runner gate'):
            referee.qualify(data,[])

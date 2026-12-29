import csv
import json
import unittest
from copy import deepcopy

import reversal_referee as referee
from reversal_referee import study, BASE, MODES, common


class ReversalTest(unittest.TestCase):
    def test_policy_changes_only_the_return_response(self):
        models = study.fit()
        for m,p in models.items():
            self.assertEqual(p['sustained'],study.SOURCE[m]['sustained'])
            candidate = deepcopy(p['reversal'])
            turn = candidate['pressure'].pop('reversal')
            self.assertEqual(turn,dict(response='hold',guard=9,duration=64))
            self.assertEqual(candidate,p['sustained'])

    def test_protocol_and_seeds(self):
        used = set()
        for spec in (study.FIT,study.VALID,study.HOLD,study.TEST,study.TURNS,study.DIRECT,
                     study.FIELD,*study.GATE.values()):
            for cell,start,count in spec:
                block = set(range(start,start+count))
                self.assertFalse(used & block)
                used.update(block)
        for m in MODES:
            self.assertEqual(set(study.rivals(m,True)) & set(study.rivals(m,False)),{'feint'})
            self.assertNotEqual(study.rivals(m,True)['feint'],study.rivals(m,False)['feint'])
        for stage,n in [('fit',1344),('validation',1152),('hold',1536)]:
            self.assertEqual(len(common.read(BASE,stage+'.csv.gz')),n)

    def test_reject_response_before_turn_or_without_guard(self):
        def trace(z,protection):
            frames = [[0,0,0,h,0,0,0,protection] for h in z]
            return dict(arm='reversal',seed=1,ticks=len(z),stairs=None,sample=dict(
                frames=frames,reversals=[2],spacing=[2]))
        plan = dict(response='hold',duration=64,guard=3)
        self.assertEqual(referee.turn_trace(trace([8,6,7],8),plan),([2],[2],[2]))
        for raw in [trace([8,6,6],8),trace([8,6,7],32),trace([8,7,8],8),
                    dict(trace([8,6,7],8),stairs=dict(lost=[1],regained=[2]))]:
            with self.assertRaisesRegex(ValueError,'Unsubstantiated'):
                referee.turn_trace(raw,plan)

    def test_scorecard_rebuild(self):
        decision = referee.report()
        self.assertEqual(decision,json.loads((BASE/'qualification.json').read_text()))
        self.assertEqual((decision['verificationStarts'],decision['verificationSeeds']),(30912,1760))
        self.assertEqual(decision['passed'],all(all(x.values()) for x in decision['cells'].values()))
        with (BASE/'scores.csv').open() as f:
            scores = list(csv.DictReader(f))
        for r in scores:
            self.assertLessEqual(int(r['ordered']),int(r['observed']))
            if r['arm']!='reversal':
                self.assertEqual(int(r['ordered']),0)

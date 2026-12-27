"""Contract tests only; native execution belongs to the isolated game runner."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'script-project'))
from main import load_adapter, verify_outcome
from suite import load_suite, plan
ADAPTER = load_adapter(HERE / 'adapter.py')


def fixture(mode):
    case, = plan(load_suite(HERE / 'suite.json'), 'supplies', 228, only=mode)
    config = ADAPTER.seed_config(case)
    start = dict(mode=mode,tick=10,stage=10,path=1,bits=51200,held=9,stored=1,tile=[2809,3441,0])
    retry = dict(start,tick=30)
    trace = [dict(phase='injected',before=start,after=deepcopy(start),target=ADAPTER.TARGET,accepted=mode=='withdraw-miss',suppressed=1),
             dict(phase='retry',before=retry,after=dict(retry,held=10,stored=0),target=ADAPTER.TARGET,accepted=True)]
    rows=[dict(name='bankWithdraw',outcome='dispatched',parameters={'slot':0,'amount':1},before={'tick':t}) for t in (5,25)]
    handoff=dict(tick=35,journal='in-progress',points=0,inventory=config['inventory']+[dict(id=2309,count=1)])
    return case, trace, rows, handoff


class Contract(unittest.TestCase):
    def test_both_planned_cases(self):
        for mode in ('withdraw-miss','withdraw-rejected'):
            case, trace, rows, handoff=fixture(mode)
            proof=ADAPTER.fault_proof(mode,trace,rows,handoff)
            self.assertEqual(ADAPTER.dt.counts(ADAPTER.seed_config(case)['bank']),{2309:1})
            verify_outcome(dict(outcome='pass',checks=dict(clock={'tick':1},handoff=handoff,withdrawal=proof),faults={'A01':proof},
                  handoffs=[dict(step='supplies',tick=35,evidence=handoff)],plannedStops={'1':dict(step='supplies',tick=35,exit=86)}),case)

    def test_rejects_missing_or_bad_recovery(self):
        _, trace, rows, handoff=fixture('withdraw-miss')
        for edit in (lambda x:x.pop(),lambda x:x[0].update(accepted=False),lambda x:x[0]['after'].update(held=10),
                     lambda x:x[1]['after'].update(stored=1),lambda x:x[1]['before'].update(tick=10)):
            bad=deepcopy(trace); edit(bad)
            with self.assertRaises(ValueError): ADAPTER.fault_proof('withdraw-miss',bad,rows,handoff)
        with self.assertRaises(ValueError): ADAPTER.fault_proof('withdraw-miss',trace,rows[:1],handoff)
        with self.assertRaises(ValueError): ADAPTER.fault_proof('withdraw-miss',trace,rows,dict(handoff,points=1))

if __name__=='__main__':unittest.main()

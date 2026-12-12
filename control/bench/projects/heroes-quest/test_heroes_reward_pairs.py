"""Regression tests for adjacent gang leader and reward observations."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import verify_outcome
    from suite import plan
    import heroes_reward_pairs as pairs
    import reward_pairs
    from test_heroes_reward import example, event, native, state, view
finally:
    sys.path.pop(0)


def sample(case):
    leader = case['steps'][0]
    npc, old, new = pairs.LEADER[leader]
    cfg = pairs.seed(case)
    start = cfg['varps'][188]
    end = start + 1
    _, live, events, trace = example()
    exp = trace[0]['xp']
    initial = state(0, False, [], exp)
    x,z,plane = case['fixture']['start']
    initial['player'].update(worldX=x, worldZ=z, level=plane)
    initial['inventory'] = [dict(i, slot=n) for n, i in enumerate(cfg['inventory'])]
    initial['equipment'] = cfg['equipment']
    retained = [i for i in initial['inventory'] if i['id'] not in (1577, 1583, 2149)]
    live.update(inventory=retained, equipment=cfg['equipment'])
    original = native(90, start, [], exp)
    original.update(inventory=initial['inventory'], equipment=initial['equipment'], x=x, z=z)
    carried = [dict(i, id=1579 if i['id'] == 1577 else i['id']) for i in initial['inventory']]
    for row in trace:
        if row['stage'] == 6:
            row['stage'] = end
        row['inventory'] = carried if row['inventory'] else retained
        row['equipment'] = initial['equipment']
    trace[0].update(x=x, z=z)
    trace.insert(0, original)
    for row in events:
        if row.get('stage') == 6:
            row['stage'] = end
        for k in ('state', 'before'):
            if isinstance(row.get(k), dict):
                s = row[k]
                s['inventory'] = carried if s['inventory'] else retained
                s['equipment'] = initial['equipment']
    mid = dict(initial, inventory=carried)
    frame = view(mid, 3)
    frame["equipment"] = [dict(id=i["id"]) for i in mid["equipment"]]
    frame['player'].update(x=x, z=z, plane=plane)
    events[1]['state'] = frame
    before = dict(view(initial, 2), player=frame['player'])
    events[1:1] = [
        event('quest-journal-read', component=7363, status='in-progress', outcome='complete'),
        event('heroes-accepted', tick=2, lifeId=1, journal='in-progress'),
        event('heroes-gang-journal', tick=2, lifeId=1, stage=start, page=old),
        event('talkToNpc', 'action', outcome='dispatched', target=dict(id=npc), before=before),
        event('clickDialogOption', 'action', outcome='dispatched', before=before),
        event('heroes-gang-journal', tick=3, lifeId=1, stage=end, page=new),
        event('heroes-' + leader + '-ready', tick=3, stage=end, lifeId=1, state=frame,
              next='reward', source='exchange', candles=0, armband=1, partner='peer'),
    ]
    return initial, live, events, trace


class RewardPairTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = json.loads((PROJECT / 'suite.json').read_text())
        cls.suite = reward_pairs.build(spec)
        prior = deepcopy(spec)
        reward_pairs.build(spec)
        assert prior == spec
        cls.rows = {steps[0]:plan(spec, '--'.join(steps), 193) for steps in pairs.STEPS}

    def test_plans_hold_real_leader_inputs(self):
        group = self.suite['dependencyScopes']['groups']['reward-pair']
        self.assertTrue({'heroes_reward_pairs.py', 'reward_pairs.py'}.issubset(group))
        self.assertTrue(set(group).issubset(self.suite['adapterFiles']))
        for key, rows in self.rows.items():
            self.assertEqual(len(rows), 11)
            for case in rows:
                cfg = pairs.seed(case)
                pack = pairs.reward.bag(cfg)
                self.assertEqual(cfg['varps'][188], 5 if key == 'straven' else 12)
                self.assertEqual((pack[1583], pack[2149], pack[1577], pack[1579]), (1, 1, 1, 0))
                self.assertFalse(cfg['bank'])
                self.assertNotIn('R01', case['scenarios'])
                self.assertEqual(case['steps'], [key,'reward'])

    def test_two_handoffs_and_all_inventory_boundaries(self):
        for leader, rows in self.rows.items():
            for case in rows:
                if 'fault' in case['fixture']:
                    continue
                with self.subTest(leader=leader, case=case['id']):
                    report = pairs.verify(case, *sample(case), 0, 'peer')
                    verify_outcome(report, case)
                    self.assertEqual(report['checks']['handoff-2']['credit']['stage'],15)
                    self.assertEqual(report['checks']['handoff-1']['stage'],6 if leader == 'straven' else 13)

    def test_require_measured_exchange_and_exactly_one_claim(self):
        for leader, rows in self.rows.items():
            case, = [c for c in rows if c['id'] == 'clean']
            for fault in ('skip', 'reuse', 'wrong-quest', 'xp', 'other-life', 'partner', 'menu', 'exit'):
                initial, live, events, trace = sample(case)
                midpoint = pairs.single(events, 'heroes-' + leader + '-ready')
                if fault == 'skip':
                    del trace[1]
                if fault == 'reuse':
                    trace[1]['inventory'] = trace[0]['inventory']
                if fault == 'wrong-quest':
                    pairs.reward.named(events, 'heroes-gang-journal')[1]['page'] = 'Wrong'
                if fault == 'xp':
                    trace[-1]['xp'][1] += 1
                if fault == 'other-life':
                    midpoint['lifeId'] += 1
                if fault == 'partner':
                    midpoint['partner'] = 'wrong'
                if fault == 'menu':
                    live['modalInterface'] = 297
                with self.subTest(leader=leader, fault=fault), self.assertRaises((ValueError,AssertionError)):
                    pairs.verify(case,initial,live,events,trace,int(fault == 'exit'),'peer')


if __name__ == '__main__':
    unittest.main()

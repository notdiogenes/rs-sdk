"""Guard the J1 crossing receipt independently of the controller's claim."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter, verify_outcome
    from suite import plan
finally:
    sys.path.pop(0)

import rockslide_cases


class RockslideTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        cls.adapter = load_adapter(PROJECT / 'adapter.py')
        cls.slide = cls.adapter.rockslide
        cls.plans = {key: {row['id']: row for row in plan(cls.suite, key, 123)}
                     for key in ('rockslide', 'ice-kit--rockslide')}

    def test_rebuild_and_all_starting_saves(self):
        self.assertEqual(rockslide_cases.build(deepcopy(self.suite)), self.suite)
        for key, cases in self.plans.items():
            self.assertEqual(len(cases), 20 if key == 'rockslide' else 18)
            for name, case in cases.items():
                with self.subTest(cohort=key, case=name):
                    data = self.adapter.seed_config(case)
                    self.assertEqual(data['varps'][188], 1)
                    expected = [2904, 3510, 0] if key != 'rockslide' else (
                        [2840, 3516, 0] if name == 'saved-east' else [2837, 3517, 0])
                    self.assertEqual([data['position'][k] for k in ('x', 'z', 'level')], expected)
                    self.slide.start(case, self.state(case))
                    if 'supplyTarget' in case:
                        targets = [item['id'] for kind in ('inventory', 'equipment', 'bank') for item in data[kind]]
                        self.assertEqual(targets.count(1275), 1)
                        self.assertEqual(case['supplyTarget']['source'], case['fixture']['source'])

    def state(self, case):
        data = self.adapter.seed_config(case)
        pos = data['position']
        journal = {k: 'complete' for k in ('7345', '7367', '7368', '7383')}
        journal['7363'] = 'in-progress'
        return dict(inGame=True, tick=1, player=dict(worldX=pos['x'], worldZ=pos['z'], level=pos['level'],
                    hp=70, maxHp=70, lifeId=4, isDead=False), inventory=data['inventory'], equipment=data['equipment'],
                    questJournal=journal, questPoints=55, modalInterface=-1, dialog=dict(isOpen=False),
                    prayers=dict(prayerPoints=43, prayerLevel=43), skills=[dict(name='Mining', level=data['skills']['Mining'])])

    def example(self, key='rockslide', name='clean'):
        case = self.plans[key][name]
        initial = self.state(case)
        live = deepcopy(initial)
        live['tick'] = 20
        live['player'].update(worldX=2840, worldZ=3516)
        def frame(x, z, tick):
            return dict(player=dict(x=x, z=z, plane=0, hp=70), tick=tick, questPoints=55, dialog=False, modal=-1,
                        journal=[['7363', 'in-progress']], inventory=deepcopy(live['inventory']), equipment=[])
        def ready(x, z, tick):
            return dict(position=dict(x=x, z=z, level=0), lifeId=4, tick=tick, pickaxe=1265, itemId=1265,
                        prayer=43, freeSlots=17, meals=8, mining=50, state=frame(x, z, tick))
        events = [
            dict(name='heroes-preflight-result', step='resume', tick=2, questPoints=55, journal='in-progress'),
            dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete'),
            dict(name='heroes-accepted', tick=4, journal='in-progress'),
        ]
        if name != 'saved-east':
            events += [
                dict(name='heroes-ice-kit-ready', next='rockslide', source='pack', **ready(2837, 3517, 6)),
                dict(kind='action', name='interactLoc', outcome='dispatched', before=frame(2837, 3517, 7),
                     parameters=dict(locId=2634, x=2838, z=3517, optionIndex=2)),
                dict(name='heroes-rockslide-mine', success=True, x=2838, z=3517, id=2634, level=0, optionIndex=2,
                     tick=7, pickaxe=1265, lifeId=4, state=frame(2837, 3517, 7)),
            ]
        events.append(dict(name='heroes-rockslide-ready', next='ice-lair', **ready(2840, 3516, 16),
                           source='east' if name == 'saved-east' else 'mine'))
        for event in events:
            event.setdefault('kind', 'milestone')
        return case, initial, live, events

    def test_single_and_paired_positive_control(self):
        for key in self.plans:
            args = self.example(key)
            result = self.slide.verify(*args, 0)
            verify_outcome(result, args[0])
            self.assertEqual([i['tick'] for i in result['handoffs']], [16] if key == 'rockslide' else [6, 16])

    def test_journal_retry_requires_a_complete_same_life_sequence(self):
        case, initial, live, events = self.example('ice-kit--rockslide')
        def frame(tick):
            return dict(tick=tick, player=dict(hp=70, inCombat=True), modal=-1, dialog=False, questPoints=55)
        def click(tick):
            return dict(name='clickComponent', kind='action', outcome='dispatched',
                        parameters=dict(componentId=7363), before=frame(tick))
        def miss(start, end, shift):
            reason = 'waitForCondition timed out'
            return [
                click(start),
                dict(name='state-observation', kind='check', outcome='timeout', message=reason,
                     timeoutMs=7000, before=frame(start), after=frame(end)),
                dict(name='quest-journal-read', kind='check', component=7363, outcome='failed',
                     expectedTitle="^Heroes' Quest$", after=frame(end)),
                dict(name='heroes-journal-retry', kind='setback', component=7363, previous=start,
                     tick=end+shift, shift=shift, reason=reason, lifeId=4, journal='in-progress',
                     questPoints=55, state=dict(frame(end+shift), journal=[['7363', 'in-progress']])),
            ]
        first, read, accepted = events[:3]
        accepted.update(tick=6, lifeId=4)
        events[:3] = [first, *miss(2, 3, 0), *miss(3, 4, 1), click(5), read, accepted]
        verify_outcome(self.slide.verify(case, initial, live, events, 0), case)
        for index in (2, 4, 6, 8, 9, 10):
            with self.subTest(missing=index), self.assertRaises(AssertionError):
                self.slide.verify(case, initial, live, events[:index] + events[index+1:], 0)
        with self.assertRaises(AssertionError):
            self.slide.verify(case, initial, live, events + [read], 0)
        events[8]['shift'] = 0
        with self.assertRaises(AssertionError):
            self.slide.verify(case, initial, live, events, 0)

    def test_saved_east_rejects_duplicate_crossing(self):
        args = self.example(name='saved-east')
        verify_outcome(self.slide.verify(*args, 0), args[0])
        args[3].insert(3, self.example()[3][4])
        with self.assertRaises(AssertionError):
            self.slide.verify(*args, 0)

    def test_reject_forged_handoffs(self):
        for fault in ('mine', 'option', 'plane', 'landing', 'lost', 'journal', 'death', 'points', 'order', 'slots'):
            with self.subTest(fault=fault):
                case, initial, live, events = self.example('ice-kit--rockslide')
                if fault == 'mine':
                    events[4]['outcome'] = 'failed'
                if fault == 'option':
                    events[4]['parameters']['optionIndex'] = 1
                if fault == 'plane':
                    events[3]['state']['player']['plane'] = 1
                if fault == 'landing':
                    live['player']['worldX'] = 2839
                if fault == 'lost':
                    live['inventory'].pop()
                if fault == 'journal':
                    live['questJournal']['7363'] = 'complete'
                if fault == 'death':
                    live['player']['lifeId'] += 1
                if fault == 'points':
                    live['questPoints'] += 1
                if fault == 'order':
                    events[3], events[4] = events[4], events[3]
                if fault == 'slots':
                    events[-1]['freeSlots'] = 0
                with self.assertRaises(AssertionError):
                    self.slide.verify(case, initial, live, events, 0)

    def test_specific_mining_block_preserves_everything(self):
        case = self.plans['rockslide']['slide-mining-49']
        initial = self.state(case)
        events = self.example()[3][:3] + [dict(name='heroes-exit', kind='failure', message='Requires 50 current Mining')]
        verify_outcome(self.slide.verify(case, initial, deepcopy(initial), events, 1), case)
        with self.assertRaises(AssertionError):
            self.slide.verify(case, initial, deepcopy(initial), events, 0)

    def test_restart_reads_identical_journal_pages_in_separate_invocations(self):
        case, initial, live, events = self.example(name='restart-on-landing')
        events[-1]['source'] = 'east'
        after = deepcopy(events[-1]['state'])
        after['tick'] = 11
        events[5] = dict(kind='setback', name='heroes-slide-fault', fault='restart',
                         lifeId=4, id=2634, tick=7, dispatched=True,
                         state=events[4]['before'], after=after)
        resume = deepcopy(events[:3])
        resume[0]['tick'], resume[2]['tick'] = 12, 15
        events[6:6] = resume
        self.assertEqual(events[1], events[7])
        result = self.slide.verify(case, initial, live, events, 0)
        self.assertEqual(result['handoffs'][0]['tick'], 16)
        for i, j in ((6, 7), (7, 8), (2, 6)):
            with self.subTest(swapped=(i, j)), self.assertRaises(AssertionError):
                wrong = events.copy()
                wrong[i], wrong[j] = wrong[j], wrong[i]
                self.slide.verify(case, initial, live, wrong, 0)

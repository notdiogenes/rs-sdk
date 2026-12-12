"""Independent guards on the Heroes ladder bench and saved cavern checkpoint."""
from copy import deepcopy
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter, verify_outcome
finally:
    sys.path.pop(0)


class LairTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.adapter = load_adapter(PROJECT / 'adapter.py')
        cls.lair = cls.adapter.ice_lair

    def example(self, *, pair=False, start=None, mode=None):
        lair = self.lair
        first = start or (lair.WEST if pair else lair.EAST)
        steps = ['rockslide', 'ice-lair'] if pair else ['ice-lair']
        scenarios = ['N01'] if start else ['A01', 'N02'] if mode == 'zero' else []
        case = dict(steps=steps, fixture=dict(group='lair', start=first, pick=1265, fault=mode),
                    values=dict(gang='phoenix'), checks=['handoff-1', 'handoff-2'] if pair else ['handoff-1'],
                    scenarios=scenarios, outcome='pass')
        cfg = self.adapter.seed_config(case)
        journal = {k: 'complete' for k in ['7345', '7367', '7368', '7383']}
        journal['7363'] = 'in-progress'
        initial = dict(inGame=True, tick=1, player=dict(worldX=first[0], worldZ=first[1], level=0,
                       hp=70, maxHp=70, lifeId=3, isDead=False), inventory=cfg['inventory'], equipment=[],
                       questJournal=journal, questPoints=55, modalInterface=-1, dialog=dict(isOpen=False),
                       prayers=dict(prayerPoints=43, prayerLevel=43, activePrayers=[False]*15),
                       skills=[dict(name='Mining', level=50)])
        live = deepcopy(initial)
        live['tick'] = 95
        live['player'].update(worldX=2866, worldZ=9954)
        live['prayers']['activePrayers'][14] = True
        live['prayers']['prayerPoints'] = 39

        def frame(tile, tick):
            return dict(player=dict(x=tile[0], z=tile[1], plane=0, hp=70), tick=tick, questPoints=55,
                        journal=[['7363', 'in-progress']], inventory=deepcopy(live['inventory']),
                        equipment=[], modal=-1, dialog=False)
        events = []
        def add(name, kind='check', **params):
            events.append(dict(name=name, kind=kind, **params))
        def send(loc, tile, tick):
            add('interactLoc', kind='action', outcome='dispatched', parameters=loc, before=frame(tile, tick))
        add('heroes-preflight-result', step='resume', tick=2, questPoints=55, journal='in-progress')
        add('quest-journal-read', component=7363, status='in-progress', outcome='complete')
        add('heroes-accepted', tick=4, journal='in-progress')
        common = dict(lifeId=3, pickaxe=1265, prayer=43, meals=8, freeSlots=17, mining=50)
        if pair:
            add('heroes-ice-kit-ready', next='rockslide', tick=5, state=frame(first, 5), **common)
            send(lair.rockslide.MINE.copy(), first, 6)
            add('heroes-rockslide-mine', success=True, tick=6, state=frame(first, 6), **common)
            add('heroes-rockslide-ready', next='ice-lair', source='mine', tick=9, state=frame(lair.EAST, 9),
                position=dict(x=2840, z=3516, level=0), **common)
        add('togglePrayer', kind='action', outcome='dispatched', parameters=dict(prayerIndex=14))
        add('heroes-ice-lair-protection', protect=True, protected=True, prayer=43)
        for i, d in enumerate(deepcopy(lair.route(case['fixture']))):
            tick = 20 + i*10
            tile = lair.stand(d)
            params = dict(lifeId=3, ladder=d, returning=False, stand=dict(x=tile[0], z=tile[1]), optionIndex=1)
            if i == 0 and mode == 'zero':
                add('heroes-lair-fault', tick=12, fault='zero', lifeId=3, state=frame(tile, 12), dispatched=False, success=True)
                add('heroes-ice-lair-ladder', tick=12, state=frame(tile, 12), success=True, **params)
                add('heroes-ice-lair-retry', lifeId=3, tick=tick, previous=12, ladder=d)
            send(dict(locId=d['id'], x=d['x'], z=d['z'], optionIndex=1), tile, tick)
            add('heroes-ice-lair-ladder', state=frame(tile, tick), tick=tick, success=True, **params)
            add('heroes-ice-lair-landing', lifeId=3, ladder=d, returning=False, tick=tick+3,
                state=frame(lair.landing(d), tick+3))
        add('heroes-ice-lair-ready', next='ice-gloves', tick=90, position=dict(x=2866, z=9954, level=0),
            protected=True, state=frame(lair.CAVERN, 90), **dict(common, prayer=40))
        return case, initial, live, events

    def test_combat_journal_requires_a_matched_timeout_and_same_life_reread(self):
        initial = dict(tick=9, player=dict(lifeId=3))
        def frame(tick):
            return dict(tick=tick, player=dict(hp=70, inCombat=True), modal=-1, dialog=False, questPoints=55)

        def click(tick):
            return dict(name='clickComponent', kind='action', outcome='dispatched',
                        parameters=dict(componentId=7363), before=frame(tick))

        # The failed read has no status. Its after frame is the SDK timeout frame.
        events = [
            dict(name='heroes-preflight-result', tick=10, step='resume', journal='in-progress', questPoints=55),
            click(10),
            dict(name='state-observation', kind='check', outcome='timeout', message='waitForCondition timed out',
                 timeoutMs=7000, before=frame(10), after=frame(27)),
            dict(name='quest-journal-read', component=7363, expectedTitle="^Heroes' Quest$", outcome='failed',
                 after=frame(27)),
            dict(name='heroes-journal-retry', kind='setback', component=7363, previous=10, tick=27, shift=0,
                 reason='waitForCondition timed out', lifeId=3, journal='in-progress', questPoints=55,
                 state=dict(frame(27), journal=[['7363', 'in-progress']])),
            click(27),
            dict(name='quest-journal-read', component=7363, outcome='complete', status='in-progress'),
            dict(name='heroes-accepted', tick=29, lifeId=3, journal='in-progress'),
        ]
        verify = self.lair.verify_journal
        self.assertEqual(verify(events, 1, initial), [events[-1]])
        attacked = deepcopy(events)
        attacked[1]['before']['player']['inCombat'] = False
        self.assertEqual(verify(attacked, 1, initial), [events[-1]])
        for row in attacked[2:4]:
            row['after']['player']['inCombat'] = False
        with self.assertRaises(AssertionError):
            verify(attacked, 1, initial)
        self.assertIs(verify, self.adapter.rockslide.ice_dialog.verify_journal)
        self.assertIs(verify, self.adapter.ice_bench.ice_restart.verify_journal)
        kit = self.adapter.ice_bench.verify_kit_recovery
        shield = dict(name='quest-journal-read', component=7345, status='complete', outcome='complete')
        kit(events + [shield], initial, {}, False)
        with self.assertRaises(AssertionError):
            kit(events, initial, {}, True)
        with self.assertRaises(AssertionError):
            kit(events[:-2] + [shield, events[-1]], initial, {}, False)
        with self.assertRaises(AssertionError):
            kit(events[:4] + events[5:], initial, {}, False)
        later = deepcopy(events)
        later[4]['lifeId'] = later[7]['lifeId'] = 4
        later.insert(1, dict(name='heroes-respawn', previousLife=3, lifeId=4))
        both = events + [dict(name='heroes-death', lifeId=3)] + later
        self.assertEqual(verify(both, 2, initial), [events[-1], later[-1]])
        with self.assertRaisesRegex(AssertionError, 'waitForCondition timed out'):
            verify(events[:4], 1, initial)
        for index in range(1, 7):
            with self.subTest(missing=index), self.assertRaises(AssertionError):
                verify(events[:index] + events[index+1:], 1, initial)
        for index, change in [(1, dict(outcome='rejected')), (2, dict(timeoutMs=3000)), (2, dict(after=frame(26))),
                              (3, dict(component=7364)), (4, dict(kind='check')), (4, dict(lifeId=4)),
                              (4, dict(tick=10)), (4, dict(shift=1)), (5, dict(before=frame(11))), (5, dict(outcome='rejected')),
                              (6, dict(status='complete')), (7, dict(lifeId=4))]:
            with self.subTest(index=index, change=change), self.assertRaises(AssertionError):
                edited = deepcopy(events)
                edited[index].update(change)
                verify(edited, 1, initial)

    def test_interrupted_objective_reads_are_independent_of_admission(self):
        verify = self.lair.verify_journal
        initial = dict(tick=8, player=dict(lifeId=1))
        reason = 'waitForCondition timed out'
        def frame(tick):
            return dict(tick=tick, player=dict(hp=51, inCombat=True), modal=-1, dialog=False, questPoints=55)
        def click(tick):
            return dict(name='clickComponent', kind='action', outcome='dispatched',
                        parameters=dict(componentId=7363), before=frame(tick))
        def miss(start, end, shift):
            return [
                click(start),
                dict(name='state-observation', kind='check', outcome='timeout', message=reason,
                     timeoutMs=7000, before=frame(start), after=frame(end)),
                dict(name='quest-journal-read', kind='check', component=7363, expectedTitle="^Heroes' Quest$",
                     outcome='failed', after=frame(end)),
                dict(name='heroes-journal-retry', kind='setback', component=7363, previous=start, shift=shift,
                     tick=end+shift, lifeId=1, journal='in-progress', questPoints=55, reason=reason,
                     state=dict(frame(end+shift), journal=[['7363', 'in-progress']])),
            ]
        read = dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete')
        # prayer1 opened at 9, missed at 26/43, succeeded at 46 and
        # revisited the journal at 263. Later misses below are injected.
        entry = dict(name='heroes-preflight-result', tick=9, step='resume', journal='in-progress', questPoints=55)
        accepted = dict(name='heroes-accepted', tick=46, lifeId=1, journal='in-progress')
        opening = [entry, *miss(9, 26, 0), *miss(26, 43, 1), click(44), read, accepted]
        self.assertEqual(verify(opening, 1, initial, strict=True), [accepted])
        prefix = opening + [click(263), read]
        late = [*miss(280, 297, 0), click(297), read]
        another = [*miss(320, 337, 0), *miss(337, 354, 1), *miss(355, 372, 2), click(374), read]
        self.assertEqual(verify(prefix + late + another, 1, initial), [accepted])
        for invalid in (opening + late, prefix):
            with self.assertRaises(AssertionError):
                verify(invalid, 1, initial, strict=True)
        for index in range(len(late)):
            with self.subTest(missing=index), self.assertRaises(AssertionError):
                verify(prefix + late[:index] + late[index+1:], 1, initial)
        for index, change in [(0, dict(outcome='rejected')), (1, dict(timeoutMs=3000)), (1, dict(after=frame(298))),
                              (2, dict(component=7345)), (2, dict(expectedTitle='other')), (3, dict(previous=9)),
                              (3, dict(lifeId=2)), (3, dict(shift=1)), (3, dict(questPoints=56)),
                              (4, dict(before=frame(296))), (4, dict(outcome='rejected')), (5, dict(component=7345)),
                              (5, dict(status='complete'))]:
            with self.subTest(index=index, change=change), self.assertRaises(AssertionError):
                edited = deepcopy(late)
                edited[index].update(change)
                verify(prefix + edited, 1, initial)
        for extra in [entry, accepted, dict(name='heroes-death'), dict(name='heroes-eel-fish-ready'),
                      dict(name='interactNpc', kind='action', outcome='dispatched')]:
            with self.subTest(interrupt=extra), self.assertRaises(AssertionError):
                verify(prefix + late[:4] + [extra] + late[4:], 1, initial)
        for invalid in ([*opening, dict(name='heroes-death'), *late], [*prefix, *late[:-2]],
                        [*prefix, *late[:-1], *another], [*opening[:-1], dict(accepted, lifeId=2), *late]):
            with self.assertRaises(AssertionError):
                verify(invalid, 1, initial)

    def test_solo_pair_and_suppressed_retry(self):
        for options in ({}, {'pair': True}, {'mode': 'zero'}):
            args = self.example(**options)
            proof = self.lair.verify(*args, 0)
            verify_outcome(proof, args[0])
            legs = proof['handoffs'][-1]['evidence']['ladders']
            self.assertEqual([d['landing'] for d in legs], [[2849,9913,0], [2825,3507,0], [2828,9910,0],
                                                           [2858,3517,0], [2860,9919,0]])

    def test_suppressed_walk_uses_the_waypoint_coordinates(self):
        for pair in (False, True):
            case, initial, live, events = self.example(pair=pair, mode='movement')
            case['scenarios'] = ['N01', 'N02']
            # The SDK receives x and z, while the route also labels the surface.
            target = dict(x=2849, z=3513)
            east = dict(tick=11, player=dict(x=2840, z=3516, plane=0))
            probe = dict(name='heroes-lair-fault', kind='setback', tick=11, lifeId=3, state=east,
                         fault='movement', dispatched=False, target=target)
            walk = dict(name='heroes-ice-lair-walk', kind='check', state=deepcopy(east),
                        success=True, target=dict(target, surface=1))
            first = events.index(self.lair.clicks(events, (1759, 1755))[0])
            events[first:first] = [probe, walk]
            result = self.lair.verify(case, initial, live, events, 0)
            verify_outcome(result, case)
            self.assertEqual(result['faults']['N02']['suppressed'], target)
            self.assertEqual(result['faults']['N02']['recovered'], [2849,3513,0])
            events.insert(first + 1, dict(name='walkTo', kind='action', outcome='dispatched', parameters=target))
            with self.assertRaises(AssertionError):
                self.lair.verify(case, initial, live, events, 0)
            events.pop(first + 1)
            for axis in ('x', 'z'):
                walk['target'][axis] += 1
                with self.assertRaises(AssertionError):
                    self.lair.verify(case, initial, live, events, 0)
                walk['target'][axis] -= 1
            walk['state']['player']['x'] += 1
            with self.assertRaises(AssertionError):
                self.lair.verify(case, initial, live, events, 0)

    def test_saves_skip_completed_legs_and_leave_wrong_branches(self):
        for x,z,remaining in [(2849,9913,4), (2825,3507,3), (2828,9910,2), (2858,3517,1), (2860,9919,0),
                              (2846,9916,6), (2849,9919,6), (2824,9913,4)]:
            with self.subTest(x=x, z=z):
                args = self.example(start=[x,z,0])
                result = self.lair.verify(*args, 0)
                verify_outcome(result,args[0])
                self.assertEqual(len(result['faults']['N01']['route']), remaining)
        retreat = self.lair.route(dict(start=[2828,9910,0], slots=0))
        self.assertEqual([(d['x'], d['z'], d['id']) for d in retreat[:3]],
                         [(2827,9910,1755), (2824,3507,1759), (2848,9913,1755)])
        self.assertEqual(retreat[3:], self.lair.OUT)

    def test_reject_false_landing_or_incomplete_handoff(self):
        for fault in ('duplicate', 'missing', 'wrong-option', 'plane', 'tile', 'prayer', 'no-protect',
                      'order', 'journal', 'life', 'items', 'slide', 'exit'):
            with self.subTest(fault=fault):
                case, initial, live, events = self.example(pair=True)
                get = lambda name: self.lair.named(events, name)[0]
                packet = self.lair.clicks(events, (1755,1759))[0]
                end = get('heroes-ice-lair-landing')
                if fault == 'duplicate':
                    events.append(packet)
                if fault == 'missing':
                    events.remove(packet)
                if fault == 'wrong-option':
                    packet['parameters']['optionIndex'] = 2
                if fault == 'plane':
                    end['state']['player']['plane'] = 1
                if fault == 'tile':
                    end['state']['player']['z'] += 1
                if fault == 'prayer':
                    live['prayers']['activePrayers'][14] = False
                if fault == 'no-protect':
                    events.remove(get('heroes-ice-lair-protection'))
                if fault == 'order':
                    events.remove(end)
                    events.insert(0,end)
                if fault == 'journal':
                    live['questJournal']['7363'] = 'complete'
                if fault == 'life':
                    end['lifeId'] += 1
                if fault == 'items':
                    live['inventory'].pop()
                if fault == 'slide':
                    events.remove(get('heroes-rockslide-ready'))
                with self.assertRaises(AssertionError):
                    self.lair.verify(case, initial, live, events, int(fault == 'exit'))

    def test_saved_cavern_compares_kit_and_remaining_prayer(self):
        case, _, live, _ = self.example()
        game = SimpleNamespace(directory=PROJECT)
        with patch.object(self.lair, 'saved_stage', return_value=1):
            saved = deepcopy(live)
            saved['prayers']['prayerPoints'] -= 1
            saved['prayers']['activePrayers'][14] = False
            result = self.adapter.verify_reload(game, case, live, saved)
            self.assertEqual(result['saved-checkpoint']['prayerAtExit'], 39)
            self.assertEqual(result['saved-checkpoint']['prayer'], 38)
            saved['questJournal']['7332'] = 'complete'
            with self.assertRaises(AssertionError):
                self.adapter.verify_reload(game, case, live, saved)
            del saved['questJournal']['7332']
            saved['inventory'].pop()
            with self.assertRaises(AssertionError):
                self.adapter.verify_reload(game, case, live, saved)

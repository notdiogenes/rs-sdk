"""Offline cases and tamper checks for the eel-to-gang boundaries."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1]/'script-project'))
try:
    import bridge_cases as cases
    import heroes_bridges as bench
    from main import verify_outcome
    from suite import plan
finally:
    sys.path.pop(0)


class Bridges(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = cases.build(json.loads((PROJECT/'suite.json').read_text()))
        cls.rows = {key: {r['id']: r for r in plan(cls.spec, key, 193)} for key in cases.COHORTS}

    def test_four_adjacent_pairs_without_unearned_credit(self):
        self.assertEqual(cases.build(deepcopy(self.spec)), self.spec)
        self.assertNotIn(['accept', 'eel-kit'], bench.STEPS)
        self.assertNotIn(['eel-rod', 'eel-fish'], bench.STEPS)
        for key, rows in self.rows.items():
            self.assertNotEqual(rows['clean']['fixture']['start'], rows['resume']['fixture']['start'])
            for name, case in rows.items():
                if case['fixture']['group'] == 'bridge-pending':
                    with self.assertRaises(ValueError):
                        bench.create_game(case)
                    continue
                first, gang = case['steps']
                cfg = cases.seed(case)
                self.assertEqual(key, first + '--' + gang)
                self.assertEqual(case['values']['gang'], gang)
                self.assertEqual(cfg['varps'][188], 1)
                self.assertNotIn(101, cfg['varps'])
                self.assertFalse(cfg['bank'] or cfg['equipment'])
                self.assertEqual(bench.pack(cfg)[1583], 1)
                self.assertEqual(bench.pack(cfg)[2148], int(first == cases.COOK))
                self.assertEqual(bench.pack(cfg)[2149], int(first == cases.KIT))
                if gang == 'phoenix':
                    self.assertEqual(cfg['varps'][146], 10)
                    self.assertEqual([bench.pack(cfg)[i] for i in (556, 558, 379)], [55, 55, 8])
                else:
                    self.assertEqual(cfg['varps'][145], 4)

    def sample(self, cooking=True, source=False):
        key = ('eel-cook' if cooking else 'eel-kit') + '--black-arm'
        name = 'eel-2149-range' if cooking else 'eel-2149-held'
        case = self.rows[key][name if source else 'resume']
        cfg = cases.seed(case)
        start = case['fixture']['start']
        target = [3186, 3385, 0]
        opening = cfg['inventory']
        cooked = [dict(i, id=2149) if i['id'] == 2148 else i for i in opening]
        quest = {str(k): 'complete' for k in (7345, 7367, 7368, 7383)}
        quest['7363'] = 'in-progress'

        def view(tick, loc, bag):
            x, z, level = loc
            return dict(inGame=True, questPoints=55, questJournal=quest, tick=tick, equipment=[], inventory=bag,
                        player=dict(name='actor', lifeId=3, worldX=x, worldZ=z, level=level, hp=70, isDead=False),
                        dialog=dict(isOpen=False), modalInterface=-1, prayers=dict(prayerPoints=43),
                        skills=[dict(name=k, level=v) for k, v in cfg['skills'].items()])

        def state(tick, loc, bag):
            x, z, plane = loc
            return dict(tick=tick, player=dict(x=x, z=z, plane=plane, hp=70), equipment=[], inventory=bag,
                        questPoints=55, journal=list(quest.items()), dialog=False, modal=-1)

        def event(name, tick, loc=start, bag=cooked, **values):
            return dict(name=name, kind='milestone', state=state(tick, loc, bag), tick=tick, lifeId=3,
                        questPoints=55, position=dict(zip(('x', 'z', 'level'), loc)), **values)

        def action(name, tick, params, **values):
            return dict(name=name, kind='action', outcome='dispatched', before={'tick': tick},
                        parameters=params, **values)

        def page(text, tick):
            return [action('clickComponent', tick, dict(componentId=7363)),
                    dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete', tail=text)]

        def native(tick, loc, bag, stage):
            return dict(event='stock', tick=tick, x=loc[0], z=loc[1], level=0, bank=[], equipment=[], inventory=bag,
                        stage=stage, life=1, hp=70, qp=55)

        prefix = 'Entranan firebird feather - I now have one! '
        result = prefix + 'A cooked lava eel - I now have one! '
        one = result + bench.black.PAGES[1] + ' in Varrock)'
        seven = result + bench.black.PAGES[7]
        entry = prefix + 'I now have a raw lava eel.' if cooking else one
        events = [dict(name='heroes-preflight-result', step='resume', tick=1, questPoints=55, journal='in-progress'),
                  *page(entry, 2), event('heroes-accepted', 3, bag=opening, journal='in-progress'),
                  event('heroes-eel-kit', 4, bag=opening), *page(entry, 5),
                  event('heroes-eel-kit-ready', 6, bag=opening, next=cases.COOK if cooking else 'black-arm',
                        itemId=2148 if cooking else 2149, count=1, source='held', journal='in-progress', objectives=entry)]
        trace = [native(14, start, opening, 1)]
        if cooking:
            x, z = (3019, 3237) if source else (2817, 3444)
            oven = [x+1, z, 0]
            events.extend([event('heroes-eel-cook', 7, bag=opening),
                           action('useItemOnLoc', 8, dict(locId=2728, x=x, z=z, itemSlot=1), item=dict(id=2148)),
                           event('food-cooking', 9, raw=2148, cooked=2149, acquired=1, consumed=1,
                                 tile=[x, z], level=0),
                           event('heroes-eel-conversion', 9, oven, raw=2148, cooked=2149, acquired=1, consumed=1, source='range'),
                           *page(one, 10),
                           event('heroes-eel-cook-ready', 11, oven, next='black-arm', page=one, itemId=2149, count=1,
                                 raw=0, consumed=1, method='range', source='range')])
            trace.append(native(21, oven, cooked, 1))
        here = oven if cooking else start
        events.extend([event('heroes-gang-route', 12, here, step='black-arm'), event('heroes-black-arm', 12, here, partner='peer'),
                       *page(one, 13), event('heroes-gang-journal', 14, here, stage=1, page=one),
                       action('talkToNpc', 16, dict(npcIndex=4), target=dict(id=642)),
                       event('heroes-black-arm-talk', 16, target, id=642, index=4, success=True),
                       action('clickDialogOption', 17, {}, option='Is there any way I can get the rank of master thief?'),
                       *page(seven, 19), event('heroes-gang-journal', 20, target, stage=7, page=seven),
                       event('heroes-black-arm-ready', 20, target, stage=7, page=seven, partner='peer', next='disguise')])
        trace.append(native(30, target, cooked, 7))
        return case, view(1, start, opening), view(21, target, cooked), events, trace, 0, 'peer'

    def test_exact_stock_dialogue_and_same_life(self):
        for cooking in (False, True):
            for source in (False, True):
                args = self.sample(cooking, source)
                verify_outcome(bench.verify(*args), args[0])
                if source:
                    bad = deepcopy(args[0])
                    bad['supplyTarget']['count'] += 1
                    with self.assertRaises(AssertionError):
                        bench.verify(bad, *args[1:])
        for label in ('missing-exchange', 'engine-stage', 'journal', 'partner', 'npc', 'life', 'stock', 'route', 'choice'):
            with self.subTest(label=label), self.assertRaises((AssertionError, IndexError, ValueError)):
                args = self.sample()
                events, trace = args[3:5]
                if label == 'missing-exchange':
                    del trace[1]
                if label == 'engine-stage':
                    trace[-1]['stage'] = 2
                if label == 'journal':
                    bench.named(events, 'quest-journal-read')[-1]['tail'] = 'wrong'
                if label == 'partner':
                    events[-1]['partner'] = 'other'
                if label == 'npc':
                    bench.single(events, 'talkToNpc')['target']['id'] = 644
                if label == 'life':
                    bench.single(events, 'heroes-gang-route')['lifeId'] += 1
                if label == 'stock':
                    bench.single(events, 'heroes-black-arm')['state']['inventory'] = []
                if label == 'route':
                    bench.single(events, 'heroes-gang-route')['step'] = 'phoenix'
                if label == 'choice':
                    bench.single(events, 'clickDialogOption')['option'] = 'Leave'
                bench.verify(*args)


if __name__ == '__main__':
    unittest.main()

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
    import adapter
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
        self.assertIn(['eel-rod', 'eel-fish'], bench.STEPS)
        for pair in cases.ASSIGNMENTS:
            key = '--'.join(pair)
            rows = self.rows[key]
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
                self.assertFalse(cfg['equipment'])
                f = case['fixture']
                bank = [dict(id=2149,count=1)] if name=='eel-2149-bank' else []
                if f.get('firstWithdrawal'):
                    bank = [dict(id=f['itemId'],count=55)]
                self.assertEqual(cfg['bank'], bank)
                self.assertEqual(bench.pack(cfg)[1583], 1)
                self.assertEqual(bench.pack(cfg)[2148], int(first == cases.COOK) + int(name=='eel-2149-recook'))
                self.assertEqual(bench.pack(cfg)[2149], int(first == cases.KIT and name!='eel-2149-bank'))
                if gang == 'phoenix':
                    self.assertEqual(cfg['varps'][146], 10)
                    missing = f['itemId'] if f.get('firstWithdrawal') else f.get('purchase')
                    for rune in (556,558):
                        self.assertEqual(bench.pack(cfg)[rune], 0 if rune == missing else 55)
                    self.assertEqual(bench.pack(cfg)[995], 1000 if 'purchase' in f else 60)
                    self.assertEqual(bench.pack(cfg)[379], 8)
                else:
                    self.assertEqual(cfg['varps'][145], 4)

    def test_dragon_side_plans_bind_real_ingredients_and_reject_wrong_supplies(self):
        rows = self.rows['eel-rod--eel-fish']
        self.assertEqual(len(rows), 12)
        self.assertEqual(len({r['seed'] for r in rows.values()}), len(rows))
        for name, case in rows.items():
            self.assertIs(adapter.additional_route(case), bench)
            seed = adapter.seed_config(case)
            pack = bench.pack(seed)
            self.assertEqual(seed['varps'][188], 1)
            self.assertEqual(seed['equipment'], [dict(id=1540, count=1, slot=5)])
            self.assertEqual(seed['bank'], [])
            self.assertEqual(case['fixture']['start'], cases.WEST if name == 'fish-walk' else cases.SPOT)
            self.assertEqual(pack[313], 2 if name == 'bait-stack' else 1)
            self.assertEqual([pack[k] for k in (1583,1590,2148,2149,229)], [1,1,0,0,0])
            self.assertEqual([pack[k] for k in (1585,1582,307)], [1,0,0] if name == 'eel-1585-held' else [0,1,1])
            self.assertEqual(len(seed['inventory']) == 28, name == 'last-bait')
            if 'supplyTarget' in case:
                bad = deepcopy(case)
                bad['supplyTarget']['count'] += 1
                with self.assertRaises(AssertionError):
                    adapter.seed_config(bad)

    def fishing(self, name):
        case = self.rows['eel-rod--eel-fish'][name]
        cfg = cases.seed(case)
        held = name == 'eel-1585-held'
        initial = [dict(i, slot=n) for n,i in enumerate(cfg['inventory'])]
        coated = [dict(i, id={1582:229,307:1585}.get(i['id'], i['id'])) for i in initial]
        raw = [dict(i, id=2148) if i['id']==313 else i for i in coated]
        page = {str(k):'complete' for k in (7345,7367,7368,7383)}
        page['7363'] = 'in-progress'
        x,z,level = cases.SPOT

        def view(tick, bag):
            return dict(inGame=True, tick=tick, inventory=bag, equipment=cfg['equipment'], questJournal=page,
                        questPoints=55, dialog=dict(isOpen=False), modalInterface=-1, prayers=dict(prayerPoints=99),
                        player=dict(worldX=x, worldZ=z, level=level, hp=70, name='actor', isDead=False, lifeId=3),
                        skills=[dict(name=k,level=v) for k,v in cfg['skills'].items()])

        def event(label, tick, bag, **values):
            state = dict(tick=tick, inventory=deepcopy(bag), equipment=cfg['equipment'], questPoints=55,
                         journal=list(page.items()), modal=-1, dialog=False, player=dict(x=x,z=z,plane=level,hp=70))
            return dict(kind='milestone', name=label, tick=tick, state=state, lifeId=3, questPoints=55,
                        position=dict(x=x,z=z,level=level), **values)

        def action(label, tick, params, **values):
            return dict(name=label, kind='action', outcome='dispatched', before={'tick':tick}, parameters=params, **values)

        def native(tick, bag):
            return dict(event='stock', tick=tick, stage=1, life=1, qp=55, hp=70, level=level, herblore=25,
                        x=x,z=z, inventory=deepcopy(bag), equipment=cfg['equipment'], bank=[])

        journal = dict(kind='check', name='quest-journal-read', component=7363, status='in-progress', outcome='complete')
        trace = [native(10, initial)]
        events = [dict(name='heroes-preflight-result', step='resume', tick=2, questPoints=55, journal='in-progress'),
                  journal.copy(), event('heroes-accepted',3,initial,journal='in-progress'), event('heroes-eel-rod',4,initial)]
        if not held:
            events += [action('useItemOnItem',5,dict(sourceSlot=10,targetSlot=11)),
                       dict(name='heroes-eel-recipe', kind='milestone', tick=6, previous=5, done=True, lifeId=3,
                            source='coat', ids=[1582,307,1585,229], before=[1,1,0,0], after=[0,0,1,1])]
            trace.append(native(15, coated))
        cast = dict(index=7, x=2889, z=9766, tick=10)
        events += [event('heroes-eel-rod-ready',7,coated,next='eel-fish',itemId=1585,count=1,bait=1,
                         source='held' if held else 'coat',baitSource='held'),
                   event('heroes-eel-fish',8,coated),
                   action('interactNpc',10,dict(npcIndex=7,optionIndex=1),option='Bait',target=dict(id=800,reachable=True)),
                   event('heroes-eel-cast',10,coated,npcId=800,optionIndex=1,cast=cast),
                   event('heroes-eel-caught',15,raw,cast=cast,source='taverley',itemId=2148,spent=1,acquired=1),
                   action('clickComponent',16,dict(componentId=7363)),journal.copy(),
                   event('heroes-eel-fish-ready',18,raw,source='taverley',itemId=2148,count=1,bait=0,rod=1,
                         spent=1,next='eel-cook',page='Entranan firebird feather - I now have one! I now have a raw lava eel.')]
        trace.append(native(25, raw))
        return case, view(1, initial), view(19, raw), events, trace, [], [], 0

    def test_native_recipe_must_reach_real_cast_on_same_life(self):
        for name in ('clean', 'eel-1585-coat', 'eel-1585-held', 'eel-2148-taverley'):
            args = self.fishing(name)
            result = bench.finish.verify(*args)
            verify_outcome(result, args[0])
            self.assertEqual(result['checks']['handoff-2']['spent'], 1)
        for label in ('item', 'native', 'handoff', 'life', 'cast', 'slot', 'duplicate', 'account'):
            with self.subTest(label=label), self.assertRaises((AssertionError, IndexError, ValueError)):
                args = self.fishing('eel-1585-coat')
                events, trace = args[3:5]
                if label == 'item':
                    bench.single(events, 'heroes-eel-recipe')['after'][3] = 0
                if label == 'native':
                    trace[1]['inventory'][10]['id'] = 1582
                if label == 'handoff':
                    bench.single(events, 'heroes-eel-rod-ready')['next'] = 'eel-entry'
                if label == 'life':
                    bench.single(events, 'heroes-eel-fish')['lifeId'] += 1
                if label == 'cast':
                    bench.single(events, 'interactNpc')['target']['id'] = 799
                if label == 'slot':
                    bench.single(events, 'useItemOnItem')['parameters']['sourceSlot'] = 1
                if label == 'duplicate':
                    events.insert(5, deepcopy(bench.single(events, 'heroes-eel-recipe')))
                if label == 'account':
                    args[2]['player']['name'] = 'other'
                bench.finish.verify(*args)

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

    def test_kit_bank_retry_must_reach_the_assignment(self):
        args = list(self.sample(False, True))
        args[0] = self.rows['eel-kit--black-arm']['eel-2149-bank']
        before, _, events, native = args[1:5]
        cfg = cases.seed(args[0])
        before['inventory'] = cfg['inventory']
        for name in ('heroes-accepted', 'heroes-eel-kit'):
            bench.single(events,name)['state']['inventory'] = cfg['inventory']
        ready = bench.single(events,'heroes-eel-kit-ready')
        ready.update(source='bank',tick=10)
        ready['state']['tick'] = 10
        def check(name,tick,bag,**extra):
            return dict(kind='check', name=name, tick=tick, lifeId=3,
                        state=dict(ready['state'], tick=tick, inventory=bag), **extra)
        bag = cfg['inventory']
        missed = check('heroes-eel-withdraw', 6, bag, id=2149, acquired=0, confirmed=False,
                       attempt=1, bankBefore=1, bankAfter=1)
        gained = check('heroes-eel-withdraw', 8, ready['state']['inventory'], id=2149, acquired=1, confirmed=True,
                       attempt=2, bankBefore=1, bankAfter=0)
        events[5:5] = [
            check('heroes-eel-bank',4,bag,ids=[2149],stock=cfg['bank'],id=2149,taking=True),
            check('heroes-eel-fault',5,bag,id=2149,itemId=2149,count=1,dispatched=False,success=True,fault='kit-bank'),
            missed, dict(name='bankWithdraw',kind='action',outcome='dispatched',before={'tick':7},parameters={'amount':1}),
            gained,
        ]
        events[10]['before']['tick'] = 9
        native.insert(0, dict(native[0],tick=10,inventory=bag,bank=cfg['bank']))
        result = bench.verify(*args)
        verify_outcome(result,args[0])
        self.assertEqual(result['faults']['I02']['gained'], 8)
        for row, key, value in ((missed,'bankAfter',0),(gained,'attempt',1),(native[1],'bank',cfg['bank'])):
            with self.subTest(key=key), self.assertRaises((AssertionError,ValueError)):
                old = row[key]
                row[key] = value
                try:
                    bench.verify(*args)
                finally:
                    row[key] = old

    def test_nearby_fire_needs_a_real_exchange_and_the_specific_site(self):
        args = list(self.sample(True, True))
        args[0] = self.rows['eel-cook--black-arm']['eel-2149-fire']
        start = args[0]['fixture']['start']
        before, _, events, native = args[1:5]
        before['player'].update(worldX=start[0],worldZ=start[1])
        for name in ('heroes-accepted','heroes-eel-kit','heroes-eel-kit-ready','heroes-eel-cook','heroes-eel-conversion',
                     'heroes-eel-cook-ready','heroes-gang-route','heroes-black-arm'):
            e = bench.single(events,name)
            e['state']['player'].update(x=start[0],z=start[1])
            e['position'].update(x=start[0],z=start[1])
        for row in native[:2]:
            row.update(x=start[0],z=start[1])
        packet = bench.single(events,'useItemOnLoc')
        packet['parameters'].update(locId=2732,x=3245,z=3246)
        bench.single(events,'food-cooking').update(name='heroes-eel-fire',id=2732,x=3245,z=3246,before=1,raw=0,cooked=1)
        bench.single(events,'heroes-eel-conversion').update(source='fire')
        bench.single(events,'heroes-eel-cook-ready').update(source='fire',method='fire')
        result = bench.verify(*args)
        verify_outcome(result,args[0])
        self.assertEqual(result['checks']['source-fire']['site'],[3245,3246])
        packet['parameters']['x'] += 1
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_recooking_requires_loss_before_a_second_conversion(self):
        args = list(self.sample(True, False))
        args[0] = self.rows['eel-cook--black-arm']['eel-2149-recook']
        initial, _, events, trace = args[1:5]
        initial['inventory'].append(dict(id=2148,count=1))
        bench.single(events,'heroes-eel-kit-ready')['count'] = 2
        conversion = bench.single(events,'heroes-eel-conversion')
        packet = bench.single(events,'useItemOnLoc')
        product = deepcopy(conversion['state'])
        product['inventory'].append(dict(id=2148,count=1))
        lost = deepcopy(product)
        lost['inventory'] = [i for i in lost['inventory'] if i['id']!=2149]
        lost['tick'] = 10
        start = events.index(packet)
        first = deepcopy(events[start:events.index(conversion)+1])
        first[-1]['state'] = deepcopy(product)
        for e in events[start:]:
            for field in (e,e.get('state',{}),e.get('before',{})):
                if isinstance(field, dict) and 'tick' in field:
                    field['tick'] += 10
        args[2]['tick'] += 10
        ready = bench.single(events,'heroes-eel-cook-ready')
        ready['source'] = 'recook'
        fault = dict(name='heroes-dungeon-fault',kind='setback',tick=9,lifeId=3,state=product,
                     itemId=2149,fault='cook-loss',dispatched=False,after=dict(lifeId=3,state=lost),
                     drop=dict(id=2149,x=product['player']['x'],z=product['player']['z']))
        events[start:start] = [*first,fault,dict(name='heroes-eel-cooked-lost',kind='setback',state=lost)]
        trace[1:1] = [dict(trace[1],tick=16,inventory=product['inventory']),
                      dict(trace[1],tick=18,inventory=lost['inventory'])]
        result = bench.verify(*args)
        verify_outcome(result,args[0])
        self.assertGreater(result['faults']['I02']['restored']['tick'],fault['tick'])
        fault['drop']['id'] = 2148
        with self.assertRaises(AssertionError):
            bench.verify(*args)

    def test_phoenix_supplies_follow_the_eel_and_precede_the_hideout(self):
        import gang_cases
        from test_gang_solo import GangCases
        solo = GangCases()
        spec = gang_cases.wire_gang_cases(deepcopy(self.spec))
        solo.rows = {'phoenix':{r['id']:r for r in plan(spec,'phoenix',193)}}
        for name in ('556-betty','558-betty','558-aubury','i995-inventory','556-bank','558-bank'):
            case = self.rows['eel-kit--phoenix'][name]
            cfg = cases.seed(case)
            f = case['fixture']
            item = f.get('purchase') or f['itemId']
            bank = f.get('firstWithdrawal')
            _, before, after, events = solo.example('phoenix', name if bank else f'{item}-betty')
            start = case['fixture']['start']
            before['player'].update(worldX=start[0],worldZ=start[1])
            self.assertEqual(bench.pack(before),bench.pack(cfg))
            for frame in (before,after):
                frame['skills'] = [dict(name=k,level=v) for k,v in cfg['skills'].items()]
            after['tick'] += 10
            accepted = bench.single(events, 'heroes-accepted')
            for e in events[events.index(accepted)+1:]:
                e['tick'] += 10
                e['state']['tick'] += 10
                if isinstance(e.get('before'),dict):
                    e['before']['tick'] += 10
            accepted['state']['player'].update(x=start[0],z=start[1])
            def frame(tick):
                return dict(deepcopy(accepted['state']),tick=tick)
            text = "Entranan firebird feather - I now have one! A cooked lava eel - I now have one! " + bench.phoenix.JOURNAL[1]
            events[3:3] = [
                dict(name='heroes-eel-kit',tick=2,lifeId=7,state=frame(2)),
                dict(name='clickComponent',kind='action',outcome='dispatched',parameters=dict(componentId=7363),before=frame(3)),
                dict(name='quest-journal-read',component=7363,status='in-progress',outcome='complete',tail=text),
                dict(name='heroes-eel-kit-ready',tick=4,lifeId=7,state=frame(4),position=dict(x=start[0],z=start[1],level=0),
                     source='held',itemId=2149,count=1,next='phoenix',objectives=text,journal='in-progress',questPoints=55),
                dict(name='heroes-gang-route',step='phoenix',lifeId=7,state=frame(5)),
                dict(name='heroes-phoenix',partner='batest',lifeId=7,state=frame(5)),
            ]
            trace = [dict(event='stock',tick=n,life=1,hp=70,qp=55,stage=stage,level=0,
                          inventory=deepcopy(s['inventory']),equipment=[],bank=[])
                     for n,stage,s in [(10,1,before),(24,1,after),(40,2,after)]]
            if bank:
                trace[0]['bank'] = cfg['bank']
                short = bench.named(events,'heroes-phoenix-runes')[0]
                trace.insert(1,dict(trace[1],tick=20,inventory=deepcopy(short['state']['inventory']),
                                    bank=[dict(id=item,count=45)]))
            elif case['fixture']['source']=='betty':
                phases = ['depleted','empty-open','empty-closed','stocked-open','sold']
                trace.extend(dict(event=phase,tick=20+i,itemId=item,slot=2 if item==556 else 4,stage=1,aubury=0,
                                  betty=946 if i==4 else 1000,carried=55 if i==4 else 0,coins=835 if i==4 else 1000)
                             for i,phase in enumerate(phases))
            else:
                first, second = bench.named(events,'interactNpc')
                del events[events.index(first):events.index(second)]
                second['target']['id'] = 553
                for e in events:
                    if e.get('source') == 'betty':
                        e['source'] = 'aubury'
            args = case,before,after,events,trace,0,'batest'
            result = bench.verify(*args)
            verify_outcome(result,case)
            if bank:
                self.assertEqual(result['faults']['I02']['source'],'bank')
                self.assertEqual(result['checks']['source-bank']['gain']['acquired'],45)
            else:
                self.assertEqual(result['checks']['handoff-2']['sale']['purchase']['itemId'], item)
            trace[1]['inventory'][-1]['count'] = 54
            with self.assertRaises((AssertionError,StopIteration)):
                bench.verify(*args)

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

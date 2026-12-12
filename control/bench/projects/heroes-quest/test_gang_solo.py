"""Isolated gang verifier tests using in-memory frames. These are not gameplay receipts."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1]/'script-project'))
try:
    from main import verify_outcome
    import suite
    import gang_cases as cases
    import gang_solo as bench
    import heroes_seeds
    import world
finally:
    sys.path.pop(0)


class GangCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = suite.load(Path(heroes_seeds.__file__).with_name('suite.json'))
        cls.spec = cases.wire_gang_cases(spec)
        cls.rows = {k:{r['id']:r for r in suite.plan(cls.spec,k,193)}
                    for k in (*cases.SOLO_STEPS,*cases.PAIR_STEPS)}

    def test_idempotent(self):
        self.assertEqual(self.spec, cases.wire_gang_cases(deepcopy(self.spec)))

    def test_named_opposite_roles(self):
        for step in cases.PAIR_STEPS:
            for name in ('clean','outside'):
                case = self.rows[step][name]
                giver, recipient = [cases.make_gang_seed(case,role) for role in ('black-arm','phoenix')]
                key = step in ('give-key','side-key')
                self.assertEqual(giver['varps'][145], 4)
                self.assertEqual(recipient['varps'][146], 10)
                self.assertNotIn(146,giver['varps'])
                self.assertNotIn(145,recipient['varps'])
                self.assertEqual(giver['varps'][188], 11 if key else 12)
                self.assertEqual(recipient['varps'][188], 4 if key else 5)
                self.assertEqual(bench.pack(giver)[1586], int(key))
                self.assertEqual(bench.pack(giver)[1577], 0 if key else 2)
                self.assertTrue(all(i['count']==1 for i in giver['inventory'] if i['id']==1577))
                self.assertEqual(bench.pack(recipient)[1586], int(not key))
                self.assertFalse(bench.pack(recipient)[1577])
                self.assertEqual(bench.pack(recipient)[556],55)
                self.assertEqual(bench.pack(recipient)[558],55)
                self.assertEqual(cases.make_gang_seed(case), giver if step in ('give-key','share-candle') else recipient)
                if name == 'outside':
                    self.assertEqual(giver['position']['x'],2784)
                    self.assertEqual(recipient['position']['x'],2785)

    def test_unsupported_routes_refuse_to_seed(self):
        for step, rows in self.rows.items():
            for row in rows.values():
                if row['fixture'].get('group') in ('phoenix','gang-pair'):
                    self.assertTrue(cases.make_gang_seed(row))
                else:
                    with self.assertRaisesRegex(ValueError,'Pending'):
                        cases.make_gang_seed(row)

    def test_bank_isolates_source(self):
        for step,item,name in [('phoenix',556,'556-bank'),('phoenix',558,'558-bank'),
                               ('straven',1579,'straven-1579-bank')]:
            row = self.rows[step][name]
            seed = bench.seed(row)
            self.assertFalse(bench.pack(seed)[item])
            self.assertEqual(seed['bank'], [dict(id=item,count=row['supplyTarget']['count'])])

    def test_shop_sources_verify_spend_and_delivery(self):
        for key in ('556-aubury', '558-aubury', 'i995-inventory'):
            row = self.rows['phoenix'][key]
            item = row['fixture']['purchase']
            initial = bench.seed(row)
            self.assertFalse(initial['bank'])
            self.assertFalse(bench.pack(initial)[item])
            live = deepcopy(initial)
            live['inventory'].append(dict(id=item,count=55))
            coins = next(e for e in live['inventory'] if e['id']==995)
            coins['count'] -= 165
            trade = dict(kind='action',name='interactNpc',outcome='dispatched',target=dict(id=553),option='Trade')
            buys = [dict(kind='action',name='shopBuy',outcome='dispatched',before=dict(tick=10+n),
                         parameters=dict(slot=2,amount=q)) for n,q in enumerate((10,10,10,10,10,5))]
            stock = dict(name='supply-shop-stock',itemId=item,source='aubury',stock=1000,rowPresent=True,
                         requested=55,coins=1000,price=3,state=dict(tick=9))
            bought = dict(name='supply-shop-purchase',source='aubury',itemId=item,before=0,
                          requested=55,acquired=55,quantity=55,coinsSpent=165,state=dict(tick=17))
            events = [trade,stock,*buys,bought]
            sale = bench.rune_purchase(item,initial,live,events)
            receipt = bench.source_receipt(row,initial,live,events,dict(sale=sale))
            self.assertEqual(receipt['id'],row['supplyTarget']['id'])
            self.assertEqual(receipt['count'],1000 if key=='i995-inventory' else 55)
            coins['count'] += 1
            with self.assertRaises(AssertionError):
                bench.rune_purchase(item,initial,live,events)

    def test_empty_rune_row_only_in_betty_engine(self):
        game = world.HeroesGame.__new__(world.HeroesGame)
        game.account = 'sp123456789'
        command, env = ['bun', 'src/app.ts'], {'LOGIN_SERVER':'false'}
        with patch.object(world.LocalGame, '_spawn') as spawn:
            for name in ('clean', '556-bank', '558-aubury', '556-betty', '558-betty'):
                game.case = self.rows['phoenix'][name]
                for log in ('engine.log', 'task.log'):
                    game._spawn(command, PROJECT, env, log)
                    actual, _, variables, _ = spawn.call_args.args
                    if name.endswith('-betty') and log == 'engine.log':
                        self.assertEqual(actual, ['bun','--preload',PROJECT/'phoenix-rune-stock.ts','src/app.ts'])
                        self.assertEqual(variables, dict(env, HEROES_RUNE_ACTOR=game.account, HEROES_RUNE_ITEM=name[:3]))
                    else:
                        self.assertEqual((actual, variables), (['bun','src/app.ts'], {'LOGIN_SERVER':'false'}))
                self.assertEqual(game.engine_start, (command, PROJECT, env))
        altered = deepcopy(self.rows['phoenix']['556-betty'])
        altered['fixture']['purchase'] = 558
        with self.assertRaises(AssertionError):
            bench.seed(altered)

    def test_betty_requires_empty_aubury_native_sale_and_handoff(self):
        for item,slot in ((556,2), (558,4)):
            case, before, after, events = self.example('phoenix',f'{item}-betty')
            self.assertFalse(bench.pack(before)[item])
            self.assertEqual(bench.pack(after)[item],55)
            self.assertFalse(bench.seed(case)['bank'])
            phases = ['depleted','empty-open','empty-closed','stocked-open','sold']
            trace = [dict(event=phase,tick=20+i,itemId=item,slot=slot,stage=1,aubury=0,
                          betty=946 if i==4 else 1000,carried=55 if i==4 else 0,coins=835 if i==4 else 1000)
                     for i,phase in enumerate(phases)]
            result = bench.verify(case,before,after,events,0,trace)
            verify_outcome(result,case)
            self.assertEqual(result['faults']['I02']['source'],'betty')
            self.assertEqual(result['checks']['handoff-1']['stage'],2)
            with patch.object(bench,'saved_stage',return_value=2):
                bench.reload(type('Game',(),{'directory':PROJECT}),case,after,deepcopy(after))
            for key, change in [('supply-shop-stock',dict(stock=1)), ('interactNpc',dict(target={'id':583})),
                                ('requirement-source-outcome',dict(acquired=1)),
                                ('shopBuy',dict(parameters=dict(slot=0,amount=10))),
                                ('supply-shop-purchase',dict(coinsSpent=164)),
                                ('heroes-phoenix-ready',dict(stage=1))]:
                wrong = deepcopy(events)
                bench.named(wrong,key)[0].update(change)
                with self.subTest(item=item, event=key), self.assertRaises(AssertionError):
                    bench.verify(case,before,after,wrong,0,trace)
            for wrong in ([],trace[1:],trace[:-1]+[dict(trace[-1],carried=54)],
                          [dict(trace[0],aubury=1)]+trace[1:],trace[:-1]+[dict(trace[-1],coins=834)]):
                with self.assertRaises(AssertionError):
                    bench.verify(case,before,after,events,0,wrong)

    def example(self, step, name='clean'):
        case = self.rows[step][name]
        cfg = bench.seed(case)
        bag = cfg['inventory']
        journal = {str(i):'complete' for i in (7345,7367,7368,7383)}
        journal['7363'] = 'in-progress'
        place = case['fixture']['start']
        tick = 1

        def state():
            return dict(inGame=True,tick=tick,player=dict(worldX=place[0],worldZ=place[1],level=place[2],name='sptest',
                        lifeId=7,hp=70,isDead=False),questJournal=journal,questPoints=55,inventory=deepcopy(bag),
                        equipment=[],skills=[dict(name='Mining',level=50)],prayers=dict(prayerPoints=43),
                        dialog=dict(isOpen=False),modalInterface=-1)

        def frame():
            return dict(player=dict(x=place[0],z=place[1],plane=place[2],hp=70),tick=tick,modal=-1,dialog=False,
                        questPoints=55,inventory=deepcopy(bag),equipment=[],journal=list(journal.items()))

        def log(label,kind='check',**data):
            events.append(dict(name=label,kind=kind,lifeId=7,tick=tick,state=frame(),**data))

        def action(label,**data):
            log(label,'action',outcome='dispatched',before=frame(),**data)

        def read(j):
            nonlocal tick
            page = bench.JOURNAL[j]
            action('clickComponent',parameters={'componentId':7363})
            tick += 1
            log('quest-journal-read',component=7363,status='in-progress',outcome='complete',tail=page)
            log('heroes-gang-journal',stage=j,page=page)
            return page

        initial = state()
        events = []
        log('heroes-preflight-result',step='resume',journal='in-progress',questPoints=55)
        log('quest-journal-read',component=7363,status='in-progress',outcome='complete')
        log('heroes-accepted','milestone',journal='in-progress')
        j, _, successor, stage = cases.SOLO[step]
        read(j)
        if step == 'phoenix':
            item = case['fixture'].get('purchase') or case['fixture']['itemId']
            bank = case['fixture'].get('firstWithdrawal')
            if bank:
                tick += 1
                log('heroes-phoenix-short-withdrawal','setback',itemId=item,slot=0,requested=55,amount=10,bankBefore=55)
                for held,got in ((0,10),(10,45)):
                    action('bankWithdraw',parameters=dict(slot=0,amount=got))
                    tick += 1
                    if held:
                        bag[-1]['count'] += got
                    else:
                        bag.append(dict(id=item,count=got))
                    log('heroes-phoenix-runes',source='bank',itemId=item,slot=0,requested=55-held,before=held,
                        acquired=got,remaining=55-held-got,bankBefore=55-held,bankAfter=55-held-got,
                        success=held>0,partial=held==0)
            slot = {556:2,558:4}[item]
            for source, npc in ([] if bank else [('aubury',553),('betty',583)]):
                tick += 2
                action('interactNpc',target=dict(id=npc),option='Trade')
                tick += 1
                log('supply-shop-stock',source=source,itemId=item,stock=0 if npc==553 else 1000,
                    rowPresent=True,requested=55,coins=1000,price=3)
                if npc==583:
                    for quantity in (10,10,10,10,10,5):
                        action('shopBuy',parameters=dict(slot=slot,amount=quantity))
                        tick += 1
                    bag.append(dict(id=item,count=55))
                    next(i for i in bag if i['id']==995)['count'] -= 165
                    log('supply-shop-purchase',source=source,itemId=item,before=0,
                        requested=55,acquired=55,quantity=55,coinsSpent=165)
                count = bench.items(bag)[item]
                log('requirement-source-outcome',source=source,itemId=item,before=0,after=count,target=55,requested=55,
                    remaining=55-count,acquired=count,outcome='complete' if count else 'failed')
            (x,z),place,landing = bench.DOORS[1754]
            action('interactLoc',parameters=dict(locId=1754,x=x,z=z,optionIndex=1))
            log('heroes-phoenix-cross',id=1754,x=x,z=z,entering=True,useKey=False,success=True)
            tick += 1
            place = landing
            log('heroes-phoenix-crossed','milestone',id=1754,entering=True)
            place = [3246,9781,0]
            action('talkToNpc',parameters=dict(npcIndex=22),target=dict(id=644))
            log('heroes-phoenix-talk',npc=644,index=22,success=True)
            tick += 1
            read(stage)
        elif step == 'side-room':
            for loc in (2628,2629,2622):
                (x,z),place,landing = bench.DOORS[loc]
                key = loc==2622
                args = dict(locId=loc,x=x,z=z)
                if key:
                    action('useItemOnLoc',parameters=args,item=dict(id=1586,count=1))
                else:
                    action('interactLoc',parameters=dict(args,optionIndex=1))
                log('heroes-phoenix-cross',id=loc,x=x,z=z,entering=True,useKey=key,success=True)
                tick += 1
                place = landing
                log('heroes-phoenix-crossed','milestone',id=loc,entering=True)
            place = [2780,3198,0]
        elif step == 'phoenix-outbound':
            voyage = dict(direction='outbound',gang='phoenix')
            route = dict(voyage,route='brimhaven')
            log('heroes-gang-fare',target=60,before=60,coins=60,**voyage)
            action('talkToNpc',parameters=dict(npcIndex=92),target=dict(id=381))
            log('heroes-gang-sailor',id=381,index=92,coins=60,command='talkToNpc',success=True,**route)
            tick += 8
            place = [2775,3234,1]
            next(i for i in bag if i['id']==995)['count'] = 30
            log('heroes-gang-deck','milestone',source='paid',coins=30,cost=30,beforeCoins=60,**route)
            action('interactLoc',parameters=dict(x=2774,z=3234,locId=2088,optionIndex=1))
            log('heroes-gang-plank',coins=30,x=2774,z=3234,id=2088,success=True,**route)
            tick += 2
            place = [2772,3234,0]
            log('heroes-gang-ashore','milestone',coins=30,cost=30,beforeCoins=60,**route)
            place = [2793,3188,0]
            page = read(stage)
            log('heroes-gang-travel-ready','milestone',step=step,stage=stage,page=page,next=successor,
                route='brimhaven',coins=30,cost=30)
            return case,initial,state(),events
        else:
            npc = 644 if step=='straven' else 793
            action('talkToNpc',parameters=dict(npcIndex=22),target=dict(id=npc))
            log('heroes-phoenix-talk',npc=npc,index=22,success=True)
            tick += 1
            if step=='straven':
                next(i for i in bag if i['id']==1577)['id'] = 1579
            else:
                action('clickDialogOption',option='Do you sell Gherkins?')
            read(stage)
            if step=='straven':
                log('heroes-straven-exchange',source='exchange',candles=1,gained=1,spent=1,stage=6)
        stock = bench.items(bag)
        log('heroes-'+step+'-ready','milestone',stage=stage,next=successor,partner='batest',questPoints=55,
            position=dict(x=place[0],z=place[1],level=0),air=55,mind=55,meals=8,key=stock[1586],
            candles=stock[1577],armband=stock[1579],source='exchange' if step=='straven' else None)
        return case,initial,state(),events

    def test_partial_rune_bank_requires_balance_and_residual_before_entry(self):
        for item in (556,558):
            case, before, after, events = self.example('phoenix',f'{item}-bank')
            result = bench.verify(case,before,after,events,0)
            verify_outcome(result,case)
            proof = result['checks']['source-bank']
            self.assertEqual([proof[key]['acquired'] for key in ('partial','gain')], [10,45])
            for label, n, change in [('heroes-phoenix-short-withdrawal',0,dict(amount=11)),
                                     ('bankWithdraw',0,dict(parameters=dict(slot=1,amount=10))),
                                     ('bankWithdraw',1,dict(parameters=dict(slot=0,amount=44))),
                                     ('heroes-phoenix-runes',0,dict(bankAfter=44)),
                                     ('heroes-phoenix-runes',0,dict(partial=False)),
                                     ('heroes-phoenix-runes',1,dict(remaining=1)),
                                     ('heroes-phoenix-runes',1,dict(lifeId=8))]:
                wrong = deepcopy(events)
                bench.named(wrong,label)[n].update(change)
                with self.subTest(item=item, label=label, change=change), self.assertRaises(AssertionError):
                    bench.verify(case,before,after,wrong,0)
            wrong = deepcopy(events)
            last = bench.named(wrong,'bankWithdraw')[-1]
            wrong.insert(wrong.index(last),dict(last,name='shopBuy'))
            with self.assertRaises(AssertionError):
                bench.verify(case,before,after,wrong,0)

    def test_real_effect_requirements(self):
        for step,name in [('alfonse','clean'),('side-room','clean'),('phoenix-outbound','alternate-departure'),
                          ('straven','straven-1579-exchange')]:
            case, before, after, events = self.example(step,name)
            verify_outcome(bench.verify(case,before,after,events,0),case)
            if step=='alfonse':
                bench.single(events,'clickDialogOption')['option'] = 'Shop'
            elif step=='side-room':
                bench.single(events,'useItemOnLoc')['item']['id'] = 1588
            elif step=='phoenix-outbound':
                bench.single(events,'heroes-gang-ashore')['cost'] = 60
            else:
                bench.single(events,'heroes-straven-exchange')['spent'] = 0
            with self.assertRaises(AssertionError):
                bench.verify(case,before,after,events,0)

    def test_equal_journal_pages_still_need_a_read_after_the_final_click(self):
        case, before, after, events = self.example('alfonse')
        first = bench.named(events, 'quest-journal-read')[1]
        events[1] = deepcopy(first)
        bench.verify(case, before, after, events, 0)
        del events[next(i for i, e in enumerate(events) if e is first)]
        with self.assertRaisesRegex(AssertionError, 'after the last Heroes click'):
            bench.verify(case, before, after, events, 0)

    def test_no_false_journal_or_reload(self):
        case,before,after,events = self.example('alfonse')
        bench.named(events,'heroes-gang-journal')[-1]['page'] = bench.JOURNAL[2]
        with self.assertRaises(AssertionError):
            bench.verify(case,before,after,events,0)
        with patch.object(bench,'saved_stage',return_value=2):
            with self.assertRaises(AssertionError):
                bench.reload(type('Game',(),{'directory':PROJECT}),case,after,after)

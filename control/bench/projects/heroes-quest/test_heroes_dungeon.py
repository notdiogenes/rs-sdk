"""Deterministic Taverley evidence checks. No world or game process."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0,str(PROJECT.parents[1]/'script-project'))
try:
    from main import verify_outcome
    from suite import plan
    import dungeon_cases as cases
    import eel_finish_cases as finish
    import heroes_dungeon as bench
finally:
    sys.path.pop(0)


class DungeonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = json.loads((PROJECT/'suite.json').read_text())
        cls.plans = {key:{c['id']:c for c in plan(cls.spec,key,193)} for key in cases.COHORTS}

    def test_rebuild_starts_and_key_bypasses(self):
        self.assertEqual(cases.build(deepcopy(self.spec)),self.spec)
        bypasses = []
        for key,rows in self.plans.items():
            coverage = self.spec['cohorts'][key]['coverage']
            self.assertEqual({code for code,value in coverage.items() if value=='apply'},
                             {code for row in rows.values() for code in row['scenarios']})
            for row in rows.values():
                f = row['fixture']
                self.assertEqual(f['group'],'dungeon')
                seed = cases.seed(row)
                self.assertEqual(seed['varps'][188],1)
                self.assertEqual(bench.pack(seed)[1583],1)
                self.assertEqual(list(seed['position'].values()),f['start'])
                if f.get('bypass'):
                    bypasses.append(row['id'])
                    self.assertEqual(key,cases.KEY)
                    self.assertFalse(bench.pack(seed)[1590] or bench.pack(seed)[1591])
                    self.assertEqual(bench.items(seed['bank']),{1590 if f['source']=='bank' else 313:1})
                    self.assertEqual(bench.pack(seed)[313],int(f['source']=='bank'))
                    tampered = deepcopy(row)
                    tampered['fixture']['start']=cases.INSIDE
                    with self.assertRaises(AssertionError):
                        cases.seed(tampered)
                else:
                    self.assertNotIn(1590,bench.items(seed['bank']))
                if f.get('deaths'):
                    self.assertEqual(bench.items(seed['bank'])[1583],f['deaths'] if f['banked'] else 0)
                if len(row['steps'])==2:
                    self.assertNotIn('R01',row['scenarios'])
        self.assertEqual(set(bypasses),{'eel-1590-bank','eel-1590-spawn-m45-152-0-20-38'})

    def example(self,key,source=None):
        case = self.plans[key]['eel-1590-'+source if source else 'clean']
        cfg = cases.seed(case)
        pos = case['fixture']['start']
        skills = [dict(name='Mining',level=50),dict(name='Herblore',level=25)]
        quests = {k:'complete' for k in ('7345','7367','7368','7383')}
        quests['7363'] = 'in-progress'
        bag = [dict(i,slot=n) for n,i in enumerate(cfg['inventory'])]
        gear,stock = cfg['equipment'],deepcopy(cfg['bank'])
        initial = dict(inGame=True,tick=1,player=dict(worldX=pos[0],worldZ=pos[1],level=0,hp=70,isDead=False,lifeId=3),
                       questJournal=quests,questPoints=55,dialog=dict(isOpen=False),modalInterface=-1,
                       prayers=dict(prayerPoints=99),skills=skills,inventory=deepcopy(bag),equipment=gear)
        events = [dict(kind='check',name='heroes-preflight-result',tick=2,step='resume',questPoints=55,
                       journal='in-progress'),dict(kind='check',name='quest-journal-read',component=7363,
                       status='in-progress',outcome='complete'),dict(kind='milestone',name='heroes-accepted',
                       tick=3,lifeId=3,journal='in-progress')]
        trace,native = [],[]
        tick = 4

        def observe():
            trace.append(dict(event='stock',tick=tick+80,stage=1,qp=55,life=1,hp=70,herblore=25,
                              inventory=deepcopy(bag),bank=deepcopy(stock),equipment=gear,x=pos[0],z=pos[1],level=0))

        def snapshot():
            return dict(tick=tick,questPoints=55,player=dict(x=pos[0],z=pos[1],plane=0,hp=70),
                        journal=[['7363','in-progress']],inventory=deepcopy(bag),equipment=gear,modal=-1,dialog=False)

        def label(name,**data):
            counts = bench.items(bag)
            events.append(dict(kind='check',name='heroes-eel-'+name,tick=tick,lifeId=3,state=snapshot(),
                               questPoints=55,position=dict(x=pos[0],z=pos[1],level=0),shield=1540,rod=counts[1585],
                               bait=counts[313],jail=counts[1591],dusty=counts[1590],freeSlots=28-len(bag),
                               meals=counts[379],**data))

        def action(name,params,**data):
            events.append(dict(kind='action',name=name,parameters=params,before=snapshot(),outcome='dispatched',**data))

        def cross(id,x,z,approach,landing,use=False):
            nonlocal tick,pos
            pos = approach
            tick += 3
            if use:
                item = 1590 if id==2623 else 1591
                slot = next(r['slot'] for r in bag if r['id']==item)
                action('useItemOnLoc',dict(locId=id,x=x,z=z,itemSlot=slot),item=dict(id=item))
                label('cross',id=id,x=x,z=z,itemSlot=slot,itemId=item,success=True)
            else:
                action('interactLoc',dict(locId=id,x=x,z=z,optionIndex=1))
                label('cross',id=id,x=x,z=z,optionIndex=1,success=True)
            tick += 3
            pos = landing
            label('landing',id=id,x=x,z=z)

        observe()
        if source:
            banked = source=='bank'
            item = 1590 if banked else 313
            if not banked:
                label('fish')
                label('resupply',reason='missing rod or bait')
                ground = dict(itemId=1590,x=2900,z=9766)
                label('fault',fault='key-spawn',dispatched=False,success=False,**ground)
                events[-1]['name']='heroes-dungeon-fault'
                label('key-pickup',success=False,**ground)
                tick += 6
                action('pickupItem',ground)
                label('key-pickup',success=True,**ground)
                tick += 2
                bag.append(dict(id=1590,count=1,slot=len(bag)))
                observe()
                native.append(dict(event='dusty-spawn',stage=1,qp=55,worn=1,held=0,stored=0,tick=tick+80,
                                   before=0,after=1,bank=0,active=False,respawn=150,level=0,count=1,**ground))
                label('key-spawn',source=source,before=0,after=1,**ground)
                cross(2623,2924,9803,finish.WEST,finish.EAST)
                label('gate-east')
                cross(2143,2889,9831,cases.EAST,[2888,9831,0])
                cross(1755,2884,9797,cases.BELOW,cases.TOP)
                label('surface')
            else:
                label('entry')
                label('shield-ready',itemId=1540,source='worn',count=1,wornSlot=5)
            label('bank',ids=[1590,1591] if banked else [313],id=item,taking=True,stock=deepcopy(stock))
            if banked:
                label('fault',fault='withdraw',dispatched=False,success=True,itemId=item,count=1)
                events[-1]['name']='heroes-dungeon-fault'
                tick += 2
                label('withdraw',id=item,attempt=1,bankBefore=1,bankAfter=1,acquired=0,confirmed=False)
            action('bankWithdraw',dict(amount=1))
            tick += 2
            bag.append(dict(id=item,count=1,slot=len(bag)))
            stock.clear()
            observe()
            label('withdraw',id=item,attempt=1+int(banked),bankBefore=1,bankAfter=0,acquired=1,confirmed=True)
            if not banked:
                label('rod-ready',baitSource='bank')
                label('entry')
                label('shield-ready',itemId=1540,source='worn',count=1,wornSlot=5)
            cross(1759,2884,3397,cases.TOP,cases.BELOW)
            cross(2143,2889,9831,[2888,9831,0],cases.EAST)
            label('entry-ready',source='worn',keySource='bank' if banked else 'held',next='eel-gate')
            label('gate')
            cross(2623,2924,9803,finish.EAST,finish.WEST,True)
            label('gate-ready',source='dusty-key',next='eel-fish')
        for stage in ([] if source else case['steps']):
            label(stage[4:])
            tick += 1
            if stage==cases.ENTRY:
                label('shield-ready',itemId=1540,source='worn',count=1,wornSlot=5)
                cross(1759,2884,3397,cases.TOP,cases.BELOW)
                cross(2143,2889,9831,[2888,9831,0],cases.EAST)
                label('entry-ready',source='worn',keySource='missing',next=cases.JAIL)
            elif stage==cases.JAIL:
                pos = cases.JAILER
                attack = tick
                action('interactNpc',dict(npcIndex=81,optionIndex=2),target=dict(id=201))
                label('jailer-attack',npcId=201,index=81,success=True)
                tick += 5
                target = dict(npcId=201,index=81,x=2933,z=9693,level=0)
                label('jailer-defeat',**target,attackTick=attack,killTick=tick,damage=10,evidence='server_credit')
                ground = dict(itemId=1591,x=2933,z=9693)
                row = dict(stage=1,qp=55,held=0,worn=1,stored=0,attempt=1)
                native.extend([dict(event='credit',tick=80,**row,**target),
                               dict(event='drop',tick=80,**row,count=1,level=0,**ground),
                               dict(event='pickup',tick=82,**dict(row,held=1),active=False,level=0,
                                    before=0,after=1,**ground)])
                action('pickupItem',ground)
                label('jail-pickup',index=81,success=True,**ground)
                tick += 2
                bag.append(dict(id=1591,count=1,slot=len(bag)))
                observe()
                label('jail-received',source='jailer',index=81,before=0,after=1,scanTick=tick-2,**ground)
                cross(2631,2931,9690,cases.OUTSIDE,cases.INSIDE,True)
                label('jail-ready',source='jailer',next=cases.KEY,itemId=1591,count=1)
            else:
                action('talkToNpc',dict(npcIndex=34),target=dict(id=798))
                label('velrak',id=798,index=34,optionIndex=1,success=True)
                for choice in bench.VELRAK:
                    tick += 2
                    action('clickDialogOption',{},option=choice)
                tick += 3
                bag.append(dict(id=1590,count=1,slot=len(bag)))
                observe()
                label('key-received',itemId=1590,before=0,after=1,source='velrak')
                cross(2631,2931,9690,cases.INSIDE,cases.OUTSIDE)
                label('key-ready',source='velrak',next='eel-gate',itemId=1590,count=1)
        live = deepcopy(initial)
        live.update(tick=tick+1,inventory=deepcopy(bag))
        live['player'].update(worldX=pos[0],worldZ=pos[1])
        return case,initial,live,events,trace,native,[],[],0

    def test_boundary_inventory_and_protected_starts(self):
        for key in (cases.ENTRY,cases.KIT,cases.ROD,cases.JOURNEY):
            room = [c for c in self.plans[key].values() if 'I01' in c['scenarios']]
            self.assertEqual({c['fixture']['slots'] for c in room},{0,1,2,3,4})
            for case in room:
                self.assertEqual(len(cases.seed(case)['inventory']),28-case['fixture']['slots'])
        for key in (cases.ENTRY,cases.JAIL,cases.KEY):
            closed = self.plans[key]['room-0']
            self.assertEqual(closed['outcome'],'block')
            self.assertTrue(closed['fixture']['protected'])
            self.assertFalse(bench.pack(cases.seed(closed))[1511])

    def test_live_shaped_handoffs(self):
        for key in (cases.ENTRY,cases.JAIL,cases.KEY,cases.JOURNEY,cases.CELL):
            with self.subTest(key=key):
                args = self.example(key)
                verify_outcome(bench.verify(*args),args[0])

    def test_dusty_key_bypasses_prove_distinct_sources_and_real_crossing(self):
        for source in ('bank','spawn-m45-152-0-20-38'):
            with self.subTest(source=source):
                args = self.example(cases.KEY,source)
                verify_outcome(bench.verify(*args),args[0])
                for tamper in ('source','stock','fault','landing','item','native'):
                    with self.subTest(tamper=tamper):
                        bad = deepcopy(args)
                        events,trace,native = bad[3:6]
                        if tamper=='source':
                            bench.single(events,'heroes-eel-entry-ready')['keySource']='missing'
                        elif tamper=='stock':
                            trace[1]['bank']=[] if native else trace[0]['bank']
                        elif tamper=='fault':
                            bench.single(events,'heroes-dungeon-fault')['dispatched']=True
                        elif tamper=='landing':
                            events.remove(bench.named(events,'heroes-eel-landing')[-1])
                        elif tamper=='item':
                            bench.single(events,'useItemOnLoc')['item']['id']=1591
                        elif native:
                            native[0]['respawn']=0
                        else:
                            native.append(dict(event='dusty-spawn'))
                        with self.assertRaises((AssertionError,IndexError,ValueError)):
                            bench.verify(*bad)

    def test_wrong_cell_wrong_item_or_assumed_landing_rejected(self):
        for name in ('duplicate','item','landing','slot'):
            with self.subTest(name=name):
                args = self.example(cases.JAIL)
                packet = bench.single(args[3],'useItemOnLoc')
                if name=='duplicate':
                    packet['parameters']['z']=9694
                elif name=='item':
                    packet['item']['id']=1590
                elif name=='landing':
                    bench.single(args[3],'heroes-eel-landing')['state']['player']['z']=9690
                else:
                    packet['parameters']['itemSlot']=0
                with self.assertRaises((AssertionError,IndexError)):
                    bench.verify(*args)

    def test_jailer_credit_must_match_actual_drop(self):
        for row,field,value in ((0,'index',82),(0,'npcId',200),(1,'x',2932),(2,'held',0),(2,'active',True)):
            with self.subTest(field=field):
                args = self.example(cases.JOURNEY)
                args[5][row][field]=value
                with self.assertRaises(AssertionError):
                    bench.verify(*args)

    def test_velrak_dialogue_and_prior_handoff_required(self):
        args = self.example(cases.CELL)
        bench.named(args[3],'clickDialogOption')[-1]['option']='No thanks.'
        with self.assertRaises(AssertionError):
            bench.verify(*args)
        args = self.example(cases.CELL)
        bench.single(args[3],'heroes-eel-key')['state']['inventory'].pop()
        with self.assertRaises(AssertionError):
            bench.verify(*args)

"""In-memory adjacent-stage regression fixtures. No account, world or receipt is created."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0,str(PROJECT.parents[1]/'script-project'))
try:
    from main import verify_outcome
    import suite
    import gang_solo as solo
    import phoenix_pairs as pairs
    import heroes_phoenix_pairs as bench
finally:
    sys.path.pop(0)


class PhoenixPairs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = pairs.build(suite.load(PROJECT/'suite.json'))
        cls.rows = {k:suite.plan(cls.spec,k,193) for k in pairs.COHORTS}

    def test_manifest_preserves_earlier_steps(self):
        original = suite.load(PROJECT/'suite.json')
        self.assertEqual(self.spec,pairs.build(deepcopy(self.spec)))
        for steps in pairs.STEPS:
            for step in steps:
                self.assertEqual(self.spec['cohorts'][step],original['cohorts'][step])
            for row in self.rows['--'.join(steps)]:
                if row['fixture'].get('pending'):
                    with self.assertRaisesRegex(ValueError,'Pending'):
                        pairs.seed(row)
                else:
                    seed = pairs.seed(row)
                    self.assertEqual(seed['varps'][188],solo.SOLO[steps[0]][0])
                    self.assertEqual(seed['varps'][146],10)
                    self.assertEqual(solo.pack(seed)[1577],int(steps[0]=='phoenix-return'))

    def example(self, row):
        cfg = pairs.seed(row)
        pack = cfg['inventory']
        pos = row['fixture']['start']
        quests = {str(i):'complete' for i in (7345,7367,7368,7383)}
        quests['7363'] = 'in-progress'
        tick = 1
        events = []

        def state():
            return dict(tick=tick,inGame=True,player=dict(name='sptest',worldX=pos[0],worldZ=pos[1],level=pos[2],
                        hp=70,isDead=False,lifeId=4),inventory=deepcopy(pack),equipment=[],questPoints=55,
                        questJournal=quests,dialog=dict(isOpen=False),modalInterface=-1,prayers=dict(prayerPoints=43),
                        skills=[dict(name='Mining',level=50)])

        def frame():
            return dict(player=dict(x=pos[0],z=pos[1],plane=pos[2],hp=70),tick=tick,modal=-1,dialog=False,
                        questPoints=55,inventory=deepcopy(pack),equipment=[],journal=list(quests.items()))

        def emit(label,kind='check',**data):
            events.append(dict(name=label,kind=kind,lifeId=4,tick=tick,state=frame(),**data))

        def action(label,**data):
            emit(label,'action',outcome='dispatched',before=frame(),**data)

        def read(stage):
            nonlocal tick
            action('clickComponent',parameters=dict(componentId=7363))
            tick += 1
            page = solo.JOURNAL[stage]
            emit('quest-journal-read',component=7363,outcome='complete',status='in-progress',tail=page)
            emit('heroes-gang-journal',stage=stage,page=page)
            return page

        def door(loc):
            nonlocal pos,tick
            (x,z),pos,landing = solo.DOORS[loc]
            action('interactLoc',parameters=dict(x=x,z=z,locId=loc,optionIndex=1))
            emit('heroes-phoenix-cross',id=loc,x=x,z=z,entering=loc!=2405,useKey=False,success=True)
            pos = landing
            tick += 1
            emit('heroes-phoenix-crossed','milestone',id=loc,entering=loc!=2405)

        initial = state()
        emit('heroes-preflight-result',step='resume',journal='in-progress',questPoints=55)
        emit('quest-journal-read',component=7363,outcome='complete',status='in-progress')
        emit('heroes-accepted','milestone',journal='in-progress')
        for step in row['steps']:
            start,_,successor,final = solo.SOLO[step]
            emit('heroes-gang-route','decision',step=step)
            emit('heroes-'+step,'phase')
            read(start)
            if step in solo.TRAVEL:
                direction = step.split('-')[-1]
                if direction == 'outbound' and pos[1] > 9700:
                    door(2405)
                route = dict(direction=direction,gang='phoenix')
                sailors,deck,plank,shore = solo.SAILINGS[direction,'brimhaven']
                coins = next(i for i in pack if i['id']==995)
                total = coins['count']
                emit('heroes-gang-fare',target=total,before=total,coins=total,**route)
                route['route'] = 'brimhaven'
                action('talkToNpc',parameters=dict(npcIndex=92),target=dict(id=sailors[0]))
                emit('heroes-gang-sailor',id=sailors[0],index=92,coins=total,command='talkToNpc',success=True,**route)
                tick += 8
                pos = deck
                coins['count'] -= 30
                if not coins['count']:
                    pack.remove(coins)
                emit('heroes-gang-deck','milestone',source='paid',coins=total-30,cost=30,beforeCoins=total,**route)
                x,z = [a + (b-a)//3 for a,b in zip(deck[:2],shore[:2])]
                action('interactLoc',parameters=dict(x=x,z=z,locId=plank,optionIndex=1))
                emit('heroes-gang-plank',coins=total-30,x=x,z=z,id=plank,success=True,**route)
                tick += 2
                pos = shore
                emit('heroes-gang-ashore','milestone',coins=total-30,cost=30,beforeCoins=total,**route)
                if direction == 'return':
                    door(1754)
                pos = solo.TRAVEL[step][2]
                page = read(final)
                emit('heroes-gang-travel-ready','milestone',step=step,stage=final,page=page,next=successor,
                     route='brimhaven',coins=total-30,cost=30)
                continue
            if step=='phoenix':
                if pos[1] < 9700:
                    door(1754)
                pos = [3246,9781,0]
            if step=='charlie':
                door(2628)
            npc = {'phoenix':644,'straven':644,'alfonse':793,'charlie':794}[step]
            action('talkToNpc',parameters=dict(npcIndex=22),target=dict(id=npc))
            emit('heroes-phoenix-talk',npc=npc,index=22,success=True)
            tick += 1
            action('clickDialogOption',option='Click here to continue')
            if step=='alfonse':
                action('clickDialogOption',option='Do you sell Gherkins?')
            if step=='charlie':
                action('clickDialogOption',option="I'm looking for a gherkin...")
                action('clickDialogOption',option="I want to steal Scarface Pete's candlesticks.")
            if step=='straven':
                next(i for i in pack if i['id']==1577)['id'] = 1579
            read(final)
            if step=='straven':
                emit('heroes-straven-exchange',source='exchange',candles=1,gained=1,spent=1,stage=6)
            stock = solo.items(pack)
            emit('heroes-'+step+'-ready','milestone',stage=final,next=successor,partner='batest',questPoints=55,
                 position=dict(x=pos[0],z=pos[1],level=0),air=55,mind=55,meals=8,key=stock[1586],
                 candles=stock[1577],armband=stock[1579],source='exchange' if step=='straven' else None)
        return initial,state(),events

    def test_every_supported_pair(self):
        for rows in self.rows.values():
            for row in rows:
                if row['fixture'].get('pending'):
                    continue
                with self.subTest(step=row['steps'],case=row['id']):
                    initial,live,events = self.example(row)
                    result = bench.verify(row,initial,live,events,0,'batest')
                    verify_outcome(result,row)
                    self.assertEqual([h['step'] for h in result['handoffs']],row['steps'])

    def test_reject_breaks_between_handoffs(self):
        row = next(c for c in self.rows['phoenix-return--straven'] if c['id']=='clean')
        for fault in ('location','items','life','fare','journal','no-reread','delivery','other-controller','missing-stage'):
            initial,live,events = self.example(row)
            route = solo.named(events,'heroes-gang-route')[1]
            if fault == 'location':
                route['state']['player']['z'] += 1
            elif fault == 'items':
                route['state']['inventory'].pop()
            elif fault == 'life':
                route['lifeId'] += 1
            elif fault == 'fare':
                solo.single(events,'heroes-gang-deck')['cost'] = 60
            elif fault == 'journal':
                solo.named(events,'heroes-gang-journal')[-1]['page'] = solo.JOURNAL[5]
            elif fault == 'no-reread':
                events.remove(solo.named(events,'heroes-gang-journal')[1])
            elif fault == 'delivery':
                solo.single(events,'heroes-straven-exchange')['spent'] = 0
            elif fault == 'other-controller':
                events.insert(events.index(route),solo.single(events,'heroes-preflight-result'))
            else:
                events.remove(route)
            with self.subTest(fault=fault), self.assertRaises(AssertionError):
                bench.verify(row,initial,live,events,0,'batest')
        with patch.object(bench,'saved_stage',return_value=5):
            with self.assertRaises(AssertionError):
                bench.reload(type('Game',(),{'directory':PROJECT}),row,live,live)

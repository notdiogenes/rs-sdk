"""Offline verifier unit data only. No local world, no generated gameplay receipts."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from pickaxe_rolls import TRAILS, POSSESSED, stimulus, verify_rolls


def _sample(source,item):
    spec = stimulus(source,item)
    trace = []
    def event(event,tick,carried=0,**extra):
        trace.append(dict(name='heroes-pickaxe-roll',event=event,kind=spec['kind'],stage=1,itemId=item,
                          tick=tick,carried=carried,**extra))
    gain = dict(itemId=item, source=source, before=0,remaining=0,acquired=1,after=1,outcome='complete',
                state={'tick':21},resultState={'tick':40})
    action = dict(kind='action',outcome='dispatched',before={'tick':35,'player':{'plane':0}},after={'tick':36})
    if source=='trail-reward':
        casket,tier,steps,chance,size,hit = TRAILS[item]
        reward = '[proc,trail_clue_'+tier+'_reward]'
        normal = '[proc,trail_clue_'+tier+'_normal]'
        event('roll',1,script=reward,bound=3,rolled=1,selected=0,caskets=0,progress=steps,reward=0)
        for n in range(steps-2):
            event('roll',1,script=reward,bound=chance,rolled=7,selected=1)
            event('roll',1,script=normal,bound=size,rolled=4,selected=hit if not n else 0)
        event('window',1,progress=0,modal=6960,reward=1,caskets=0)
        event('transfer',2,carried=1,before=0,progress=0,reward=0,caskets=0)
        action.update(name='useInventoryItem',item={'id':casket})
    else:
        dwarf = source=='dwarf'
        script = '[label,dwarf_drop_table]' if dwarf else '[ai_queue3,possessed_pickaxe]'
        npc = 118 if dwarf else 1536
        for n in (1,2):
            event('credit',n,script=script,attempt=n,npcId=npc,index=n,x=n,z=9,level=0)
            event('roll',n,script=script,attempt=n,bound=128 if dwarf else 500,rolled=45,
                  selected=(13 if dwarf else 0) if n==1 else (0 if dwarf else POSSESSED[item]))
            event('drop',n,attempt=n,dropId=(1139 if dwarf else 1267) if n==1 else item,count=1,x=n,z=9,level=0)
        event('pickup',3,dropId=item,x=2,z=9,level=0,carried=1,before=0,active=False)
        for n in (1,2):
            trace.append(dict(name='interactNpc',kind='action',outcome='dispatched',parameters={'npcIndex':n},
                              target={'id':npc},before={'tick':n*14-3}))
            trace.append(dict(name='pickaxe-drop',source=source,itemId=item,npcId=npc,index=n,x=n,z=9,
                              available=n==2,state={'tick':n*14,'player':{'plane':0}}))
        trace.append(dict(name='requirement-source-outcome',goal='pickaxe',source=source,itemId=item,outcome='failed',
                          state={'tick':6},resultState={'tick':17},before=0,after=0,acquired=0,remaining=1))
        action.update(name='pickupItem',parameters=dict(itemId=item,x=2,z=9))
    return [source,item,trace,action,gain]


def _crab(item):
    _,_,rows,action,gain = _sample('dwarf',1265)
    gain.update(itemId=item,source='rock-crab')
    for row in rows:
        if 'itemId' in row: row['itemId']=item
        if 'source' in row: row['source']='rock-crab'
        if 'npcId' in row: row['npcId']=1265
        if 'target' in row: row['target']['id']=1265
        if 'available' in row: row['available']=True
        if row['name']=='heroes-pickaxe-roll':
            row['kind']='rock-crab'
            if row['tick']>1: row['tick']+=110
            if 'script' in row: row['script']='[label,rockcrab_drops]'
            if 'selected' in row: row['selected']=0 if item==1265 else 6
            if 'dropId' in row: row['dropId']=item
    public = dict(rows[2],event='public',tick=100)
    seized = dict(public,event='rival',tick=103,before=0,after=1,active=False)
    rows[3:3] = [public,seized]
    action['parameters']['itemId']=item
    miss = deepcopy(action)
    miss['before']['tick']=15
    miss['after']['tick']=16
    miss['parameters']['x']=1
    rows.extend([dict(name='heroes-crab-race',start=14,resume=15,tick=17,x=1,z=9,itemId=item,success=False),
                 dict(name='heroes-pickaxe-rival',x=1,z=9,level=0,itemId=item,before=0,after=1,dispatch=deepcopy(miss)),
                 miss,action])
    return ['rock-crab',item,rows,action,gain]


def _iron(origin='default'):
    _,item,rows,action,gain = _crab(1267)
    gain['source']='possessed'
    for row in [*rows,rows[-3]['dispatch']]:
        if 'source' in row: row['source']='possessed'
        if 'npcId' in row: row['npcId']=1536
        if 'target' in row: row['target']['id']=1536
        for loc in (row,row.get('parameters',{})):
            if 'x' in loc: loc.update(x=2769+loc['x'],z=4591)
        if row['name']!='heroes-pickaxe-roll': continue
        row['kind']='possessed'
        if 'script' in row: row['script']='[ai_queue3,possessed_pickaxe]'
        if row['event']=='roll': row.update(bound=500, selected=475 if row['attempt']==1 else 0)
    rows[2]['dropId']=1269
    rows[8]['origin']=origin
    for idx in (5,0):
        rows.insert(idx+1,dict(rows[idx+2],event='default',dropId=1267))
    return ['possessed',item,rows,action,gain]


class ControlledRollTests(unittest.TestCase):
    def check_rejections(self,args,mutations):
        verify_rolls(*args)
        for ix, event, changes in mutations:
            bad = deepcopy(args)
            (bad[ix][event] if ix==2 else bad[ix]).update(changes)
            with self.subTest(index=event,changes=changes), self.assertRaises(ValueError):
                verify_rolls(*bad)
        for n in range(len(args[2])):
            bad = deepcopy(args)
            del bad[2][n]
            with self.subTest(deleted=n), self.assertRaises(ValueError):
                verify_rolls(*bad)

    def test_terminal_caskets(self):
        for item in TRAILS:
            self.check_rejections(_sample('trail-reward',item),[
                (2,0,dict(progress=1)),(2,0,dict(caskets=1)),(2,1,dict(selected=0)),
                (2,2,dict(rolled=1000)),(2,2,dict(script='other')),(2,2,dict(selected=0)),
                (2,-2,dict(modal=-1)),(2,-2,dict(reward=0)),(2,-1,dict(carried=0)),
                (2,-1,dict(reward=1)),(3,0,dict(item={'id':1})),(4,0,dict(after=2))])

    def test_dwarf_and_noniron_possessed(self):
        for source,item in [('dwarf',1265),*[('possessed',i) for i in POSSESSED if i!=1267]]:
            self.check_rejections(_sample(source,item),[
                (2,0,dict(npcId=999)),(2,0,dict(index=2)),(2,1,dict(selected=30)),
                (2,2,dict(dropId=item)),(2,3,dict(attempt=1)),(2,4,dict(rolled=-1)),
                (2,5,dict(level=1)),(2,6,dict(active=True)),(2,6,dict(x=0)),(2,6,dict(carried=0)),
                (2,7,dict(outcome='failed')),(2,8,dict(available=True)),(2,10,dict(available=False)),
                (2,11,dict(remaining=0)),(3,0,dict(outcome='failed')),(4,0,dict(source='pack'))])

    def test_contested_crabs(self):
        for item in (1265,1267):
            self.check_rejections(_crab(item), [
                (2,0,dict(npcId=118)),(2,1,dict(selected=12)),(2,2,dict(x=2672,z=3728)),
                (2,3,dict(tick=104)),(2,4,dict(active=True)),(2,4,dict(after=0)),(2,5,dict(tick=97)),
                (2,7,dict(dropId=1269)),(2,8,dict(active=True)),(2,10,dict(available=False)),
                (2,14,dict(success=True)),(2,15,dict(after=0)),(2,16,dict(outcome='failed')),
                (2,17,dict(outcome='failed'))])

    def test_contested_default_iron(self):
        for origin in ('default','roll'):
            self.check_rejections(_iron(origin), [
                (2,0,dict(npcId=1537)),(2,1,dict(dropId=1269)),(2,1,dict(count=2)),
                (2,1,dict(x=2771)),(2,2,dict(selected=0)),(2,3,dict(dropId=1267)),
                (2,4,dict(tick=104)),(2,5,dict(after=0)),(2,5,dict(active=True)),
                (2,6,dict(tick=103)),(2,7,dict(dropId=1269)),(2,7,dict(attempt=1)),
                (2,8,dict(selected=475)),(2,9,dict(dropId=1269)),(2,10,dict(origin='first')),
                (2,10,dict(carried=2)),(2,10,dict(active=True)),(2,12,dict(available=False)),
                (2,-4,dict(success=True)),(2,-3,dict(itemId=1269)),(2,-2,dict(outcome='failed')),
                (2,-1,dict(outcome='failed'))])

    def test_uncontrolled_sources(self):
        for source,item in [('trail-reward',1267),('possessed',1265),('rock-crab',1269),('dwarf',1269),('bob',1265)]:
            self.assertIsNone(stimulus(source,item))


if __name__ == '__main__':
    unittest.main()

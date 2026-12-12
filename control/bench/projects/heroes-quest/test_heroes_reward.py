"""Offline regressions for the final exchange, native reward and J15 replay."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
finally:
    sys.path.pop(0)

import heroes_reward as reward
from reward_cases import ITEMS, SOURCES, STAGES, build, seed
from ice_death import items


def inventory(ids):
    return [dict(slot=slot,id=item,count=1) for slot,item in enumerate(ids)]


def state(tick, complete, ids, experience):
    journal = {k:'complete' for k in ('7345','7367','7368','7383')}
    journal['7363'] = 'complete' if complete else 'in-progress'
    return dict(inGame=True, tick=tick, player=dict(lifeId=1,hp=70,isDead=False,worldX=2904,worldZ=3510,level=0),
                dialog=dict(isOpen=False,isWaiting=False), modalInterface=-1, questJournal=journal,
                questPoints=55+int(complete), inventory=inventory(ids), equipment=[],
                skills=[dict(name=k,experience=v//10) for k,v in zip(reward.SKILLS,experience)])


def native(tick, stage, ids, experience):
    return dict(tick=tick,stage=stage,qp=55+int(stage==15),xp=list(experience),event='state',life=1,
                hp=70,x=2904,z=3510,level=0,rate=25,inventory=inventory(ids),equipment=[],bank=[])


def event(name, kind='milestone', **fields):
    return dict(name=name,kind=kind,**fields)


def view(s,tick):
    return dict(tick=tick, player=dict(x=2904,z=3510,plane=0,hp=70), inventory=s['inventory'],equipment=[],
                skills=[dict(name=i['name'],xp=i['experience']) for i in s['skills']],
                questPoints=s['questPoints'],journal=list(s['questJournal'].items()),dialog=False,modal=-1)


def example(rerun=False):
    base = [1000]*21
    final = base if rerun else [1000+25*x for x in reward.XP]
    carried = [] if rerun else list(ITEMS)
    initial,live = state(1,rerun,carried,base),state(20,True,[],final)
    trace = [native(100,15 if rerun else 6,carried,base)]
    entry = view(initial,3)
    events = [event('heroes-preflight-result',tick=2,step='complete' if rerun else 'resume',
                    journal='complete' if rerun else 'in-progress',questPoints=56 if rerun else 55,state=entry)]
    if rerun:
        events.append(event('heroes-rerun',tick=3,state=entry,lifeId=1))
    else:
        trace += [native(110,6,[],base),native(111,15,[],final)]
        events += [event('heroes-reward',tick=3,state=entry,lifeId=1),
                   event('heroes-gang-journal',tick=4,stage=6,page='I have all required items.')]
        events += [event('heroes-reward-item',tick=5,state=view(initial,5),itemId=i,
                        source='held',before=1,count=1,lifeId=1) for i in ITEMS]
        events += [event('talkToNpc','action',target=dict(id=796),parameters=dict(npcIndex=9),
                         outcome='dispatched',before=view(initial,6)),
                   event('heroes-reward-talk',id=796,index=9,tick=6,stage=6,lifeId=1,optionIndex=1,state=view(initial,6)),
                   event('clickDialogOption','action',outcome='dispatched',option='Click here to continue',
                         before=view(initial,7)),
                   event('heroes-reward-close',state=dict(view(live,15),modal=297))]
    events.append(event('heroes-rerun-ready' if rerun else 'heroes-reward-ready', tick=18, lifeId=1,
                        itemIds=list(ITEMS),before=[0 if rerun else 1]*3,counts=[0]*3,
                        source='rerun' if rerun else 'claim', delta=0 if rerun else 1, closedScroll=not rerun,
                        next='complete',questPoints=56,pointsBefore=56 if rerun else 55,
                        journal='complete',state=view(live,18)))
    return initial,live,events,trace


class RewardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT/'suite.json').read_text())
        cls.rows = {key:{r['id']:r for r in plan(cls.suite,key,193)} for key in ('reward','rerun')}

    def test_each_solo_plan_has_the_right_stage_and_scopes(self):
        self.assertEqual(build(deepcopy(self.suite)),self.suite)
        self.assertNotIn('reward--rerun',self.suite['cohorts'])
        for key, plan_rows in self.rows.items():
            self.assertGreaterEqual(len(plan_rows),10)
            self.assertEqual({r['values']['gang'] for r in plan_rows.values()},{'phoenix','black-arm'})
            self.assertEqual(len(plan_rows),len({r['seed'] for r in plan_rows.values()}))
            self.assertTrue({'reward-engine.ts','reward-faults.ts','heroes_reward.py','reward_cases.py'}
                            .issubset(self.suite['dependencyScopes']['stages'][key]))
            for row in plan_rows.values():
                cfg,f = seed(row),row['fixture']
                self.assertNotIn(101,cfg['varps'])
                self.assertEqual(cfg['varps'][188],15 if key=='rerun' else STAGES[row['values']['gang']])
                self.assertEqual(row['steps'],[key])
                self.assertEqual(list(cfg['position'].values()),f['start'])
                if 'slots' in f:
                    self.assertEqual(len(cfg['inventory']),28-f['slots'])
                if f.get('fault')=='before':
                    self.assertEqual(reward.bag(cfg)[379],8)
                    self.assertEqual(items(cfg['bank'])[1583],f['deaths'] if f['banked'] else 0)
        self.assertEqual(reward.bag(seed(self.rows['rerun']['retained'])),reward.REQUIRED)

    def test_every_source_starts_in_its_advertised_container(self):
        seen = set()
        for case in self.rows['reward'].values():
            if 'supplyTarget' not in case:
                continue
            cfg = seed(case)
            target = case['supplyTarget']
            item, source = target['id'],target['source']
            seen.add((item,source))
            self.assertEqual(reward.bag(cfg)[item], int(source=='held'))
            self.assertEqual(items(cfg['bank'])[item], int(source=='bank'))
            if source=='fire-feather':
                self.assertEqual(cfg['equipment'],[dict(slot=9,id=1580,count=1)])
            if source=='eel-cook':
                self.assertEqual(reward.bag(cfg)[2148],1)
        self.assertEqual(seen,{(item,s) for item,sources in SOURCES.items() for s in sources})
        bad = deepcopy(self.rows['reward']['i1579-katrine'])
        bad['values']['gang']='phoenix'
        with self.assertRaises(AssertionError):
            seed(bad)

    def test_single_payment_and_exact_xp_at_engine_rate(self):
        case = self.rows['reward']['clean']
        initial,live,events,trace = example()
        result = reward.verify(case,initial,live,events,trace,0)
        effect = result['checks']['handoff-1']
        self.assertEqual(effect['xp']['Attack'],3075*25)
        self.assertEqual(effect['xp']['Cooking'],2825*25)
        self.assertEqual(len(effect['xp']),12)
        for change in ('short-xp','second-payment','no-scroll','missing-credit','duplicate-talk','extra-item'):
            a,b,e,t = example()
            if change=='short-xp':
                t[-1]['xp'][15]-=100
            elif change=='second-payment':
                t[1:1]=[deepcopy(t[1]),deepcopy(t[0])]
                t[1]['tick']=t[2]['tick']=t[0]['tick']
            elif change=='no-scroll':
                e[-1]['closedScroll']=False
            elif change=='missing-credit':
                t[-1]['stage']=6
            elif change=='duplicate-talk':
                e.insert(-4,deepcopy(reward.talk(e)[0]))
            else:
                t[1]['inventory']=inventory([1583])
                t[1]['bank']=inventory([1583])
            with self.subTest(change=change), self.assertRaises((AssertionError,ValueError)):
                reward.verify(case,a,b,e,t,0)

    def test_bank_source_needs_dispatch_and_native_reduction(self):
        take = event('heroes-eel-withdraw',tick=9,lifeId=1,id=1583,confirmed=True,bankBefore=1,bankAfter=0,acquired=1)
        packet = event('bankWithdraw','action',outcome='dispatched',before=dict(tick=8),parameters=dict(amount=1))
        row = event('heroes-reward-item',tick=10,lifeId=1,itemId=1583,source='bank',before=0,count=1,
                    state=dict(tick=10,inventory=inventory([1583])))
        events = [packet,take,row]
        a,b = native(81,6,[],[0]*21),native(82,6,[1583],[0]*21)
        a['bank']=inventory([1583])
        self.assertEqual(reward.acquisition(row,events,[a,b])['engine'],82)
        b['bank']=a['bank']
        with self.assertRaises((AssertionError,StopIteration)):
            reward.acquisition(row,events,[a,b])
        with self.assertRaises((AssertionError,IndexError)):
            reward.acquisition(row,[take,row],[a,b])

    def test_rerun_requires_a_new_read_only_invocation(self):
        case = self.rows['rerun']['clean']
        a,b,e,t = example(True)
        result = reward.verify(case,a,b,e,t,0)
        self.assertEqual(result['checks']['handoff-1']['changes'],0)
        for key in ('new-xp','talk','item','points','ui'):
            a,b,e,t = example(True)
            if key=='new-xp':
                b['skills'][7]['experience']+=1
            elif key=='talk':
                e.append(event('talkToNpc','action',outcome='dispatched',before=view(a,6)))
            elif key=='item':
                b['inventory']=inventory([1579])
            elif key=='points':
                b['questPoints']+=1
            else:
                b['modalInterface']=297
            with self.subTest(key=key),self.assertRaises(AssertionError):
                reward.verify(case,a,b,e,t,0)

    def test_checkpoint_requires_j15_and_saved_skill_values(self):
        _,live,_,trace = example()
        stats = b''.join(v.to_bytes(4,'big') + b'\x01' for v in trace[-1]['xp'])
        raw = b'\x20\x04\x00\x0a'+bytes(24)+stats+b'\x00\x01\x00\xbc\x0f'
        file = Mock()
        game = Mock(directory=Mock(__truediv__=Mock(return_value=file)))
        case = self.rows['reward']['clean']
        file.read_bytes.return_value=raw
        self.assertEqual(reward.reload(game,case,live,deepcopy(live))['saved-checkpoint']['stage'],15)
        for mismatch in (raw[:-1]+b'\x0d',raw[:28]+bytes(4)+raw[32:]):
            file.read_bytes.return_value=mismatch
            with self.assertRaises(AssertionError):
                reward.reload(game,case,live,deepcopy(live))

    def test_failed_controller_is_not_a_pass_with_a_complete_snapshot(self):
        a,b,e,t = example()
        e.append(event('heroes-exit','failure',message='agent failed'))
        with self.assertRaisesRegex(AssertionError,'agent failed'):
            reward.verify(self.rows['reward']['clean'],a,b,e,t,1)

    def test_earned_rerun_observes_the_real_reload_before_the_second_invocation(self):
        row = self.rows['reward']['after-reload']
        self.assertIn('earned-rerun', row['checks'])
        self.assertNotIn('supplyTarget', row)
        _,live,replay,trace = example(True)
        stats = b''.join(v.to_bytes(4,'big') + b'\x01' for v in trace[-1]['xp'])
        raw = b'\x20\x04\x00\x0a'+bytes(24)+stats+b'\x00\x01\x00\xbc\x0f'
        file = Mock()
        file.read_bytes.return_value = raw
        game = Mock(directory=Mock(__truediv__=Mock(return_value=file)))
        game.start_script.return_value.wait.return_value = 0
        game.lite.poll.return_value = None
        game.attach.return_value = live
        game.state.return_value = deepcopy(live)
        with patch.object(reward,'wait_for',return_value=raw), patch.object(reward,'records',return_value=replay), \
                patch.object(reward,'digest',return_value='verified'):
            proof = reward.earned_rerun(game,live)
            self.assertEqual(proof['checkpoint']['stage'],15)
            self.assertEqual(proof['ready']['delta'],0)
            self.assertEqual(game.start_script.call_count,2)
            game.start_script.assert_called_with(reward.SCRIPT,env={'RS_HEROES_STOP':'reward'},log='earned-rerun.log')
            replay.append(event('talkToNpc','action',outcome='dispatched',before=view(live,8)))
            with self.assertRaises(AssertionError):
                reward.earned_rerun(game,live)

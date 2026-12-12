"""Offline checks for the two-client Grip checkpoint contracts."""
from copy import deepcopy
from pathlib import Path
import json
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import grip_cases as cases
    import heroes_grip as bench
    from ice_death import pack
finally:
    sys.path.pop(0)


def frame(tile, tick):
    return dict(player=dict(zip(('x','z','plane'), tile)), tick=tick)


def action(name, tile, tick, **params):
    return dict(name=name, kind='action', outcome='dispatched', parameters=params, before=frame(tile, tick))


def sync(tile, partner, signal, peer, tick, **values):
    return [dict(name='heroes-partner-verified', signal=signal, peer=peer, partner=partner,
                 local=dict(tick=tick, lifeId=1)),
            dict(name='heroes-sync-'+signal, peer=peer, partner=partner, lifeId=1,
                 state=frame(tile, tick), tick=tick, **values)]


def encounter(fight=False):
    stand, window = cases.CUPBOARD, cases.WINDOW
    arm = sync(stand, 'phoenix', 'cupboard-ready', 'phoenix-ready', 10, ring=0, key=0)
    phoenix = sync(window, 'arm', 'phoenix-ready', 'cupboard-ready', 10, key=1)
    arm += [action('interactLoc', stand, 11, locId=2635, x=2775, z=3196, optionIndex=1),
            dict(action('clickDialogOption', stand, 12), option="He won't notice me having a quick look."),
            dict(name='heroes-grip-lured', cupboard=2635, npcId=792, x=2777, z=3198, index=71,
                 tick=15, lifeId=1, state=frame(stand, 15))]
    if not fight:
        phoenix.append(dict(name='heroes-cupboard-observed', npcId=792, index=71, x=2778, z=3198,
                            stage=4, next='grip', tick=15, lifeId=1, state=frame(window, 15)))
        return arm, phoenix
    phoenix += [dict(action('spellOnNpc', window, 16, npcIndex=71, spellComponent=1152), target=dict(id=792)),
                dict(name='heroes-grip-cast', npc=792, index=71, x=2777, z=3198, success=True, lifeId=1,
                     previous=16, tick=17, before=dict(air=55, mind=55), after=dict(air=54, mind=54),
                     state=frame(window, 17)),
                dict(name='heroes-grip-defeat', index=71, damage=2, itemId=1588, spent=1, lifeId=1,
                     hitTick=18, defeat=19, x=2777, z=3198),
                dict(name='heroes-gang-journal', tick=20, stage=5,
                     page='killed Grip and got the Treasure Room key for them')]
    arm += [action('pickupItem', stand, 19, itemId=1588, x=2777, z=3198),
            dict(name='heroes-keyring-pickup', success=True, itemId=1588, x=2777, z=3198, tick=19),
            dict(name='heroes-keyring-received', itemId=1588, before=0, after=1, lifeId=1, tick=21,
                 scanTick=19, source='drop')]
    arm += sync(stand, 'phoenix', 'keyring-ready', 'grip-defeated', 22, ring=1)
    phoenix += sync(window, 'arm', 'grip-defeated', 'keyring-ready', 22)
    phoenix.append(dict(name='heroes-grip-ready', stage=5, next='receive-candle', key=1,
                        lifeId=1, tick=23, partner='arm'))
    return arm, phoenix


class GripCases(unittest.TestCase):
    def test_clean_primaries_have_distinct_roles_and_no_ring(self):
        suite = cases.build(json.loads((PROJECT / 'suite.json').read_text()))
        self.assertEqual(cases.build(deepcopy(suite)), suite)
        for key in cases.COHORTS:
            rows = plan(suite, key, 193)
            clean, = [row for row in rows if row['id'] == 'clean']
            first, other = bench.configs(clean)
            self.assertEqual(bench.seed(clean), first)
            arm, phoenix = (first, other) if key == 'cupboard' else (other, first)
            self.assertEqual((arm['varps'][188], phoenix['varps'][188]), (11,4))
            self.assertEqual((arm['varps'][145], phoenix['varps'][146]), (4,10))
            self.assertEqual([pack(c)[1586] for c in (arm, phoenix)], [0,1])
            self.assertEqual((pack(phoenix)[556], pack(phoenix)[558]), (55,55))
            self.assertEqual(list(phoenix['position'].values()), [2793,3188,0] if '--' in key else cases.WINDOW)
            self.assertTrue(all(not pack(c)[1588] and not c['bank'] for c in (arm, phoenix)))
            for row in rows:
                if row['fixture']['group'] == 'gang-pending':
                    with self.assertRaises(ValueError):
                        bench.seed(row)
                else:
                    primary, secondary = bench.configs(row)
                    self.assertEqual(bench.seed(row), primary)
                    self.assertFalse(any(pack(c)[1588] for c in (primary, secondary)))
                    black,bird = (primary,secondary) if key=='cupboard' else (secondary,primary)
                    f = row['fixture']
                    if 'free' in f:
                        self.assertEqual(len(black['inventory']),28-f['free'])
                        self.assertGreater(pack(black)[1511],0)
                        self.assertEqual(len(bird['inventory'])==28,bool(f.get('full')))
                    bad = deepcopy(row)
                    bad['fixture']['actor'] = 'treasure'
                    with self.assertRaises(ValueError):
                        bench.seed(bad)
            clean['fixture']['peerStep'] = 'chest'
            with self.assertRaises(ValueError):
                bench.seed(clean)

    def test_both_delayed_handshakes_wait_on_the_real_primary_without_a_ring(self):
        suite = cases.build(json.loads((PROJECT/'suite.json').read_text()))
        for key in cases.COHORTS:
            with self.subTest(key=key), TemporaryDirectory() as folder:
                case, = [r for r in plan(suite,key,193) if r['id']=='delayed-partner']
                step = case['steps'][-1]
                pos = cases.WINDOW if step=='grip' else cases.CUPBOARD
                signal = 'phoenix-ready' if step=='grip' else 'cupboard-ready'
                state = dict(inGame=True,tick=15,inventory=bench.seed(case)['inventory'],
                             player=dict(name='first',lifeId=1,hp=70,isDead=False,worldX=pos[0],worldZ=pos[1],level=0))
                active = SimpleNamespace(poll=lambda:None)
                game = SimpleNamespace(case=case,account='first',directory=Path(folder),lite=active,
                     peer=SimpleNamespace(account='second',lite=active),checkpoint_engine=active,state=lambda:state)
                row = dict(name='heroes-partner-wait',signal=signal,partner='second',lifeId=1,tick=11,
                           x=pos[0],z=pos[1],level=0,key=int(step=='grip'),ring=0)
                (game.directory/'task.log').write_text('[rs-activity-audit] '+json.dumps(row)+'\n')
                delay = bench.heroes_partner.delay_partner(game,active,step)
                self.assertEqual(delay,dict(wait=11,released=15,itemId=1588,signal=signal,position=pos))
                state['inventory'].append(dict(id=1588,count=1))
                with self.assertRaisesRegex(ValueError,'did not wait'):
                    bench.heroes_partner.delay_partner(game,active,step)

    def test_cupboard_requires_choice_and_matching_sighting_without_casting(self):
        arm, phoenix = encounter()
        proof = bench.verify_lure(arm, phoenix, 'arm', 'phoenix')
        self.assertEqual(proof['lure']['index'], proof['observation']['index'])
        for events, index, key, value in ((arm, 0, 'partner', 'other'), (arm, 2, 'outcome', 'failed'),
                                           (arm, 3, 'option', "Ok, I'll leave it."),
                                           (phoenix, -1, 'index', 72), (phoenix, -1, 'x', 2782)):
            old = events[index][key]
            events[index][key] = value
            with self.assertRaises((ValueError, AssertionError)):
                bench.verify_lure(arm, phoenix, 'arm', 'phoenix')
            events[index][key] = old
        phoenix.append(action('spellOnNpc', cases.WINDOW, 16))
        with self.assertRaises(AssertionError):
            bench.verify_lure(arm, phoenix, 'arm', 'phoenix')

    def test_grip_requires_one_target_real_cast_credit_and_pickup_on_the_same_tile(self):
        arm, phoenix = encounter(True)
        proof = bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        self.assertEqual(proof['defeat']['spent'], 1)
        for field, value, event in [('spellComponent', 1153, phoenix[2]['parameters']),
                                    ('mind', 55, phoenix[3]['after']), ('damage', 0, phoenix[4]),
                                    ('stage', 4, phoenix[5]), ('x', 2778, arm[5]['parameters']),
                                    ('tick', 5, arm[6]), ('after', 0, arm[7]), ('lifeId', 2, arm[7])]:
            old = event[field]
            event[field] = value
            with self.assertRaises(AssertionError):
                bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
            event[field] = old


class GripRecovery(unittest.TestCase):
    def test_repeat_lure_requires_fresh_dialogue_and_same_grip(self):
        arm, phoenix = encounter(True)
        again = deepcopy(arm[2:5])
        again[0]['before']['tick'] = 16
        again[0]['parameters']['locId'] = again[2]['cupboard'] = 2636
        again[1]['before']['tick'] = 17
        again[2]['tick'] = again[2]['state']['tick'] = 18
        arm[5:5] = again
        self.assertEqual(bench.verify_fight(arm, phoenix, 'arm', 'phoenix')['lure']['tick'], 15)
        again[2]['index'] = 72
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        again[2]['index'] = 71
        del arm[6]
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')

    def test_projectile_can_land_on_the_chase_path_but_not_outside_it(self):
        arm, phoenix = encounter(True)
        for effect in (phoenix[4], arm[5]['parameters'], arm[6], arm[7]):
            effect.update(x=2774, z=3197)
        self.assertEqual(bench.verify_fight(arm, phoenix, 'arm', 'phoenix')['defeat']['x'], 2774)
        phoenix[3].update(x=2774, z=3197)
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')
        phoenix[3].update(x=2777, z=3198)
        for effect in (phoenix[4], arm[5]['parameters'], arm[6], arm[7]):
            effect.update(x=2774, z=3196)
        with self.assertRaises(AssertionError):
            bench.verify_fight(arm, phoenix, 'arm', 'phoenix')


class GripFaultTests(unittest.TestCase):
    def fault(self, mode, black):
        a,p = encounter(not black)
        stream = a if black else p
        side,peer = ('arm','phoenix') if black else ('phoenix','arm')
        where = cases.CUPBOARD if black else cases.WINDOW
        stock = [dict(id=i,count=n) for i,n in [(1583,1),(2149,1)] +
                 ([] if black else [(1586,1),(556,55),(558,55)])]

        def state(tick,position=where):
            s = frame(position,tick)
            s['player']['hp']=70
            return dict(s,inventory=deepcopy(stock),equipment=[],questPoints=55,journal=[('7363','in-progress')])

        stream[1]['state'] = state(10)
        hit = dict(name='heroes-grip-fault', actor=side, peer=peer, lifeId=1, fault=mode,
                   tick=10,state=state(10),dispatched=False)
        if mode=='door':
            label = 'heroes-black-arm' if black else 'heroes-phoenix'
            loc, origin, end = ((2627,[2774,3187,0],[2774,3188,0]) if black else (2622,[2781,3196,0],[2781,3197,0]))
            x,z = (2774,3187) if black else (2781,3197)
            hit.update(tick=1,state=state(1,origin),x=x,z=z,id=loc,slot=4,option=1,success=True)
            miss = dict(name=label+('-loc' if black else '-cross'),id=loc,lifeId=1,tick=1,state=state(1,origin),success=True)
            packet = (action('interactLoc',origin,7,x=x,z=z,locId=loc,optionIndex=1) if black else
                      action('useItemOnLoc',origin,7,x=x,z=z,locId=loc,itemSlot=4))
            retry = [] if black else [dict(name='heroes-phoenix-cross-retry',id=loc,previous=1,tick=7)]
            crossing = dict(name=label+'-crossed',id=loc,x=end[0],z=end[1],entering=True,tick=8,lifeId=1,state=state(8,end))
            stream[:0] = [hit,miss,*retry,packet,dict(miss,tick=7,state=state(7,origin)),crossing]
        elif mode=='choice':
            chosen = a[3]
            chosen['parameters']['optionIndex']=1
            hit.update(tick=11,state=state(11),text=chosen['option'],reason='stale_dialog',pageId=72,option=1)
            a[3:3] = [hit,dict(name='quest-dialogue-click-retry',pageId=72,reason='stale_dialog'),
                      dict(name='quest-dialogue-choice',offered=[chosen['option'],"Ok, I'll leave it."])]
        else:
            hit.update(dict(x=2775,z=3196,id=2635,radius=6,option=1) if black else
                       dict(x=2777,z=3198,id=792,index=71,component=1152))
            if mode in ('target','stale'):
                refresh = dict(hit,name='heroes-grip-refresh',tick=11,state=state(11))
                stream[2:2] = [hit,refresh] if black else [hit,dict(name='heroes-grip-watch',inSight=False),refresh,
                    dict(name='heroes-grip-watch',index=71,inSight=True,attack=True)]
                if mode=='stale':
                    hit['ageMs']=3000
                    stream[:0] = [dict(name='heroes-stale-probe',ageMs=3000,tick=2),
                                  dict(name='heroes-preflight-result',tick=3)]
            else:
                hit['success'] = mode=='zero'
                if black:
                    a[2]['before']['tick']=23
                    a[3]['before']['tick']=24
                    a[4]['tick']=a[4]['state']['tick']=26
                    missed = dict(name='heroes-black-arm-loc',lifeId=1,success=hit['success'],tick=10,
                                  optionIndex=1,id=2635,x=2775,z=3196,state=state(10))
                else:
                    missed = dict(p[3],success=hit['success'],previous=10,tick=16,state=state(16),
                                  after=dict(air=55,mind=55))
                stream[2:2] = [hit,missed]
        verify = bench.verify_lure if black else bench.verify_fight
        return lambda: verify(a,p,'arm','phoenix'),hit,stream

    def test_only_the_authorized_actor_recovers_before_the_real_handoff(self):
        for black in (False,True):
            for mode in ('target','stale','door','zero','rejected','choice'):
                if mode=='choice' and not black:
                    continue
                with self.subTest(black=black,mode=mode):
                    verify,hit,_ = self.fault(mode,black)
                    proof = verify()
                    self.assertGreater(proof['probe']['retry'], hit['tick'])
                    if not black:
                        self.assertEqual(len(proof['casts']),1)
                    hit.update(actor=hit['peer'])
                    with self.assertRaises(AssertionError):
                        verify()

    def test_false_recovery_and_unearned_cast_credit_rejected(self):
        for mode,black,label,change in (
            ('target',True,'heroes-grip-refresh',dict(x=2774)),
            ('target',False,'heroes-grip-refresh',dict(index=72)),
            ('stale',False,'heroes-stale-probe',dict(ageMs=10)),
            ('stale',True,'heroes-grip-refresh',dict(tick=10)),
            ('choice',True,'quest-dialogue-click-retry',dict(pageId=73)),
            ('door',True,'heroes-black-arm-crossed',dict(entering=False)),
            ('door',False,'heroes-phoenix-cross-retry',dict(previous=2)),
            ('zero',False,'heroes-grip-cast',dict(after=dict(air=54,mind=54))),
            ('rejected',True,'heroes-black-arm-loc',dict(success=True))):
            with self.subTest(mode=mode,black=black):
                verify,_,stream = self.fault(mode,black)
                bench.named(stream,label)[0].update(change)
                with self.assertRaises((ValueError,AssertionError)):
                    verify()

    def test_failed_first_search_still_requires_its_own_retried_choice(self):
        verify,_,rows = self.fault('choice',True)
        retry = action('interactLoc',cases.CUPBOARD,13,locId=2636,x=2775,z=3196,optionIndex=1)
        rows[-1]['cupboard']=2636
        rows[-1:-1]=[retry,dict(action('clickDialogOption',cases.CUPBOARD,14),option=rows[-2]['option'])]
        self.assertEqual(verify()['probe']['retry'],12)
        rows[-4]['option']="Ok, I'll leave it."
        with self.assertRaises(AssertionError):
            verify()


if __name__ == '__main__':
    unittest.main()

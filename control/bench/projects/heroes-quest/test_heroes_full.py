"""Offline end-to-end plan and evidence regressions. Never launches either controller."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from zlib import crc32

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import heroes_full as full
    from export_evidence import clean
    from full_cases import build
    from test_heroes_grip import encounter
    from test_heroes_partner import example as transfer
    from test_heroes_reward import example as award
finally:
    sys.path.pop(0)


def trade_log(step):
    _, (account, partner, _, _, before, after, events) = transfer(step)
    events.insert(0, dict(name='heroes-gang-route', step=step, tick=6, lifeId=1))
    for e in events:
        e.setdefault('kind', 'check')
        state = before if e.get('tick', 0) < 38 else after
        p = state['player']
        e.setdefault('state',dict(inventory=state['inventory'],tick=e.get('tick'),
                                  player=dict(x=p['worldX'],z=p['worldZ'],plane=p['level'])))
    return account, partner, events


def profile(cfg, xp=None, recovery=0):
    """v6 before play or v10 at J15. Include the bank that login frames omit."""
    def word(n):
        return n.to_bytes(2, 'big')

    buf = bytearray(word(0x2004) + word(6 if xp is None else 10) + bytes(24))
    if xp is None:
        buf += bytes(21 * 5) + word(309)
        buf += b''.join(cfg['varps'].get(i, 0).to_bytes(4, 'big') for i in range(309))
        containers = [(93, 28, cfg['inventory']), (95, 496, cfg['bank'])]
    else:
        buf += b''.join(v.to_bytes(4, 'big') + b'\x01' for v in xp)
        gang = 146 if 146 in cfg['varps'] else 145
        buf += word(3) + word(gang) + bytes([cfg['varps'][gang]]) + word(188) + b'\x0f' + word(281) + b'\x87\x68'
        containers = [(95, 496, cfg['bank'])]
    buf.append(len(containers))
    for kind, size, items in containers:
        buf += word(kind) + word(size)
        for i in items:
            buf += word(i['id']+1)
            n = i['count']
            buf += bytes([n]) if n < 255 else b'\xff' + n.to_bytes(4, 'big')
        buf += bytes(2 * (size - len(items)))
    buf += bytes(12)
    if xp is not None:
        buf += word(recovery) + bytes(6 * recovery + 21 * 4 + 22 * 8)
    return buf + crc32(buf).to_bytes(4, 'big')


class FullTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suite = json.loads((PROJECT / 'suite.json').read_text())
        build(cls.suite)
        prior = deepcopy(cls.suite)
        build(cls.suite)
        assert prior == cls.suite
        cls.rows = plan(cls.suite, 'end-to-end', 193)

    def test_both_companions_start_eligible_without_quest_stock(self):
        self.assertEqual([case['id'] for case in self.rows], ['clean', 'other-gang'])
        self.assertTrue({'heroes_full.py', 'full_cases.py'}.issubset(self.suite['adapterFiles']))
        for case in self.rows:
            roles = set()
            for peer in (False, True):
                cfg = full.seed(case, peer=peer)
                self.assertEqual(cfg['varps'][188], 0)
                self.assertEqual(cfg['position'], dict(x=2904, z=3510, level=0))
                self.assertFalse(cfg['equipment'])
                self.assertFalse({1577, 1579, *range(1580, 1589), 1590, 1591, 2148, 2149}
                                 & set(full.inventory(cfg['bank'] + cfg['inventory'])))
                self.assertEqual(len(cfg['inventory']), 18)
                roles.add((cfg['varps'].get(145), cfg['varps'].get(146)))
            self.assertEqual(roles, {(4, None), (None, 10)})

    def test_v6_gang_and_start_are_verified_before_launch(self):
        cfg = full.seed(self.rows[0])
        s = dict(inGame=True, player=dict(hp=99, isDead=False, name='Bird', worldX=2904, worldZ=3510, level=0),
                 questPoints=55, questJournal={k:'complete' for k in ('7345','7367','7368','7383')},
                 inventory=cfg['inventory'], equipment=[])
        s['questJournal']['7363'] = 'not-started'
        with TemporaryDirectory() as d:
            c = SimpleNamespace(account='bird', directory=Path(d))
            save = c.directory / 'initial.sav'
            save.write_bytes(profile(cfg))
            self.assertTrue(full.start(c, cfg, s))
            for index in (145, 188):
                bad = deepcopy(cfg)
                bad['varps'][index] = 1
                save.write_bytes(profile(bad))
                with self.assertRaisesRegex(ValueError, 'Wrong gang'):
                    full.start(c, cfg, s)
            bad = deepcopy(cfg)
            bad['bank'].append(dict(id=1579, count=1))
            save.write_bytes(profile(bad))
            with self.assertRaisesRegex(ValueError, 'bank on disk'):
                full.start(c, cfg, s)
            save.write_bytes(profile(cfg)[:-1])
            with self.assertRaisesRegex(ValueError, 'Corrupt'):
                full.start(c, cfg, s)

    def test_both_reloads_preserve_gang_and_bank_with_no_unsettled_trade(self):
        case = self.rows[0]
        _, live, _, trace = award()
        xp = trace[-1]['xp']
        with TemporaryDirectory() as d:
            game = SimpleNamespace(directory=Path(d), account='bird', earned={})
            peer = game.peer = SimpleNamespace(directory=Path(d) / 'peer', account='arm')
            peer.directory.mkdir()
            live['player']['name'] = 'Bird'
            game.peer_live = deepcopy(live)
            game.peer_live['player']['name'] = 'Arm'
            game.peer_reloaded = deepcopy(game.peer_live)
            for client, role in ((game, 'phoenix'), (peer, 'black-arm')):
                cfg = full.seed(case, peer=client is peer)
                cfg['bank'] = [dict(id=995, count=300)]
                earned = client.directory / 'reward.sav'
                earned.write_bytes(profile(cfg, xp))
                (client.directory / 'checkpoint.sav').write_bytes(earned.read_bytes())
                game.earned[role] = dict(checkpoint=full.reward.saved_account(earned, live, live),
                                         sha256=full.digest(earned))
            result = full.reload(game, case, live, deepcopy(live))['saved-checkpoint']
            self.assertEqual(set(result), {'phoenix', 'black-arm'})
            self.assertEqual(result['black-arm']['bank'], [(0, 995, 300)])
            for wrong in ('gang', 'bank', 'recovery'):
                altered = deepcopy(cfg)
                if wrong == 'gang':
                    altered['varps'] = full.seed(case)['varps']
                elif wrong == 'bank':
                    altered['bank'][0]['count'] += 1
                (peer.directory / 'checkpoint.sav').write_bytes(profile(altered, xp, int(wrong == 'recovery')))
                with self.subTest(wrong=wrong), self.assertRaisesRegex(ValueError, wrong):
                    full.reload(game, case, live, deepcopy(live))

    def test_each_drop_requires_a_matching_pickup_between_credit_and_gain(self):
        for boss, npc, loot, item in (('ice-queen',795,'ice-gloves',1580),
                                      ('fire-bird',139,'fire-feather',1583),
                                      ('eel-jailer',201,'eel-jail',1591)):
            defeat = dict(name='heroes-'+boss+'-defeat',kind='milestone',index=7,npcId=npc,damage=4,
                          x=2933,z=9694,attackTick=4,killTick=10,lifeId=1,evidence='server_credit')
            dispatch = dict(name='pickupItem',kind='action',outcome='dispatched',
                            parameters=dict(x=2933,z=9694,itemId=item),before=dict(tick=11,player=dict(plane=0)))
            receipt = dict(name='heroes-'+loot+'-received',kind='milestone',index=7,itemId=item,
                           x=2933,z=9694,lifeId=1,tick=14,before=0,after=1,
                           state=dict(inventory=[dict(id=item,count=1)]))
            def proof(events):
                return full.pickup(events,boss,npc,loot,item,1)
            self.assertEqual(proof([defeat,dispatch,receipt])['dispatched'],11)
            retry = dict(dispatch,before=dict(tick=13,player=dict(plane=0)))
            self.assertEqual(proof([dict(defeat,evidence='zero_hitpoints'),dispatch,retry,receipt])['dispatched'],13)
            for fault in ('omitted','failed','wrong-item','wrong-tile','plane','early','late','order','reused'):
                rows = deepcopy([defeat,dispatch,receipt])
                if fault == 'omitted':
                    del rows[1]
                elif fault == 'failed':
                    rows[1]['outcome'] = 'failed'
                elif fault == 'wrong-item':
                    rows[1]['parameters']['itemId'] += 1
                elif fault == 'wrong-tile':
                    rows[1]['parameters']['x'] += 1
                elif fault == 'plane':
                    rows[1]['before']['player']['plane'] = 1
                elif fault in ('early','late'):
                    rows[1]['before']['tick'] = 9 if fault == 'early' else 14
                elif fault == 'order':
                    rows[0], rows[1] = rows[1], rows[0]
                else:
                    rows.insert(2,deepcopy(defeat))
                with self.subTest(loot=loot, fault=fault), self.assertRaises(ValueError):
                    proof(rows)

    def test_full_route_binds_both_grip_actions_to_the_correct_scene(self):
        arm, bird = encounter(True)
        streams = {
            'black-arm': [dict(name='heroes-give-key-ready'), *arm, dict(name='heroes-keyring-ready')],
            'phoenix': [dict(name='heroes-side-room-ready'), *bird],
        }
        # Earlier fights do not count toward the Grip scene.
        streams['black-arm'].insert(0, dict(name='interactNpc', kind='action', outcome='dispatched',
                                           parameters=dict(optionIndex=2)))
        def run(rows):
            def client(name):
                return SimpleNamespace(account=name, directory=Path(name), candidate=PROJECT,
                    state=lambda: dict(inGame=True),
                    scripts=[((PROJECT / full.SCRIPT).resolve(), SimpleNamespace(returncode=0), '')] * 2)

            game = client('phoenix')
            game.peer = client('arm')
            game.peer_config, game.peer_initial = {}, {}
            proof = dict(checkpoint={}, sha256='digest', ready=dict(tick=3))
            def verify(account, partner, role, *args):
                return dict(account=account, partner=partner, role=role, award=dict(tick=70))
            with patch.object(full, 'start', return_value='seed'), patch.object(full, 'play', return_value=9), \
                    patch.object(full, 'write'), patch.object(full, 'verify', side_effect=verify), \
                    patch.object(full, 'audit', side_effect=[rows['phoenix'], rows['black-arm']]), \
                    patch.object(full, 'reconcile'), patch.object(full.reward, 'earned_rerun', return_value=proof):
                return full.exercise(game, self.rows[0], {})['checks']['handoff-1']

        evidence = clean(run(streams))
        self.assertEqual(evidence['encounter']['casts'], 1)
        self.assertEqual(set(evidence['roles']), {'phoenix', 'black-arm'})
        self.assertNotIn('partner', evidence['roles']['phoenix'])
        for role, action in [('phoenix', 'spellOnNpc'), ('black-arm', 'pickupItem')]:
            bad = deepcopy(streams)
            rows = bad[role]
            rows.insert(0, rows.pop(rows.index(full.single(rows, action))))
            with self.subTest(action=action), self.assertRaises(AssertionError):
                run(bad)

    def test_peer_waits_for_real_glove_gain_and_shares_run_id(self):
        game, peer = Mock(), Mock()
        game.peer = peer
        game.account, peer.account = 'bird', 'black'
        game.lite.poll.return_value = peer.lite.poll.return_value = game.checkpoint_engine.poll.return_value = None
        game.scripts = peer.scripts = [object()]
        game.state.side_effect = [dict(inGame=True, inventory=[], equipment=[], tick=1),
                                 dict(inGame=True, inventory=[dict(id=1580, count=1)], equipment=[], tick=2)]
        first, second = game.start_script.return_value, peer.start_script.return_value
        first.poll.side_effect = [None, None, 0]
        second.poll.return_value = first.returncode = second.returncode = 0
        with patch.object(full.time, 'sleep'):
            self.assertEqual(full.play(game), 2)
        a, b = [c.start_script.call_args.kwargs['env'] for c in (game, peer)]
        self.assertEqual(a['RS_ACTIVITY_HEROES_RUN'], b['RS_ACTIVITY_HEROES_RUN'])
        self.assertEqual([v['RS_ACTIVITY_HEROES_PARTNER'] for v in (a, b)], ['black', 'bird'])
        self.assertFalse(a['RS_HEROES_STOP'] or b['RS_HEROES_STOP'])

    def test_transfer_requires_actual_stock_the_two_screens_and_the_named_peer(self):
        for step in full.PEER:
            _, peer, events = trade_log(step)
            self.assertEqual(full.trade(events, step, peer, 1)['tick'], 42)
            for bad in ('stock', 'peer', 'click', 'offer'):
                rows = deepcopy(events)
                if bad == 'stock':
                    full.single(rows, 'heroes-trade-balance')['state']['inventory'] = [dict(id=1577, count=10),
                                                                                     dict(id=1586, count=10)]
                elif bad == 'peer':
                    full.single(rows, 'heroes-trade-request')['partner'] = 'somebody'
                elif bad == 'click':
                    rows = [e for e in rows if e.get('parameters', {}).get('componentId') != 3546]
                else:
                    row = full.reward.named(rows, 'heroes-trade-accept')[0]
                    (row['myOffer'] or row['theirOffer'])[0]['count'] = 2
                with self.subTest(step=step, bad=bad), self.assertRaises(ValueError):
                    full.trade(rows, step, peer, 1)

    def test_full_trade_cannot_substitute_an_outside_restart_for_the_chest_exit(self):
        _, peer, events = trade_log('share-candle')
        self.assertEqual([e['door'] for e in full.trade(events,'share-candle',peer,1)['exits']],[2621,2627])
        events = [e for e in events if e['name'] not in ('heroes-black-arm-crossed','interactLoc')]
        with self.assertRaisesRegex(ValueError,'exit sequence'):
            full.trade(events,'share-candle',peer,1)
        events[0]['state']['player'].update(x=2784,z=3185)
        with self.assertRaisesRegex(ValueError,'must leave'):
            full.trade(events,'share-candle',peer,1)

    def test_full_audit_preserves_fresh_journal_read_after_trade(self):
        _, peer, events = trade_log('side-key')
        with TemporaryDirectory() as directory:
            path = Path(directory)/'task.log'
            path.write_text(''.join('[rs-activity-audit] ' + json.dumps(e) + '\n' for e in events))
            stream = list(full.audit(path))
        self.assertEqual(full.trade(stream,'side-key',peer,1)['stage'],4)
        final = full.reward.named(stream,'heroes-gang-journal')[-1]
        final['state']['inventory'].append(dict(id=995,count=1))
        with self.assertRaisesRegex(ValueError,'inventory changed'):
            full.trade(stream,'side-key',peer,1)
        final['state']['inventory'].pop()
        stream.pop(next(i for i in reversed(range(len(stream))) if stream[i]['name']=='quest-journal-read'))
        with self.assertRaisesRegex(ValueError,'journal click and read'):
            full.trade(stream,'side-key',peer,1)

    def test_wrong_kill_credit_or_reused_stock_is_not_a_pair(self):
        reports = {}
        for role, steps in [('phoenix', ('side-key', 'receive-candle')), ('black-arm', ('give-key', 'share-candle'))]:
            trades = {}
            for step in steps:
                name, partner, events = trade_log(step)
                trades[step] = full.trade(events, step, partner, 1)
            reports[role] = dict(role=role, account=name, partner=partner, trades=trades, lifeId=1)
        a, b = reports.values()
        a['grip'] = dict(index=12, x=2777, z=3198, damage=1, spent=1, hitTick=40, defeat=41, itemId=1588, lifeId=1)
        b['grip'] = dict(index=12, x=2777, z=3198, lure=12)
        self.assertEqual(len(full.reconcile(a,b)), 2)
        b['grip']['index'] = 13
        with self.assertRaises(ValueError):
            full.reconcile(a,b)
        b['grip']['index'] = 12
        b['trades']['share-candle']['after'] = 2
        with self.assertRaises(ValueError):
            full.reconcile(a,b)

    def test_reward_uses_pre_claim_xp_and_one_payment(self):
        from heroes_reward_pairs import LEADER
        from test_heroes_reward import event
        for role, stage in full.reward.STAGES.items():
            _, live, events, _ = award()
            for row in events:
                if 'stage' in row:
                    row['stage'] = stage
            leader = next(reversed(full.BRANCH[role]))
            npc, prior, earned = LEADER[leader]
            def frame(tick):
                state = deepcopy(events[1]['state'])
                state['tick'] = tick
                if tick < 3:
                    next(i for i in state['inventory'] if i['id']==1579)['id'] = 1577
                return state
            events[:1] = [
                event('heroes-gang-travel-ready',step=role+'-return',stage=stage-1,next=leader,tick=1,lifeId=1,state=frame(1)),
                event('heroes-gang-route',step=leader,lifeId=1,state=frame(1)),
                event('heroes-'+leader,lifeId=1,state=frame(1)),
                event('heroes-gang-journal',stage=stage-1,page=prior,tick=2,lifeId=1,state=frame(2)),
                event('talkToNpc','action',outcome='dispatched',target={'id':npc},before=frame(2)),
                event('clickDialogOption','action',outcome='dispatched',before=frame(2)),
                event('heroes-gang-journal',stage=stage,page=earned,tick=3,lifeId=1,state=frame(3)),
                event('heroes-'+leader+'-ready',stage=stage,source='exchange',next='reward',tick=3,lifeId=1,state=frame(3)),
            ]
            result = full.claim(events, role, 1, live)
            self.assertEqual(result['stage'],stage)
            self.assertEqual(result['leader']['npc'],npc)
            for fault in ('xp','late','paid','scroll','missing-candle','wrong-npc','missing-dialogue',
                          'wrong-journal','extra-item','life','early-reward','missing-armband'):
                bad = deepcopy(events)
                altered = deepcopy(live)
                issued = full.single(bad,'heroes-'+leader+'-ready')
                entry = full.single(bad,'heroes-reward')
                if fault == 'xp':
                    altered['skills'][0]['experience'] += 1
                    bad[-1]['state']['skills'][0]['xp'] += 1
                elif fault == 'late':
                    bad.append(deepcopy(full.reward.talk(bad)[0]))
                elif fault == 'paid':
                    bad[-1]['before'][0] = 0
                elif fault == 'missing-candle':
                    full.single(bad,'heroes-gang-travel-ready')['state']['inventory'] = []
                elif fault == 'wrong-npc':
                    full.reward.actions(bad,'talkToNpc')[0]['target']['id'] = 642 if npc == 644 else 644
                elif fault == 'missing-dialogue':
                    bad.remove(full.reward.actions(bad,'clickDialogOption')[0])
                elif fault == 'wrong-journal':
                    full.reward.named(bad,'heroes-gang-journal')[1]['page'] = prior
                elif fault == 'extra-item':
                    issued['state']['inventory'].append(dict(id=995,count=1))
                elif fault == 'life':
                    entry['lifeId'] = 2
                elif fault == 'early-reward':
                    bad.remove(entry)
                    bad.insert(bad.index(issued),entry)
                elif fault == 'missing-armband':
                    entry['state']['inventory'] = []
                else:
                    bad[-1]['closedScroll'] = False
                with self.subTest(role=role, fault=fault), self.assertRaises((ValueError, AssertionError)):
                    full.claim(bad, role, 1, altered)


if __name__ == '__main__':
    unittest.main()

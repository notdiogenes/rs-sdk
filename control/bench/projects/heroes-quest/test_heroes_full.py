"""Offline end-to-end plan and evidence regressions. Never launches either controller."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import plan
    import heroes_full as full
    from full_cases import build
    from test_heroes_partner import example as transfer
    from test_heroes_reward import example as award
finally:
    sys.path.pop(0)


def trade_log(step):
    _, (account, partner, _, _, before, after, events) = transfer(step)
    x, z, level = full.pair.STEPS[step][-1]
    for e in events:
        e.setdefault('kind', 'check')
        state = before if e.get('tick', 0) < 38 else after
        e['state'] = dict(inventory=state['inventory'], player=dict(x=x, z=z, plane=level))
    return account, partner, events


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
            buf = bytearray(135 + 309 * 4)
            buf[:4] = bytes([32, 4, 0, 6])
            buf[133:135] = (309).to_bytes(2, 'big')
            buf[135 + 146 * 4 + 3] = 10
            save = c.directory / 'initial.sav'
            save.write_bytes(buf)
            self.assertTrue(full.start(c, cfg, s))
            for index in (145, 188):
                bad = bytearray(buf)
                bad[135 + index * 4 + 3] = 1
                save.write_bytes(bad)
                with self.assertRaises(ValueError):
                    full.start(c, cfg, s)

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
        for role, stage in full.reward.STAGES.items():
            _, live, events, _ = award()
            for row in events:
                if 'stage' in row:
                    row['stage'] = stage
            self.assertEqual(full.claim(events, role, 1, live)['stage'], stage)
            for fault in ('xp', 'late', 'paid', 'scroll'):
                bad = deepcopy(events)
                altered = deepcopy(live)
                if fault == 'xp':
                    altered['skills'][0]['experience'] += 1
                    bad[-1]['state']['skills'][0]['xp'] += 1
                elif fault == 'late':
                    bad.append(deepcopy(full.single(bad, 'talkToNpc')))
                elif fault == 'paid':
                    bad[-1]['before'][0] = 0
                else:
                    bad[-1]['closedScroll'] = False
                with self.subTest(role=role, fault=fault), self.assertRaises((ValueError, AssertionError)):
                    full.claim(bad, role, 1, altered)


if __name__ == '__main__':
    unittest.main()

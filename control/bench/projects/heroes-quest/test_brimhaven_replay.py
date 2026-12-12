"""Offline checks for the joint island replay. No game processes."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import brimhaven_replay as replay
from test_heroes_full import profile, trade_log


def route_events(role):
    # Retain the physical two-screen trade examples, moving their relative
    # ticks forward so the two transfers belong to successive scenes.
    def shift(value, amount):
        if isinstance(value, list):
            for row in value:
                shift(row, amount)
        if isinstance(value, dict):
            for key, row in value.items():
                if key == 'tick' and row is not None:
                    value[key] += amount
                else:
                    shift(row, amount)

    branch = replay.full.BRANCH[role]
    order = list(branch)
    order = order[order.index(role + '-outbound'):]
    events = [dict(name='heroes-accepted', tick=1)]
    for i, step in enumerate(order, 1):
        tick = i * 50
        if step in replay.full.PEER:
            _, _, span = trade_log(step)
            shift(span, tick)
        else:
            ready = dict(name='heroes-' + step + '-ready', stage=branch[step], tick=tick, lifeId=1,
                         next=order[i] if i < len(order) else 'reward', state=dict(tick=tick))
            if step.endswith('-outbound'):
                ready.update(name='heroes-gang-travel-ready', step=step, route='ashore', cost=0, coins=90)
            if step.endswith('-return'):
                ready.update(name='heroes-gang-travel-ready', step=step, route='brimhaven', cost=30, coins=60)
            if i == len(order):
                ready.update(source='exchange', partner='black' if role == 'phoenix' else 'bird')
            span = [dict(name='heroes-gang-route', step=step, lifeId=1), ready]
        span[-1]['state'].update(questPoints=55, journal=[['7363', 'in-progress']])
        events.extend(span)
    return events


class BrimhavenTests(unittest.TestCase):
    def test_same_landing_complementary_journals_and_no_trade_stock(self):
        for role, expected in [('phoenix', (2, 0, 10)), ('black-arm', (7, 4, 0))]:
            cfg = replay.seed(role)
            self.assertEqual(cfg['position'], dict(x=2772, z=3234, level=0))
            self.assertEqual(tuple(cfg['varps'].get(k, 0) for k in (188, 145, 146)), expected)
            self.assertEqual(cfg['bank'], [])
            stock = replay.full.inventory(cfg['inventory'])
            self.assertEqual([stock[i] for i in (1583, 2149, 995, 379)], [1, 1, 90, 12])
            self.assertFalse(set(stock) & {1584, 1586, 1588, 1577, 1579})
            self.assertEqual([stock[556], stock[558]], [55, 55] if role == 'phoenix' else [0, 0])
            self.assertEqual(replay.black_arm_solo.worn(cfg), {5:1540, 9:1580} if role == 'phoenix'
                             else {0:1165, 4:1125, 5:1540, 7:1077, 9:1580})

    def test_wrong_profile_rejected_before_launch(self):
        cfg = replay.seed('phoenix')
        state = dict(inGame=True, player=dict(name='Bird', hp=99, isDead=False, worldX=2772, worldZ=3234, level=0),
                     questPoints=55, questJournal={'7363':'in-progress'}, inventory=cfg['inventory'],
                     equipment=cfg['equipment'], dialog=dict(isOpen=False), modalInterface=-1)
        with TemporaryDirectory() as directory:
            client = SimpleNamespace(directory=Path(directory), account='bird')
            path = client.directory / 'initial.sav'
            path.write_bytes(profile(cfg))
            self.assertTrue(replay.start(client, 'phoenix', state))
            path.write_bytes(profile(replay.seed('black-arm')))
            with self.assertRaisesRegex(ValueError, 'Wrong gang'):
                replay.start(client, 'phoenix', state)

    def test_checks_both_transfers_and_fares_in_order(self):
        for role, partner in [('phoenix', 'black'), ('black-arm', 'bird')]:
            events = route_events(role)
            result = replay.route(role, partner, 1, events)
            self.assertEqual([t['itemId'] for t in result['trades'].values()], [1586, 1577])
            for fault in ('extra-fare', 'missing-return', 'skipped-stage', 'wrong-partner', 'missing-confirm'):
                rows = deepcopy(events)
                ferries = replay.reward.named(rows, 'heroes-gang-travel-ready')
                if fault == 'extra-fare':
                    ferries[0]['cost'] = 30
                elif fault == 'missing-return':
                    ferries[1]['route'] = 'ashore'
                elif fault == 'skipped-stage':
                    rows.remove(replay.reward.named(rows, 'heroes-gang-route')[1])
                elif fault == 'wrong-partner':
                    replay.reward.named(rows, 'heroes-trade-request')[-1]['partner'] = 'stranger'
                else:
                    rows.remove(next(e for e in rows if e.get('parameters', {}).get('componentId') == 3546))
                with self.subTest(role=role, fault=fault), self.assertRaises(ValueError):
                    replay.route(role, partner, 1, rows)

    def test_only_the_joint_grip_scene_counts(self):
        from test_heroes_grip import encounter
        arm, bird = encounter(True)
        logs = {'phoenix': [dict(name='heroes-side-room-ready'), *bird],
                'black-arm': [dict(name='heroes-give-key-ready'), *arm, dict(name='heroes-keyring-ready')]}
        self.assertEqual(len(replay.encounter(logs, 'arm', 'phoenix')['casts']), 1)
        cast = replay.single(logs['phoenix'], 'spellOnNpc')
        logs['phoenix'].remove(cast)
        logs['phoenix'].insert(0, cast)
        with self.assertRaises(AssertionError):
            replay.encounter(logs, 'arm', 'phoenix')

    def test_last_effect_survives_a_truncated_log_and_omits_names(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'task.log'
            path.write_text('[rs-activity-audit] {"name":"heroes-gang-travel-ready","step":"black-arm-outbound",'
                            '"tick":55,"next":"grubor","partner":"secret"}\n'
                            '[rs-activity-audit] {"name":"heroes-gang-route","step":"grubor"}\n'
                            '[rs-activity-audit] {"name":"hero')
            self.assertEqual(replay.progress(path), dict(last='black-arm-outbound', tick=55,
                                                         next='grubor', attempted='grubor', truncated=True))

    def test_both_earned_reruns_are_required_and_names_stay_local(self):
        def client(name):
            return SimpleNamespace(account=name, directory=Path(name), state=lambda: dict(player=dict(name=name)))
        game = client('bird')
        game.peer = client('black')
        game.peer_initial = game.peer_live = {}
        rerun = dict(checkpoint=dict(stage=15), sha256='save', ready=dict(tick=44))
        def verified(role, account, partner, *args):
            return dict(account=account, partner=partner, role=role)
        with patch.object(replay, 'start'), patch.object(replay.full.pair, 'run_pair') as run, \
                patch.object(replay.full, 'audit', return_value=[]), patch.object(replay, 'verify', side_effect=verified), \
                patch.object(replay.full, 'reconcile'), patch.object(replay, 'encounter', return_value={'casts':[1]}), \
                patch.object(replay.reward, 'earned_rerun', side_effect=[rerun, rerun, rerun, ValueError('lost J15')]):
            result = replay.exercise(game, {})
            run.assert_called_once_with(game, 'reward', 'reward')
            for role in ('phoenix', 'black-arm'):
                self.assertEqual(result['roles'][role]['savedStage'], 15)
                self.assertNotIn('account', result['roles'][role])
                self.assertNotIn('partner', result['roles'][role])
            with self.assertRaisesRegex(ValueError, 'lost J15'):
                replay.exercise(game, {})


if __name__ == '__main__':
    unittest.main()

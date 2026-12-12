"""Offline partner evidence checks. No game or candidate processes are launched."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import verify_outcome
    from gang_cases import fixture, make_gang_seed, PEER
    import heroes_partner as bench
finally:
    sys.path.pop(0)


def example(step, scenario=None):
    stage, role, item, before, after, successor, end = bench.STEPS[step]
    f = fixture(step, scenario == 'Q01')
    case = dict(steps=[step], values={'gang': role}, fixture=f, outcome='pass',
                checks=['handoff-1', 'both-balances'], scenarios=[scenario] if scenario else [])
    if scenario == 'I02':
        case.update(supplyTarget=dict(id=item, count=1, source='partner'))
        case['checks'] += ['source-partner', 'required-items']
    cfg = make_gang_seed(case)
    give = role == 'black-arm'
    name, other = ('black', 'bird') if give else ('bird', 'black')
    state = dict(inGame=True, tick=6, player=dict(name=name.title(), lifeId=1, hp=70, isDead=False,
                 worldX=f['start'][0], worldZ=f['start'][1], level=0), inventory=deepcopy(cfg['inventory']),
                 equipment=cfg['equipment'], dialog={'isOpen': False}, modalInterface=-1, questPoints=55,
                 questJournal={'7363': 'in-progress'}, trade={'isOpen': False})
    live = deepcopy(state)
    live['tick'] = 44
    live['player'].update(worldX=end[0], worldZ=end[1])
    row = dict(id=item, count=1)
    if give:
        live['inventory'].remove(row)
    else:
        live['inventory'].append(row)
    field = 'key' if item == 1586 else 'candles'
    events = []

    def controller(name, tick, **fields):
        events.append(dict(name=name, tick=tick, lifeId=1, partner=other, step=step, itemId=item,
                           success=True, **fields))

    def paired(column):
        tick = 12 if column == 3 else 40
        controller('heroes-partner-verified', tick, signal=step, peer=PEER[step],
                   local=dict({field: bench.STEPS[step][column]}, x=2784 if give else 2785, z=3185,
                              level=0, lifeId=1, tick=tick),
                   remote=dict({field: bench.STEPS[PEER[step]][column]}, x=2785 if give else 2784, z=3185,
                               level=0, lifeId=2, tick=tick+9))

    def dispatch(name, component, **fields):
        events.append(dict(kind='action', name=name, outcome='dispatched', item=row,
                           parameters=dict(componentId=component, **fields)))

    def journal(tick):
        page = {4:"Charlie told me about a secret door into Scarface Pete's",
                5:"killed Grip and got the Treasure Room key for them",
                11:"I presented myself to Grip",
                12:"With the help of a Phoenix Gang member who killed Grip"}[stage]
        dispatch('clickComponent', 7363)
        events[-1]['before'] = dict(tick=tick-1)
        events.append(dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete',
                           tail=page))
        controller('heroes-gang-journal', tick, stage=stage, page=page)

    journal(8)
    if step == 'share-candle' and scenario != 'Q01':
        for door, source, destination, loc, tick in (
                (2621, (2764,3197), (2763,3197), (2764,3197), 9),
                (2627, (2774,3188), (2774,3187), (2774,3187), 11)):
            events.append(dict(name='interactLoc',kind='action',outcome='dispatched',
                               parameters=dict(locId=door,x=loc[0],z=loc[1],optionIndex=1),
                               before=dict(tick=tick-1,player=dict(x=source[0],z=source[1],plane=0))))
            x,z = destination
            controller('heroes-black-arm-crossed',tick,id=door,entering=False,x=x,z=z,
                       state=dict(tick=tick,player=dict(x=x,z=z,plane=0),inventory=deepcopy(state['inventory'])))
    paired(3)
    controller('heroes-trade-request', 13, index=57)
    if give:
        dispatch('clickComponentWithOption', 3322, optionIndex=1, slot=3)
        controller('heroes-trade-offer', 18, slot=3, count=1)
    for tick, component, screen in [(22, 3420, 'offer'), (29, 3546, 'confirm')]:
        dispatch('clickComponent', component)
        controller('heroes-trade-accept', tick, screen=screen,
                   myOffer=[dict(row)] if give else [], theirOffer=[] if give else [dict(row)])
    controller('heroes-trade-balance', 38, before=before, after=after)
    paired(4)
    journal(41)
    controller('heroes-' + step + '-ready', 42, next=successor, source='partner', count=after,
               balances=dict(mine=after, theirs=bench.STEPS[PEER[step]][4]),
               position=dict(zip(('x', 'z', 'level'), end, strict=True)))
    return case, (name, other, step, cfg, state, live, events)


class PartnerTests(unittest.TestCase):
    def test_trade_needs_fresh_page_on_the_same_life_and_both_meeting_tiles(self):
        for step in bench.STEPS:
            for fault in ('click', 'stale-read', 'tail', 'stage-text', 'life', 'position', 'remote-life', 'timing'):
                _, args = example(step)
                events = args[-1]
                page = [e for e in events if e['name'] == 'heroes-gang-journal'][-1]
                read = [e for e in events if e['name'] == 'quest-journal-read'][-1]
                final = [e for e in events if e['name'] == 'heroes-partner-verified'][-1]
                if fault == 'click':
                    events[-4]['parameters']['componentId'] = 7364
                elif fault == 'stale-read':
                    events[-4], events[-3] = events[-3], events[-4]
                elif fault == 'tail':
                    read['tail'] = 'Earlier page'
                elif fault == 'stage-text':
                    page['page'] += "|@str@I gave Scarface Pete's candlestick to Katrine"
                    read['tail'] = page['page']
                elif fault == 'life':
                    page['lifeId'] += 1
                elif fault == 'position':
                    final['remote']['x'] += 1
                elif fault == 'remote-life':
                    final['remote']['lifeId'] += 1
                else:
                    final['local']['tick'] = 1
                with self.subTest(step=step, fault=fault), self.assertRaises(ValueError):
                    bench.verify_transfer(*args)

    def test_delayed_partner_waits_at_the_first_real_handshake(self):
        for step, signal, position in (('side-key', 'side-key', [2785, 3185, 0]),
                                       ('receive-candle', 'grip-defeated', [2780, 3198, 0])):
            case, (name, other, _, _, state, *_) = example(step, 'I02')
            state['player'].update(worldX=position[0], worldZ=position[1])
            state['tick'] = 15
            event = dict(name='heroes-partner-wait', signal=signal, partner=other, lifeId=1, tick=11,
                         x=position[0], z=position[1], level=0, key=int(step == 'receive-candle'), candles=0)
            alive = SimpleNamespace(poll=lambda: None)
            with self.subTest(step=step), TemporaryDirectory() as directory:
                game = SimpleNamespace(case=case, account=name, directory=Path(directory), lite=alive,
                    peer=SimpleNamespace(account=other, lite=alive), checkpoint_engine=alive, state=lambda: state)
                path = game.directory / 'task.log'
                path.write_text('[rs-activity-audit] ' + json.dumps(event) + '\n')
                delayed = bench.delay_partner(game, alive, step)
                self.assertEqual(delayed, dict(wait=11, released=15, itemId=bench.STEPS[step][2],
                                               signal=signal, position=position))
                state['player']['worldX'] += 1
                with self.assertRaisesRegex(ValueError, 'Receiver did not wait'):
                    bench.delay_partner(game, alive, step)
                state['player']['worldX'] -= 1
                for change in (dict(partner='other'), dict(signal='trading'), dict(key=1, candles=1)):
                    path.write_text('[rs-activity-audit] ' + json.dumps(dict(event, **change)) + '\n')
                    with self.assertRaisesRegex(ValueError, 'Unexpected partner'):
                        bench.delay_partner(game, alive, step)

    def test_both_roles_and_journal_checkpoints(self):
        for step in bench.STEPS:
            for scenario in (None, 'Q01', 'I02'):
                if scenario == 'I02' and bench.STEPS[step][1] != 'phoenix':
                    continue
                case, (name, other, _, cfg, start, end, events) = example(step, scenario)
                _, peer = example(PEER[step], 'Q01' if scenario == 'Q01' else None)
                game = SimpleNamespace(account=name, directory=Path('primary'), state=lambda: end,
                    peer=SimpleNamespace(account=other, directory=Path('peer')), peer_config=peer[3],
                    peer_initial=peer[4], peer_live=peer[5], peer_exit=0, peer_calls=[])
                delay = dict(wait=7, released=11, itemId=bench.STEPS[step][2]) if scenario == 'I02' else None
                with self.subTest(step=step, scenario=scenario), patch.object(bench, 'records', side_effect=[events, peer[-1]]), \
                        patch.object(bench, 'run_pair', return_value=delay), patch.object(bench, 'write'), \
                        patch.object(bench.local, 'digest', return_value='offline'):
                    self.assertEqual(bench.seed(case), cfg)
                    result = bench.exercise(game, case, start)
                    verify_outcome(result, case)
                    self.assertEqual(result['checks']['both-balances']['partner']['account'], other)

    def test_candles_require_each_remaining_exit_before_the_trade(self):
        _, args = example('share-candle')
        proof = bench.verify_transfer(*args)['exits']
        self.assertEqual([e['door'] for e in proof],[2621,2627])
        self.assertEqual([e['position'] for e in proof],[[2763,3197,0],[2774,3187,0]])
        events = args[-1]
        for mode in ('dispatch','side','landing','room','order','life','candles','ring','request'):
            rows = deepcopy(events)
            door, mansion = [e for e in rows if e['name'] == 'heroes-black-arm-crossed']
            packet = next(e for e in rows if e['name'] == 'interactLoc')
            if mode == 'dispatch':
                packet['outcome'] = 'failed'
            elif mode == 'side':
                packet['before']['player']['x'] -= 1
            elif mode == 'landing':
                mansion['state']['player']['plane'] = 1
            elif mode == 'room':
                rows.remove(door)
            elif mode == 'order':
                rows.remove(mansion)
                rows.insert(rows.index(door),mansion)
            elif mode == 'life':
                mansion['lifeId'] += 1
            elif mode in ('candles','ring'):
                door['state']['inventory'].remove(dict(id=1577 if mode=='candles' else 1588,count=1))
            else:
                rows.remove(mansion)
                rows.append(mansion)
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                bench.verify_transfer(*args[:-1],rows)
        # Between doors the first exit is already complete. The Q01 fixture
        # starts at the outdoor meeting, where neither crossing should occur.
        remaining = [e for e in events if e.get('id') != 2621 and e.get('parameters',{}).get('locId') != 2621]
        middle = deepcopy(args)
        middle[3]['position'].update(x=2763,z=3197)
        middle[4]['player'].update(worldX=2763,worldZ=3197)
        self.assertEqual(bench.verify_transfer(*middle[:-1],remaining)['exits'],proof[1:])
        _, outside = example('share-candle','Q01')
        self.assertEqual(bench.verify_transfer(*outside)['exits'],[])
        with self.assertRaises(ValueError):
            bench.verify_transfer(*outside[:-1],events)

    def test_reject_forged_accepts_wrong_partner_and_silent_inventory_loss(self):
        for mode in ('identity', 'new-life', 'missing-click', 'slot', 'changed-offer', 'unrelated-loss',
                     'missing-journal', 'wrong-peer', 'wrong-count', 'wrong-stage', 'one-sided'):
            _, args = example('share-candle')
            _, _, _, _, _, live, events = args
            if mode == 'identity':
                next(e for e in events if e['name'] == 'heroes-trade-request')['partner'] = 'wrong'
            elif mode == 'new-life':
                live['player']['lifeId'] += 1
            elif mode == 'missing-click':
                events[:] = [e for e in events if e.get('parameters', {}).get('componentId') != 3546]
            elif mode == 'slot':
                next(e for e in events if e['name'] == 'clickComponentWithOption')['parameters']['slot'] += 1
            elif mode == 'changed-offer':
                next(e for e in events if e.get('screen') == 'confirm')['myOffer'][0]['id'] = 1586
            elif mode == 'unrelated-loss':
                live['inventory'].pop(0)
            elif mode == 'missing-journal':
                events.pop(-2)
            elif mode == 'wrong-peer':
                [e for e in events if e['name'] == 'heroes-partner-verified'][-1]['remote']['candles'] = 0
            elif mode == 'wrong-count':
                events[-1]['count'] = 0
            elif mode == 'wrong-stage':
                next(e for e in events if e['name'] == 'heroes-gang-journal')['stage'] = 11
            else:
                events.remove(next(e for e in events if e['name'] == 'heroes-partner-verified'))
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                bench.verify_transfer(*args)

    def test_both_saved_profiles_must_match_their_own_gang(self):
        case, args = example('side-key')
        _, peer = example('give-key')
        game = SimpleNamespace(account='bird', directory=Path('primary'),
            peer=SimpleNamespace(account='black', directory=Path('peer')), peer_config=peer[3],
            peer_live=peer[5], peer_reloaded=deepcopy(peer[5]))
        with patch.object(bench.local, 'digest', return_value='offline'):
            with patch.object(bench, 'saved_stage', side_effect=[4, 11]):
                saved = bench.reload(game, case, args[5], args[5])
                self.assertEqual(saved['saved-checkpoint']['partner']['count'], 0)
            with patch.object(bench, 'saved_stage', side_effect=[4, 4]), self.assertRaises(ValueError):
                bench.reload(game, case, args[5], args[5])
            game.peer_reloaded['inventory'].append(dict(id=1586, count=1))
            with patch.object(bench, 'saved_stage', side_effect=[4, 11]), self.assertRaises(ValueError):
                bench.reload(game, case, args[5], args[5])


if __name__ == '__main__':
    unittest.main()

"""Single-client load cases and a second real player claiming the castle spawn."""
from contextlib import contextmanager
import json
import secrets
import time

import local_game as local
from load_supplies import CASTLE, complete, dispatched, verify_reload
from suite import require, write
from support import HERE, PICK, counts, events, start, tile


def prepare_game(game, case):
    if case.get('supplyTarget', {}).get('source') == 'dwarf-drop':
        return HERE / 'dwarf-engine.ts', {'RS_BENCH_DWARF': game.account}


@contextmanager
def other_player(game):
    folder = game.directory / 'rival'
    folder.mkdir()
    rival = local.LocalGame(game.candidate, game.engine, game.bun, folder, None, 'rival' + secrets.token_hex(3))
    rival.gateway_port = game.gateway_port
    for key in ('SERVER', 'GATEWAY_URL'):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600)
    rival.bot_env.write_text(''.join(f'{k}={v}\n' for k,v in rival.task_env.items()))
    save = game.profile_dir / (rival.account + '.sav')
    write(folder / 'seed.json', {'position': dict(zip(('x','z','level'), CASTLE)), 'inventory': []})
    try:
        seed = rival._spawn([game.bun, local.TOOLS / 'seed.ts', game.candidate, save, folder / 'seed.json'],
                            game.candidate, {}, 'seed.log')
        require(seed.wait() == 0, 'Could not seed rival')
        state = rival.attach('lite.log')
        require(tile(state) == CASTLE and not state['inventory'], 'Wrong rival setup')
        yield rival
    finally:
        for process in reversed(rival.processes):
            local.stop(process)


def exercise(game, case, initial, api):
    api['entry'](game, case, initial)
    if 'T01' not in case['scenarios']:
        require(case['scenarios'] == ['I02'], 'Unexpected load scenario')
        require(start(game, case).wait() == 0, 'Supply run failed, see task.log')
        return complete(game, case, initial, api)

    with other_player(game) as rival:
        base = game.directory / 'pick'
        controller = start(game, case, preload=[HERE / 'contest-pick.ts'], env={'RS_BENCH_CONTEST':str(base)})
        while not base.with_suffix('.ready').exists():
            require(controller.poll() is None and rival.lite.poll() is None, 'No live contest at castle')
            time.sleep(0.1)
        require(rival.start_script(HERE / 'claim-pick.ts').wait() == 0, 'Rival pickup failed')
        state = rival.state()
        actions = dispatched(events(rival), 'pickupItem')
        require(counts(state['inventory']) == {PICK:1} and len(actions) == 1 and
                actions[0]['parameters'] == {'itemId': PICK, 'x':3229, 'z':3223}, 'No rival claim evidence')
        base.with_suffix('.claimed').touch(exist_ok=False)
        require(controller.wait() == 0, 'Controller failed after contention')
        ready, gone = [json.loads(base.with_suffix(s).read_text()) for s in ('.ready', '.missing')]
        require(ready['tile'] == CASTLE and ready['tick'] < gone['tick'] and gone['count'] == 0,
                'Expected a fresh empty scan after the claim')
        trace = events(game)
        pickups = [e for e in dispatched(trace, 'pickupItem') if e['parameters']['itemId'] == PICK]
        source = case['supplyTarget']['source']
        require(source in ('bob','dwarf-drop'), 'Unhandled castle contention fallback')
        require(not any(e['before']['player']['plane'] == 2 for e in pickups),
                'Controller took a castle pickaxe after the rival')
        result = complete(game, case, initial, api)
        acquired = result['checks']['source-' + source]
        require(gone['tick'] < acquired['tick'], 'Acquired before the contested scan')
        require(any(e['name']=='requirement-source-outcome' and e.get('source')=='pickaxe-spawn'
                    and e.get('outcome')=='blocked' for e in trace), 'No failed castle search')
        fault = dict(original=ready, rival=actions[0]['parameters'], rivalTick=state['tick'], refreshed=gone)
        proof = dict(alternate=source, acquired=acquired)
        if source == 'dwarf-drop':
            prefix = 'FALADOR_DWARF '
            records = [json.loads(line[len(prefix):]) for line in (game.directory / 'engine.log').read_text().splitlines()
                       if line.startswith(prefix)]
            require([r['event'] for r in records] == ['depleted','roll','roll','restock-enabled']
                    and records[0]['id'] == PICK and records[0]['count'] == 0, 'Missing Bob stock fault or native rolls')
            first, second = records[1:3]
            require(first['roll'] == 120 and second['roll'] == 0 and first['tick'] < second['tick'],
                    'Expected a missed dwarf roll followed by a successful one')
            blocked = [e for e in trace if e['name'] == 'requirement-source-outcome' and e.get('source') == 'bob'
                       and e.get('outcome') == 'blocked' and e.get('reason') == 'out-of-stock']
            require(blocked and not dispatched(trace,'shopBuy') and any(
                    e.get('target', {}).get('name') == 'Bob' for e in dispatched(trace, 'interactNpc')),
                    'Bob purchase must fail for lack of stock')
            attacks = [e for e in dispatched(trace, 'interactNpc') if e.get('option','').lower() == 'attack'
                       and e.get('target', {}).get('id') in (118,120,121)]
            require(len(attacks) >= 2 and len(pickups) == 1 and
                    trace.index(blocked[0]) < trace.index(attacks[0]) < trace.index(attacks[1]) < trace.index(pickups[0]),
                    'No controlled miss, second fight and pickup after Bob')
            take = pickups[0]
            require([take['parameters']['x'], take['parameters']['z'], take['before']['player']['plane']] == second['tile']
                    and take['before']['tick'] < acquired['tick'], 'Pickup did not match the successful kill tile')
            fault.update(shop=records[0], rolls=[first, second], restock=records[3])
            proof.update(attacks=len(attacks), pickup=take['parameters'])
        else:
            require(not pickups, 'Unexpected pickaxe pickup on Bob route')
        result['faults']['T01'] = fault
        result['checks']['contention'] = proof
        return result

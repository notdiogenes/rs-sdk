"""Observe faults in the isolated world and prove that each declared cut fired."""
from pathlib import Path
import json

from suite import require
import dt_campaign as dt

HERE = Path(__file__).resolve().parent


def records(game, log, prefix):
    return [json.loads(line[len(prefix):]) for line in (game.directory / log).read_text().splitlines()
            if line.startswith(prefix)]


def loss_plan(game, case):
    loss = case['fixture'].get('loss')
    if loss:
        return HERE / 'engine.mjs', {'RS_BENCH_LOSS_ACTOR': game.account, 'RS_BENCH_LOSS_PLAN': json.dumps(loss)}


def check_retry(rows, probes, targets):
    result = {}
    for target in targets:
        observed = [p for p in probes if p['id'] == target]
        require([p['tag'] for p in observed[:3]] == ['no-effect', 'rejected', 'forward'],
                f'Missing {target} action cuts')
        empty, rejected, real = observed[:3]
        require(empty['tick'] < rejected['tick'] < real['tick'], f'{target} did not await fresh ticks')
        # Ghasts can turn a shark into one piece of rotten food at the Hollows.
        if target == 'boat':
            bags = [dict(p['bag']) for p in observed[:3]]
            food = [(b.pop('385', 0), b.pop('2959', 0)) for b in bags]
            require(bags[0] == bags[1] == bags[2] and all(sum(pair) == 7 for pair in food)
                    and food[0][0] >= food[1][0] >= food[2][0], 'Unexpected boat stock change')
        for key in ('life', 'progress', 'worn', 'bank') + (() if target == 'boat' else ('bag',)):
            require(empty.get(key) == rejected.get(key) == real.get(key), f'{target} changed {key} early')
        require(real['age'] <= 10000, 'Retry with stale observations')
        if target in ('bankWithdraw', 'bankDeposit'):
            require(len({(p['slot'], p['amount']) for p in observed[:3]}) == 1,
                    'Retry changed slot or quantity')
        if target in ('door', 'teleport'):
            require(empty['tile'] == rejected['tile'] == real['tile'], 'Crossing already happened')
        result[target] = dict(attempts=[p['tick'] for p in observed[:3]], tile=real['tile'],
                              bag=real['bag'], progress=real['progress'])
        if target == 'boat':
            # The last approach step can settle while a crossing is retried.
            # Confirm the departure side and the first movement after landing.
            require(all(level == 0 and max(abs(x - 3498), abs(z - 3381)) <= 3
                        for x, z, level in (p['tile'] for p in observed[:3])), 'Left the Hollows before boarding')
            walk = next((r['before'] for r in rows if r['name'] == 'walkTo' and
                         r['before']['tick'] > real['tick']), None)
            require(walk and walk['player']['plane'] == 0 and
                    max(abs(walk['player']['x'] - 3522), abs(walk['player']['z'] - 3284)) <= 2,
                    'No confirmed boat landing before onward movement')
            result[target]['landing'] = dict(tick=walk['tick'], player=walk['player'])
    return result


def launch(game, case, env, script):
    fixture = case['fixture']
    probe = fixture.get('probe')
    if 'loss' in fixture:
        probe = {'mode': 'loss'}
    if not probe:
        require(game.start_script(script, env=env).wait() == 0, 'Barrows failed. See task.log')
        return [], {}
    env = dict(env, RS_BARROWS_FAULT=json.dumps(probe))
    planned = {}
    stop = probe['mode'] == 'stop'
    log = 'cut.log' if stop else 'task.log'
    task = game.start_script(script, preload=(HERE / 'faults.mjs',), env=env, log=log)
    status = task.wait()
    probes = records(game, log, 'BARROWS_PROBE ')
    if stop:
        require(status == 75 and probes[-1]['tag'] == 'committed', 'No committed action cut')
        first, last = probes
        require(last['tick'] > first['tick'] and first['bag'].get('952', 0) == 0 and last['bag']['952'] == 1
                and first['bank']['952'] == 1 and not last['bank'].get('952'), 'Expected one spade withdrawal')
        require(not any(r['name'] == 'barrows-ready' for r in dt.events(game, log)), 'Premature checkpoint')
        planned['1'] = last
        require(game.start_script(script, env=env).wait() == 0, 'Barrows did not resume the original client')
    else:
        require(status == 0, 'Barrows failed during fault. See task.log')
    return probes, planned


def check(game, case, config, initial, state, rows, probes, observed):
    fixture = case['fixture']
    if 'loss' in fixture:
        from loss_checks import check_loss
        return {'C01': check_loss(game, case, rows, probes, observed, config, initial, state)}
    if 'probe' not in fixture:
        return {}
    probe = fixture['probe']
    if probe['mode'] == 'standalone':
        require(case['id'] == 'standalone' and observed.get('standalone'), 'Missing standalone probe')
        return {}
    if probe['mode'] == 'missing-manor':
        require(len(probes) == 1 and probes[0]['tag'] == 'manor-spade-hidden' and
                probes[0]['tile'] == [3120, 3359, 0] and probes[0]['itemId'] == 952 and
                probes[0]['count'] > 0 and not probes[0]['bag'].get('952'),
                'The Draynor spade observation was not withheld')
        return {'I02': {'hidden': probes[0]}}
    if probe['mode'] == 'journal':
        require(probes and probes[0]['tag'] == 'omitted' and observed['prepare']['priestSource'] == 'saved',
                'Missing journal fallback not exercised')
        return {}
    if probe['mode'] == 'stop':
        start, = [r for r in rows if r['name'] == 'barrows-start']
        require(start['inventory'].count(952) == 1 and probes[-1]['tick'] <= start['tick'],
                'Missing committed spade on restart')
        require(not any(r['name'] == 'pickupItem' for r in rows), 'Duplicate tool acquisition')
        return dict(R01=probes[-1], R02=dict(tick=start['tick'], inventory=start['inventory']))
    proof = check_retry(rows, probes, probe['targets'])
    result = dict(A01=proof)
    if 'N02' in case['scenarios']:
        if 'boat' in proof:
            require([r['sent'] for r in rows if r['name'] == 'barrows-boat'][:3] == [True, False, True],
                    'No confirmed recovery from the interrupted boat crossing')
            result['N02'] = proof['boat']
        else:
            require(len([r for r in rows if r['name'] == 'barrows-door-retry']) >= 2, 'No retries on the door')
            result['N02'] = proof['door']
    return result

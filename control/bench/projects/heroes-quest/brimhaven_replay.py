"""Two-player diagnostic from the Brimhaven gangplank. Never a J0 or qualification run."""
import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys
from zlib import crc32

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'script-project'))
try:
    from local_game import TICK_MS, digest
    from main import revision, timestamp
    from suite import ROOT, require, write
    import black_arm_cases as arm
    import black_arm_solo
    import heroes_full as full
    from heroes_grip import verify_fight
    from heroes_seeds import make_seed
    from ice_dialog import single, verify_journal
    import heroes_reward as reward
finally:
    sys.path.pop(0)


def seed(role):
    """Match the post-ferry kit, before Trobert, Grip or either trade."""
    require(role in full.BRANCH, 'Unknown gang')
    step = 'black-arm-outbound'
    cfg = arm.seed(dict(id='brimhaven-ashore', values={'gang': 'black-arm'}, steps=[step],
                        fixture=arm.fixture(step, source='ashore'), scenarios=['Q01'], outcome='pass'))
    if role == 'phoenix':
        cfg['varps'] = make_seed(role)['varps']
        cfg['varps'][188] = 2
        cfg['equipment'] = [i for i in cfg['equipment'] if i['id'] not in arm.ARMOUR]
        cfg['inventory'].extend(dict(id=i, count=55) for i in (556, 558))
    return cfg


def start(client, role, initial):
    cfg = seed(role)
    black_arm_solo.start(cfg, initial)
    require(initial['player']['name'].casefold() == client.account, 'Wrong Brimhaven account')
    path = client.directory / 'initial.sav'
    data = path.read_bytes()
    offset = 28 + 21 * 5
    count = int.from_bytes(data[offset:offset+2], 'big')
    require(data[:4] == b'\x20\x04\x00\x06' and count > 188 and
            crc32(data[:-4]) == int.from_bytes(data[-4:], 'big'), 'Invalid initial profile')
    for i in (145, 146, 188):
        at = offset + 2 + i * 4
        require(int.from_bytes(data[at:at+4], 'big') == cfg['varps'].get(i, 0), 'Wrong gang or journal seed')
    # v6 omits empty containers. The observed inventory and equipment fill both.
    require(data[offset + 2 + 4 * count] == 2, 'Unexpected bank stock')
    return digest(path)


def route(role, partner, life, events):
    """Check the actual suffix of the route, including the unpaid approach and paid return."""
    order = list(full.BRANCH[role])
    order = order[order.index(role + '-outbound'):]
    decisions = reward.named(events, 'heroes-gang-route')
    require([e['step'] for e in decisions] == order, 'Missing or unexpected gang decision')
    prior = single(events, 'heroes-accepted')
    handoffs, trades = {}, {}
    for decision, step, successor in zip(decisions, order, order[1:] + ['reward'], strict=True):
        if step.endswith(('-outbound', '-return')):
            row, = [e for e in reward.named(events, 'heroes-gang-travel-ready') if e['step'] == step]
            if step.endswith('-outbound'):
                require(row['route'] == 'ashore' and row['cost'] == 0 and row['coins'] == 90,
                        'Already ashore at Brimhaven')
            else:
                require(row['route'] in ('brimhaven', 'karamja') and row['cost'] == 30 and row['coins'] == 60,
                        'Missing paid return crossing')
        else:
            row = single(events, 'heroes-' + step + '-ready')
        begin, end = events.index(decision), events.index(row)
        require(events.index(prior) < begin < end and decision['lifeId'] == row['lifeId'] == life and
                row['next'] == successor and prior['tick'] <= row['tick'] == row['state']['tick'] and
                row['state']['questPoints'] == 55 and dict(row['state']['journal'])['7363'] == 'in-progress',
                'Wrong handoff for ' + step)
        stage = full.BRANCH[role][step]
        if step in full.PEER:
            trades[step] = full.trade(events[begin:end+1], step, partner, life)
        else:
            require(row['stage'] == stage, 'Wrong journal after ' + step)
        handoffs[step] = dict(tick=row['tick'], stage=stage)
        prior = row
    require(prior['source'] == 'exchange' and prior['partner'] == partner, 'Missing leader exchange')
    return dict(handoffs=handoffs, trades=trades)


def verify(role, account, partner, initial, live, events):
    life = initial['player']['lifeId']
    require(live['player']['name'].casefold() == account != partner and live['player']['lifeId'] == life and
            not live.get('trade', {}).get('isOpen') and not any(
                reward.named(events, key) for key in ('heroes-death', 'heroes-respawn', 'heroes-exit', 'heroes-rerun')),
            'Changed account, life or interrupted controller')
    entry = single(events, 'heroes-accepted')
    verify_journal(events[:events.index(entry)+1], 1, initial)
    result = route(role, partner, life, events)
    result.update(account=account, partner=partner, role=role, lifeId=life,
                  award=full.claim(events, role, life, live))
    if role == 'phoenix':
        result['grip'] = single(events, 'heroes-grip-defeat')
    else:
        lure = reward.named(events, 'heroes-grip-lured')[-1]
        key = single(events, 'heroes-keyring-received')
        chest = single(events, 'heroes-chest-received')
        require(key['tick'] < chest['tick'] and chest['itemId'] == 1577 and
                (chest['before'], chest['after']) == (0, 2) and reward.bag(chest['state'])[1577] == 2,
                'Missing two earned candlesticks')
        result['grip'] = dict(lure=lure['index'], index=key['index'], x=key['x'], z=key['z'])
    return result


def encounter(logs, black, phoenix):
    def span(role, first, last):
        rows = logs[role]
        begin = rows.index(single(rows, 'heroes-' + first + '-ready'))
        end = rows.index(single(rows, 'heroes-' + last + '-ready'))
        require(begin < end, 'Wrong Grip encounter boundaries')
        return rows[begin+1:end+1]
    return verify_fight(span('black-arm', 'give-key', 'keyring'), span('phoenix', 'side-room', 'grip'),
                        black, phoenix)


def progress(path):
    """Keep the last reported effect on failures without disclosing character names."""
    result = {}
    if path.is_file():
        try:
            for event in full.audit(path):
                if event['name'] == 'heroes-gang-route':
                    result['attempted'] = event['step']
                if event['name'].endswith('-ready') and 'next' in event:
                    result.update(last=event.get('step', event['name'][7:-6]),
                                  tick=event['tick'], next=event['next'])
        except (json.JSONDecodeError, UnicodeDecodeError):
            result['truncated'] = True
    return result


def exercise(game, initial):
    clients = {'phoenix': game, 'black-arm': game.peer}
    starts = {'phoenix': initial, 'black-arm': game.peer_initial}
    saves = {r: start(c, r, starts[r]) for r, c in clients.items()}
    full.pair.run_pair(game, 'reward', 'reward')
    live = {'phoenix': game.state(), 'black-arm': game.peer_live}
    logs = {r: list(full.audit(c.directory / 'task.log')) for r, c in clients.items()}
    reports = {r: verify(r, c.account, clients[full.OTHER[r]].account, starts[r], live[r], logs[r])
               for r, c in clients.items()}
    trades = full.reconcile(reports['phoenix'], reports['black-arm'])
    fight = encounter(logs, game.peer.account, game.account)
    for role, client in clients.items():
        result = reports[role]
        del result['account'], result['partner']
        proof = reward.earned_rerun(client, live[role])
        require(client.state()['player']['name'].casefold() == client.account, 'Rerun changed account')
        result.update(initialSha256=saves[role], rewardSha256=proof['sha256'],
                      savedStage=proof['checkpoint']['stage'], rerunTick=proof['ready']['tick'])
    return dict(roles=reports, transfers=trades, casts=len(fight['casts']))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New private run directory')
    parser.add_argument('--engine', type=Path, default=ROOT)
    parser.add_argument('--bun', default='bun')
    args = parser.parse_args()
    require(__debug__, 'Run without Python optimization so all evidence checks are enabled')
    engine, output, bun = args.engine.resolve(), args.output.resolve(), shutil.which(args.bun)
    require(bun and (engine / 'server/engine/data/pack').is_dir(), 'Install Bun and pack the local engine')
    summary = dict(diagnostic='brimhaven-to-reward', freshGatePasses=0, tickMs=TICK_MS, candidate=revision(ROOT),
                   engine=revision(engine), startedAt=timestamp(), outcome='interrupted')
    output.mkdir(mode=0o700)
    game = full.FullGame(ROOT, engine, str(Path(bun).resolve()), output, None, 'sp' + secrets.token_hex(5)[:9])
    game.case = dict(steps=['reward'], fixture=dict(group='brimhaven', peerStep='reward'), outcome='pass')
    game.peer_config = seed('black-arm')
    try:
        with game.started(seed('phoenix')) as initial:
            summary.update(exercise(game, initial))
        summary['outcome'] = 'pass'
    except Exception as error:
        summary.update(outcome='fail', error=type(error).__name__)
        raise
    finally:
        summary['reported'] = {'phoenix': progress(output / 'task.log'),
                               'black-arm': progress(output / 'partner' / 'task.log')}
        summary['finishedAt'] = timestamp()
        write(output / 'diagnostic.json', summary)
        print(f"Brimhaven diagnostic {summary['outcome']} (zero fresh credit) · {output}", flush=True)


if __name__ == '__main__':
    main()

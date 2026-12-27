"""A settled completed journal must exit before any new gameplay dispatch."""
from hashlib import sha256
import json

import dt_campaign as dt
from local_game import TICK_MS
from suite import require


def prepare_game(game, helper):
    ports = (game.engine_port, game.web_port, game.management_port, game.hiscores_port)
    return helper, dict(RS_BENCH_TERMINAL_ACTOR=game.account, RS_BENCH_TERMINAL_PORTS=','.join(map(str, ports)))


def clock(game):
    samples = [json.loads(l.split(' ', 1)[1]) for l in (game.directory / 'engine.log').read_text().splitlines()
               if l.startswith('DT_CLOCK ')]
    require(len(samples) == 1, 'Expected one local engine clock observation')
    sample = samples[0]
    require(sample['tick'] > sample['first'] and sample['simulation'] == bool(game.simulation),
            'Clock did not advance in the requested mode')
    if not game.simulation:
        require(sample['tickMs'] == TICK_MS == 400, 'Expected a 400 ms realtime engine')
    return sample


def coverage():
    """Only for a settled reward, fresh dedicated client and safe-bank start."""
    reasons = {
        'H01': 'A new local client starts at a safe bank with no inherited menu or previous task. Fleet Desk switches are a separate launch boundary.',
        'H02': 'The dedicated client has no previous worker to stop or replace. Late prior-owner effects require the separate Fleet Desk handoff.',
        'N01': 'A settled journal requires no destination or traversal. The rerun must stay on the exact starting tile.',
        'N02': 'No navigation is allowed after the completed journal is read.',
        'T01': 'Already complete requires no target or resource claim.',
        'I01': 'There is no item operation or slot requirement. The loaded rerun still exercises a full backpack.',
        'I02': 'The completed path must leave all possessions untouched and has no prerequisite or supply request.',
        'D01': 'This checkpoint starts with both reward and dialogue already settled. Reward dialogue is verified at the finish checkpoint.',
        'A01': 'The only legal effect is the completed exit. Any gameplay dispatch fails verification.',
        'R01': 'There is no in-game transaction to delay or commit on the no-op branch.',
        'R02': 'This is the fresh-login check after the reward was saved. Mid-action stale observations and restarts belong to the unfinished checkpoints.',
        'C01': 'A safe bank start and immediate no-op exit have no outstanding gameplay action, hostile encounter or item at risk.',
        'S01': 'A completed quest has no work cycle or training finish mode.',
        'V01': 'The no-op journal read needs no quest-specific assets, routes or market data. Worker deployment is outside this account check.',
    }
    return {**{k: dict(inapplicable=v) for k, v in reasons.items()}, 'Q01': 'apply'}


def _settled(state):
    require(not state['dialog']['isOpen'] and not state['dialog'].get('isWaiting')
            and not state['modalOpen'] and not state.get('bank', {}).get('isOpen'),
            'Expected a settled completed journal without dialogue, reward, modal or bank interface')


def exercise(game, case, initial, config, script, journal, points):
    require(case['steps'] == ['completed'], 'This check is restricted to the completed-journal branch')
    dt.check_entry(game, config, initial, journal, 'complete', points)
    _settled(initial)
    env = {game.scope['env']: game.scope['stop']} if game.scope else None
    task = game.start_script(script, env=env)
    require(task.wait() == 0, 'Completed journal controller failed')
    rows = dt.events(game)
    log = (game.directory / 'task.log').read_bytes()
    markers = [json.loads(line.split('] ', 1)[1]) for line in log.decode().splitlines()
               if line.startswith('[pickpocket-demo] {')]
    markers = [m for m in markers if m.get('stage') == 'quest-already-complete']
    require(len(markers) == 1 and markers[0].get('quest'), 'No unique completed quest marker')
    require([e['name'] for e in rows if e['kind'] == 'phase'] == ['quest-journal-preflight'],
            'Unexpected quest phase after completed login')
    require(not any(e['kind'] == 'action' for e in rows), 'Unexpected gameplay dispatch on completed journal')
    require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in rows),
            'Missing successful audit exit')
    live = game.wait_for_state(lambda state: state['tick'] > initial['tick'])
    _settled(live)
    unchanged = dt.reload_check(initial, live, journal)
    proof = dict(**unchanged, marker=markers[0], actions=0, auditSha256=sha256(log).hexdigest())
    return dict(outcome='pass', checks=dict(entry=dict(tick=initial['tick'], points=points, settled=True),
                                            observed=proof, clock=clock(game)),
                faults={'Q01': proof} if 'Q01' in case['scenarios'] else {},
                handoffs=[dict(step='completed', tick=live['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded, journal):
    _settled(reloaded)
    receipt = dt.reload_check(live, reloaded, journal)
    require(dt.saved(game.directory / 'initial.sav') == dt.saved(game.directory / 'checkpoint.sav'),
            'Inventory, equipment or bank changed on completed rerun')
    return {'saved-checkpoint': dict(**receipt, bankUnchanged=True)}

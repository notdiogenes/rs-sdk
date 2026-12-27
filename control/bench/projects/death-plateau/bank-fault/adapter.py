"""Require an actual native missed/refused bread withdrawal then exact recovery."""
from pathlib import Path
import json
import sys
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
sys.path.insert(0, str(HERE.parent))
import dt_campaign as dt
import dt_terminal
import stages
from chain import saved_progress
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
TARGET = [5382, 2309, 0, 1]
VARPS = {314: 10, 315: 1, 316: 51200}


def seed_config(case):
    require(case['steps'] == ['supplies'] and case['fixture']['bankFault'] in ('withdraw-miss', 'withdraw-rejected'),
            'Unexpected supplies withdrawal fault')
    return stages.seed(dict(case, fixture={'staged': True, 'bank': 2309}))


def prepare_game(game, case):
    helper, env = dt_terminal.prepare_game(game, HERE / 'engine.mjs')
    return helper, dict(env, RS_BENCH_PLATEAU_BANK=case['fixture']['bankFault'])


def fault_proof(mode, trace, rows, handoff):
    require(len(trace) == 2 and [e['phase'] for e in trace] == ['injected', 'retry'], 'Missing one injected request and real retry')
    first, retry = trace
    require(first['accepted'] is (mode == 'withdraw-miss') and first['suppressed'] == 1 and retry['accepted'] is True,
            'Incorrect native miss or rejection')
    for e in trace:
        before, after = e['before'], e['after']
        require(e['target'] == TARGET and before['mode'] == after['mode'] == mode and before['held'] == 9 and before['stored'] == 1
                and all(s['stage'] == 10 and s['path'] == 1 and s['bits'] == 51200 and s['tile'][2] == 0 for s in (before,after)),
                'Wrong stage, target or opening quantity')
    require(first['before'] == first['after'] and first['before']['tick'] < retry['before']['tick'], 'First request changed state or retry was stale')
    require((retry['after']['held'], retry['after']['stored']) == (10,0), 'Retry did not transfer exactly one unit')
    attempts = [e for e in rows if e['name'] == 'bankWithdraw' and e['outcome'] == 'dispatched']
    require(len(attempts) == 2 and all(e['parameters'] == {'slot':0,'amount':1} for e in attempts)
            and attempts[0]['before']['tick'] < attempts[1]['before']['tick'] <= handoff['tick'], 'Missing exact SDK retry before handoff')
    require(dt.counts(handoff['inventory'])[2309] == 10 and handoff['journal'] == 'in-progress' and handoff['points'] == 0,
            'Supply handoff without ten bread or journal changed')
    return {'native': trace, 'dispatches': attempts, 'handoffTick': handoff['tick']}


def exercise(game, case, initial):
    config = seed_config(case)
    dt.check_entry(game, config, initial, 8438, 'in-progress', 0)
    require(saved_progress(game.directory / 'initial.sav') == VARPS, 'Wrong entry varps')
    task = game.start_script(SCRIPT, env={'RS_DT_STOP':'supplies'}, preload=[HERE.parent / 'boundary.mjs'])
    require(task.wait() == 86, 'Controller did not retry and reach its supplies boundary')
    rows = dt.events(game)
    handoff, = [e for e in rows if e['name'] == 'plateau-handoff' and e['step'] == 'supplies']
    live = game.state()
    expected = dt.counts(config['inventory']); expected[2309] += 1
    require(dt.counts(handoff['inventory']) == expected == dt.counts(live['inventory']) and handoff['hp'] > 0
            and handoff['lifeId'] == initial['player']['lifeId'] and dt.tile(live) == handoff['player']
            and not handoff['dialog'] and handoff['modal'] == -1, 'Changed kit, life or interface at handoff')
    trace = [json.loads(line.partition(' ')[2]) for line in (game.directory / 'engine.log').read_text().splitlines() if line.startswith('PLATEAU_BANK ')]
    proof = fault_proof(case['fixture']['bankFault'], trace, rows, handoff)
    return dict(outcome='pass', checks=dict(clock=dt_terminal.clock(game),handoff=handoff,withdrawal=proof),
                faults={'A01':proof},handoffs=[dict(step='supplies',tick=handoff['tick'],evidence=handoff)],
                plannedStops={'1':dict(step='supplies',tick=handoff['tick'],exit=86)})


def verify_reload(game, case, live, reloaded):
    proof = stages.reload(game,case,live,reloaded)
    require(saved_progress(game.directory / 'checkpoint.sav') == VARPS and dt.counts(reloaded['inventory'])[2309] == 10,
            'Wrong persisted journal or bread quantity')
    return proof

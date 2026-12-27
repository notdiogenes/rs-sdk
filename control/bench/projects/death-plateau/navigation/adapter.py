"""Follow the ordinary Tenzing route and stop at the observed scouting handoff."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
sys.path.insert(0, str(HERE.parent))
import dt_campaign as dt
import dt_terminal
from chain import saved_progress
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
BAG = {3104: 1, 995: 3450, 1905: 1, 2028: 1}
DOOR = [2820, 3557, 3746, 1]
STILE = [2817, 3562, 3730, 1]
SCOUT = [2866, 3609, 0]


def seed_config(case):
    require(case['fixture']['mode'] == case['id'] in ('clean', 'north-miss'), 'Unknown navigation case')
    return dt.fixture(2821, 3555, dt.items(3104, (995, 3450), 1905, 2028), [],
                      varps={314: 10, 315: 7, 316: 100 << 9})


def prepare_game(game, case):
    helper, env = dt_terminal.prepare_game(game, HERE / 'engine.mjs')
    return helper, dict(env, RS_BENCH_PLATEAU_NAV=case['fixture']['mode'])


def inside(tile):
    x, z, plane = tile
    return plane == 0 and ((z == 3554 and 2819 <= x <= 2821) or
                           (z in (3555, 3556) and 2819 <= x <= 2822) or
                           (z == 3557 and 2820 <= x <= 2821))


def navigation(trace, missed):
    head = ['miss', 'retry'] if missed else ['native']
    phases = [e['phase'] for e in trace]
    require(phases[:len(head)+1] == head + ['landed'] and phases[-2:] == ['stile', 'scouted'],
            'Expected a single native landing before the stile and scout')
    require(all(e['mode'] == ('north-miss' if missed else 'clean') and e['tile'][2] == 0 and
                e['map'] == 1 and e['stage'] == 10 and e['bits'] == 51200 and
                e['path'] == (8 if e['phase'] == 'scouted' else 7) for e in trace),
            'Unexpected quest, map, plane or wager change')
    require(all(a['tick'] <= b['tick'] for a, b in zip(trace, trace[1:])) and
            trace[len(head)-1]['tick'] < trace[len(head)]['tick'] < trace[-2]['tick'] < trace[-1]['tick'],
            'Unordered engine observations')
    for e in trace[:len(head)]:
        require(e['target'] == DOOR and e['direct'] is False and e['accepted'] is True and inside(e['tile']),
                'North door was not a blocked, accepted interaction from the inside')
    if missed:
        require(trace[0]['suppressed'] == 1 and trace[0]['tick'] < trace[1]['tick'],
                'Expected one missed interaction and a fresh exact retry')
    require(trace[len(head)]['tile'] == [2820, 3558, 0] and trace[-2]['tile'] == [2817, 3564, 0],
            'Wrong side after a native transition')
    # Preserve actual post-landing route churn. A second action before the
    # first landing, a missing return or another injected miss fails this check.
    outside = True
    for e in trace[len(head)+1:-2]:
        if e['phase'] == 'later-door':
            continue
        if outside:
            require(e['phase'] == 'recross' and inside(e['tile']), 'Unexpected return through hut')
        else:
            require(e['phase'] == 're-exit' and e['tile'] == [2820, 3558, 0], 'Missing north re-exit')
        outside = not outside
    x, z, _ = trace[-1]['tile']
    require(outside and 2864 <= x <= 2871 and 3608 <= z <= 3615, 'Wrong scout trigger zone')
    return trace


def outcome(case, rows, trace, clock):
    missed = case['id'] == 'north-miss'
    navigation(trace, missed)
    require([e['journalStage'] for e in rows if e['name'] == 'death-plateau-secret-way'] == [7],
            'Expected the map stage only')
    scout, = [e for e in rows if e['name'] == 'death-plateau-scouted']
    mark, = [e for e in rows if e['name'] == 'plateau-handoff' and e['step'] == 'path']
    dispatches = []
    for e in rows:
        if e['name'] != 'interactLoc':
            continue
        params, before = e['parameters'], e['before']
        player = before['player']
        dispatches.append(dict(target=[params[k] for k in ('x', 'z', 'locId', 'optionIndex')],
                               tick=before['tick'], revision=before['revision'], outcome=e['outcome'],
                               tile=[player[k] for k in ('x', 'z', 'plane')]))
    attempts = 2 if missed else 1
    require(len(dispatches) >= attempts + 1 and
            all(e['target'] == DOOR and e['outcome'] == 'dispatched' and inside(e['tile'])
                for e in dispatches[:attempts]), 'Missing SDK north-door dispatch')
    if missed:
        require(dispatches[0]['tick'] < dispatches[1]['tick'] and
                dispatches[0]['revision'] < dispatches[1]['revision'], 'No fresh SDK observation on retry')
    require(all(e['target'] == DOOR for e in dispatches[:-1]) and
            dispatches[-1]['target'] == STILE and dispatches[-1]['outcome'] == 'dispatched' and
            dispatches[-1]['tile'] == [2817, 3561, 0] and
            dispatches[attempts-1]['tick'] < dispatches[-1]['tick'] < scout['tick'],
            'Missing actual stile approach after door recovery')
    require(scout['map'] == 1 and mark['tick'] == scout['tick'] and mark['player'] == SCOUT and
            mark['hp'] > 0 and mark['points'] == 0 and mark['journal'] == 'in-progress' and
            not mark['dialog'] and mark['modal'] == -1 and dt.counts(mark['inventory']) == BAG,
            'Unexpected scouting handoff, outstanding UI or changed inventory')
    faults = {'N01': dict(blocked=trace[0], landing=trace[2]), 'N02': trace[:3]} if missed else {}
    return dict(outcome='pass', checks=dict(clock=clock, navigation=trace, dispatches=dispatches, handoff=mark),
                faults=faults, handoffs=[dict(step='path', tick=mark['tick'], evidence=mark)],
                plannedStops={'1': dict(step='path', tick=mark['tick'], exit=86)})


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, 8438, 'in-progress', 0)
    require(saved_progress(game.directory / 'initial.sav') == cfg['varps'], 'Incorrect saved quest stage')
    task = game.start_script(SCRIPT, env={'RS_DT_STOP': 'path'}, preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Controller did not stop at the path handoff')
    trace = [json.loads(line.partition(' ')[2]) for line in (game.directory / 'engine.log').read_text().splitlines()
             if line.startswith('PLATEAU_NAV ')]
    result = outcome(case, dt.events(game), trace, dt_terminal.clock(game))
    require(result['checks']['handoff']['lifeId'] == initial['player']['lifeId'], 'Life changed on the path')
    return result


def verify_reload(game, case, live, reloaded):
    for state in (live, reloaded):
        require(state['inGame'] and not state['player']['isDead'] and state['player']['hp'] > 0 and
                dt.tile(state) == SCOUT and state['questJournal']['8438'] == 'in-progress' and
                state['questPoints'] == 0 and not state['modalOpen'] and not state['dialog']['isOpen'] and
                dt.counts(state['inventory']) == BAG and not state['equipment'], 'Changed scouting handoff')
    path = game.directory / 'checkpoint.sav'
    require(not dt.saved(path)[2], 'Unexpected bank change')
    progress = saved_progress(path)
    require(progress == {314: 10, 315: 8, 316: 51200}, 'Missing persisted scout or changed wager purse')
    return {'saved-checkpoint': dict(tile=dt.tile(reloaded), inventory=dt.counts(reloaded['inventory']),
                                     bankEmpty=True, points=0, progress=progress)}

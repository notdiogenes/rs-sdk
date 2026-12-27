"""Probe the actual four-slot loadout request before starting Tenzing's route."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL = '8438'
REQUIRED = 4
# Deposit the last removable slot first. The rune stack shares an existing bank slot.
CLUTTER = [436, 438, (556, 50), 1511, 1519, 440]
PROTECTED = [309, (314, 40), 1905, 1905, 1905, 2028]


def seed_config(case):
    load = case['fixture']
    extras = PROTECTED if load['protected'] else CLUTTER[:6 - load['free']]
    bag = dt.items(*([333, 2309] * 10), 2351, (995, 3600), *extras)
    require(len(bag) == 28 - load['free'], 'Unexpected slot count')
    return dt.fixture(2809, 3441, bag, dt.items((385, 3), (556, 7)),
                      varps={314: 10, 315: 1, 316: 100 << 9}, equipment=[dict(id=1101, count=1, slot=4)])


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def expected(case):
    cfg = seed_config(case)
    load = case['fixture']
    n = 0 if load['protected'] else max(0, REQUIRED - load['free'])
    carried = cfg['inventory'][:len(cfg['inventory']) - n]
    released = cfg['inventory'][len(carried):][::-1]
    return (dt.counts(carried), dt.counts(cfg['equipment']), dt.counts(cfg['bank'] + released)), released


def confirm(state, stores):
    require(state['inGame'] and not state['player']['isDead'] and state['player']['hp'] == 99,
            'Dead, disconnected or damaged')
    require(state['questJournal'][JOURNAL] == 'in-progress' and state['questPoints'] == 0,
            'Unexpected quest advancement')
    require(not state['modalOpen'] and not state['dialog']['isOpen'] and not state['bank']['isOpen'],
            'Unexpected outstanding interface')
    require(dt.counts(state['inventory']) == stores[0] and dt.counts(state['equipment']) == stores[1],
            'Unexpected backpack or gear change')


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, int(JOURNAL), 'in-progress', 0)
    start = 28 - len(initial['inventory'])
    require(start == case['fixture']['free'], 'Wrong entry capacity')
    task = game.start_script(SCRIPT, env={'RS_DT_STOP': 'supplies'}, preload=[HERE / 'boundary.mjs'])
    code = task.wait()
    rows = dt.events(game)
    live = game.state()
    stores, released = expected(case)
    confirm(live, stores)
    free = 28 - len(live['inventory'])
    require(free == start + len(released), 'Unexpected final slot count')
    loadouts = [e for e in rows if e['name'] == 'quest-bank-loadout' and e['requiredSlots'] == REQUIRED]
    require(loadouts and loadouts[0]['outcome'] == ('needed' if start < REQUIRED else 'skipped'),
            'Missing or unexpected four-slot request')
    releases = [e for e in rows if e['name'] == 'quest-bank-space-release']
    require(len(releases) == len(released), 'Wrong number of slot releases')
    for i, (event, item) in enumerate(zip(releases, released)):
        require((event['before'], event['freeSlots'], event['requiredSlots']) == (start + i, start + i + 1, REQUIRED)
                and all(event['item'][k] == item[k] for k in ('id', 'count')), 'Wrong item or slot release')
    deposits = [e['parameters'] for e in rows if e['name'] == 'bankDeposit' and e['outcome'] == 'dispatched']
    require(deposits == [dict(slot=27 - start - i, amount=item['count']) for i, item in enumerate(released)],
            'Unexpected bank deposit')
    require(not any(e['name'] in ('bankWithdraw', 'dropItem') for e in rows), 'Unexpected withdrawal or drop')
    marks = [e for e in rows if e['name'] == 'plateau-handoff']
    capacity = dict(required=REQUIRED, before=start, after=free, released=released, deposits=deposits,
                    inventory=stores[0], equipment=stores[1])
    checks = dict(clock=dt_terminal.clock(game), capacity=capacity)
    faults = {'I01': dict(free=start, protected=case['fixture']['protected'])} if case['scenarios'] else {}
    if case['fixture']['protected']:
        require(code == 1 and not marks and case['reason'] in (game.directory / 'task.log').read_text(),
                'Missing specific protected backpack refusal or unexpected onward dispatch')
        checks['block'] = dict(reason=case['reason'], exit=code, tick=live['tick'])
        return dict(outcome='block', reason=case['reason'], checks=checks, faults=faults)
    mark, = marks
    require(code == 86 and mark['step'] == 'supplies' and mark['hp'] == 99 and mark['points'] == 0
            and mark['journal'] == 'in-progress' and mark['player'] == dt.tile(live)
            and dt.counts(mark['inventory']) == stores[0] and free >= REQUIRED,
            'Expected settled supplies boundary')
    checks['handoff'] = dict(tick=mark['tick'], tile=mark['player'], journal=mark['journal'], free=free)
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step='supplies', tick=mark['tick'], evidence=checks['handoff'])],
                plannedStops={'1': dict(step='supplies', exit=code, tick=mark['tick'])})


def verify_reload(game, case, live, reloaded):
    stores, _ = expected(case)
    require(dt.saved(game.directory / 'checkpoint.sav') == stores, 'Unexpected saved bag, gear or bank')
    confirm(live, stores)
    confirm(reloaded, stores)
    require(dt.tile(live) == dt.tile(reloaded), 'Changed checkpoint tile')
    require(live['questJournal'] == reloaded['questJournal'] and
            {s['name']: s['experience'] for s in live['skills']} ==
            {s['name']: s['experience'] for s in reloaded['skills']}, 'Changed journal or XP on reload')
    return {'saved-checkpoint': dict(tile=dt.tile(reloaded), journal='in-progress', points=0,
                                     inventory=stores[0], equipment=stores[1], bank=stores[2])}

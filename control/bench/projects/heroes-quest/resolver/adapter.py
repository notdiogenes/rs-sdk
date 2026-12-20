"""Legal entry points for the guild application and the three-item hand-in."""
import json
from suite import require

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)
ITEMS = (1579, 1583, 2149)
ENTRY = 'control/tasks/quests/heroes-quest.ts'
# Merlin, Shield (Phoenix), Lost City and Dragon Slayer, plus 43 other points.
POINTS = {14: 7, 146: 10, 147: 6, 176: 10, 144: 100, 62: 6, 32: 3, 80: 4, 226: 7, 178: 3,
          273: 110, 0: 11, 29: 2, 31: 100, 63: 6, 67: 3, 122: 7, 160: 2, 179: 22, 71: 4,
          165: 29, 68: 16, 314: 80, 101: 55}


def seed_config(case):
    first = case['steps'][0]
    joined = first in ('supplies', 'reward', 'complete')
    bank = first == 'supplies'
    items = [dict(id=i, count=1) for i in ITEMS] if joined and first != 'complete' else []
    varps = {**POINTS, 188: 6 if joined else 0}
    if first == 'complete':
        varps.update({188: 15, 101: 56})
    return dict(position=dict(x=3012 if bank else 2903, z=3355 if bank else 3509, level=0),
                varps=varps, bank=items if bank else [], inventory=[] if bank else items,
                skills=dict(MELEE, Fishing=53, Cooking=53, Herblore=25, Mining=50, Crafting=31, Woodcutting=36))


def state_proof(state):
    return dict(journal=state['questJournal'].get('7363'), points=state.get('questPoints'),
                carried=[sum(i['count'] for i in state['inventory'] if i['id'] == item) for item in ITEMS])


def exercise(game, case, initial):
    start, stop = case['steps'][0], case['steps'][-1]
    levels = {s['name']: s['baseLevel'] for s in initial['skills'] if s['name'] in MELEE}
    require(levels == MELEE and initial['player']['hp'] == 99, 'Expected healthy maxed melee at login')
    require(all(initial['questJournal'].get(str(key)) == 'complete' for key in (7345, 7367, 7368, 7383)),
            'The four prerequisite quests must be complete')
    before = state_proof(initial)
    require(before['points'] == (56 if start == 'complete' else 55), 'Unexpected entry points ' + str(before))
    env = {'RS_HEROES_STOP': {'prepare': 'preflight', 'join': 'accept'}.get(stop, ''),
           'RS_ACTIVITY_HEROES_PARTNER': 'Partner', 'RS_ACTIVITY_HEROES_RUN': 'local-probe'}
    require(game.start_script(ENTRY, env=env).wait() == 0, 'Inspect task.log for controller failure')
    prefix = '[rs-activity-audit] '
    trace = [json.loads(line[len(prefix):]) for line in (game.directory / 'task.log').read_text().splitlines()
             if line.startswith(prefix)]
    marker = {'prepare': 'heroes-preflight-result', 'join': 'heroes-accepted', 'reward': 'heroes-reward-ready',
              'complete': 'heroes-rerun-ready', 'supplies': 'heroes-reward-ready'}[stop]
    events = [{k: e.get(k) for k in ('name', 'tick', 'step', 'source', 'counts', 'questPoints') if k in e}
              for e in trace if e.get('name') in (marker, 'heroes-reward-item')]
    require(any(e['name'] == marker for e in events), 'Missing ' + marker)
    if start == 'supplies':
        require(sum(e.get('source') == 'bank' for e in events) == 3, 'Expected three banked items')
    checks = {'handoff-1': events[-1].get('tick')}
    live = game.state()
    require(live['player']['lifeId'] == initial['player']['lifeId'] and not live['player']['isDead'], 'Life changed')
    if stop == 'complete':
        require(not any(e.get('outcome') == 'dispatched' for e in trace), 'Repeated reward or action')
    require(state_proof(live) == expected(stop), 'Unexpected live quest handoff')
    return dict(outcome='pass', checks=checks, before=before, events=events, after=state_proof(live))


def expected(stop):
    complete = stop in ('reward', 'complete', 'supplies')
    return dict(journal='complete' if complete else 'not-started' if stop == 'prepare' else 'in-progress',
                points=56 if complete else 55, carried=[0] * 3)


def verify_reload(game, case, live, reloaded):
    require(state_proof(reloaded) == state_proof(live) == expected(case['steps'][-1]), 'Quest state changed on reload')
    return {'saved-checkpoint': state_proof(reloaded)}

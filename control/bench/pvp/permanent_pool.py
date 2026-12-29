"""Safety-50 historical controllers. Preserve native loadouts and mode routing."""
from functools import cache
import json
from pathlib import Path

import blue
import blue_response
import depth
import intervene
import pivot
import population
import red
import wide_pool

HERE = Path(__file__).resolve().parent
FIELD = ('mixed', 'bis', 'tri', 'field', 'feint', 'frontier', 'rush', 'redOpen', 'redDM', 'redEscape', 'wide')
CELLS = ('escape1', 'escape30', 'deathmatch1', 'deathmatch30')


@cache
def saved(name):
    return json.loads((HERE / (name + '.json')).read_text())


def roster(deep, dm):
    entrants = {name: wide_pool.fighter(name, deep, dm) for name in FIELD[:-1]}
    entrants.update(blue1=blue.initial(deep, dm), blue2=blue.policy(deep, dm),
                    red1=red.initial(deep, dm), red2=red.policy(deep, dm),
                    response=blue_response.policy(deep, dm),
                    pivot=pivot.policy(deep, dm, saved('pivot-model')),
                    intervene=intervene.fighter(saved('intervene-model'), 'blue', deep, dm))
    for tag, role, policy in [
        ('popRed', 'red', saved('population-model')['final']['red']['policy']),
        ('popBlue', 'blue', saved('population-model')['final']['blue']['policy']),
        ('split', 'blue', depth.SPLIT), ('wide', 'blue', depth.WIDE),
        ('depth', 'blue', saved('depth-model')['final']['L30' if deep else 'L1']['policy'])
    ]:
        entrants[tag] = population.entrant(role, policy, deep, dm)
    for group in (early, tactics, generations, replies, recovered):
        addition = group(deep, dm)
        if entrants.keys() & addition.keys():
            raise ValueError("Duplicate model")
        entrants.update(addition)
    return entrants


def early(deep, dm):
    from arena import round_policy
    from loadouts import BIS, LOW, CONTENDERS, TRIBRID
    from mobile import baseline
    from tribrid import initial

    def load(kit, plan):
        return dict(kit, deep=deep, deathmatch=dm), round_policy(plan, dm)

    basic = dict(worn={'3': 1333}, spare=1319)
    result = {
        'script': load(basic, dict(legacyMeal=None)),
        'meal': load(basic, dict(legacyMeal=saved('model')['50']['policy'])),
        'mobileScript': load(basic, baseline(50)),
        'mobile': load(basic, saved('mobile-model')['50']['policy']),
    }
    for stage in ('league', 'guard', 'cover', 'tempo', 'balance'):
        for name, gear in [('low', LOW), ('bis', BIS), ('random', CONTENDERS['mixed'])]:
            result[stage+'-'+name] = load(gear, saved(stage+'-model')[name]['50']['policy'])
    tick = saved('tick-model')
    for g, generation in enumerate([*tick['archive'], tick['champions']]):
        for kit, gear in CONTENDERS.items():
            result[f'tick{g}-{kit}'] = load(gear, generation[kit]['50'])
    result['triStart'] = load(TRIBRID, initial()[50])
    result['triQ'] = load(TRIBRID, saved('tri-rl-model')['50']['policy'])
    return result


def tactics(deep, dm):
    """Replay learned tactics with their native parent and the requested round rules."""
    import adaptive
    import arena
    import hybrid
    import isolate
    import matched
    import postfreeze
    import queue_study
    import release_rl
    import runner_normal
    import strike_rl
    import style_rl

    kit, field = blue.release('field', deep, dm)
    base = saved('tri-rl-model')['50']['policy']
    plans = {}
    for i, stage in enumerate(saved('field-training'), 1):
        key = f'50/{int(deep)}/{int(dm)}'
        plans['field'+str(i)] = dict(base, field=stage['choices'][key])
    plans['pressure'] = base
    plans['freeze'] = dict(base, freeze=saved('freeze-model')['50'])
    selective = plans['selective'] = dict(base, freeze=saved('freeze-selective-model')['50'])
    for name in ('pursuit', 'runner'):
        plans[name] = dict(selective, pursuit=dict(saved(name+'-model'), safety=50))
    for name, walk in [('walk', saved('walk-model')), ('fixed', adaptive.option('hold')),
                       ('adaptive', adaptive.option(saved('adaptive-model')))]:
        plans[name] = dict(selective, pursuit=dict(runner_normal.OBSERVE, safety=50),
                           walkUnder=dict(walk, safety=50))

    m = next(isolate.panel('focus'))
    side = m['side']

    def extract(match):
        return dict(match['mobile'][side], network=isolate.NETWORKS[match['agents'][side]])

    for name in ('full', 'neither', 'both', *isolate.ARMS, *isolate.WITHOUT):
        plans['forecast-'+name] = extract(isolate.setup(m, name))
    plans['early'] = extract(matched.trial(m, 'early'))
    plans['signal'] = extract(matched.trial(m, 'latest'))
    for timing in ('retry', 'delay'):
        plans[timing] = extract(queue_study.schedule(m, timing))
    for name, module in [('postfreeze', postfreeze), ('release', release_rl),
                         ('strike', strike_rl), ('style', style_rl)]:
        plans[name] = extract(module.schedule(m, 'latest', saved(name+'-model')))
    parents = dict(field=field, feint=blue.release('feint', deep, dm)[1])
    for name in ('hybrid', 'probe', 'advance', 'guarded', 'rush'):
        plans['hybrid-'+name] = hybrid.combined(name, parents)

    result = {}
    for name, plan in plans.items():
        if 'freeze' in plan:
            plan = dict(plan, freeze=dict(plan['freeze'], deathmatch=dm))
        result[name] = kit, arena.round_policy(plan, dm)
    return result


def generations(deep, dm):
    result = {}
    for family in ('population', 'split', 'wide', 'depth'):
        data = saved(family+'-model')['history']
        if family == 'depth':
            data = {'blue': data['L30' if deep else 'L1']}
        elif family == 'wide':
            data = {'blue': data}
        for role, history in data.items():
            for i, row in enumerate(history):
                team = 'blue' if role == 'blue' else 'red'
                tag = f'{family}-{role}-g{i}'
                policies = row.get('elites') or [row['policy'], row['runner']]
                if policies[0] != row['policy']:
                    raise ValueError('Elite order changed')
                for j, policy in enumerate(policies):
                    name = tag if j == 0 else tag+f'-alt{j}'
                    result[name] = population.entrant(team, policy, deep, dm)
    return result


def replies(deep, dm):
    import hold_reply
    import short_reply
    import tick_reply

    plans = {
        'short': short_reply.fighter(saved('short-reply-model')['challenger']),
        'darts': short_reply.fighter('darts/normal'),
        'dynamic': hold_reply.fighter('free'),
        'held': hold_reply.fighter('held'),
        'explicit': hold_reply.fighter('explicit'),
        'once': hold_reply.fighter(saved('hold-model')['selected']),
    }
    names = {'pivotRed': saved('pivot-model')['red']['choice'],
             'shortRed': saved('short-reply-model')['opponent'],
             'tickRed': saved('tick-reply-model')['red']['selected'],
             'distinctRed': saved('tick-red-distinct')['selected'],
             'holdRed': saved('hold-model')['counter'],
             'interveneRed': saved('intervene-model')['counter']}
    plans.update({"dynamic-"+k: tick_reply.policy(v) for k, v in reply_leaders().items()})
    for name, opponent in names.items():
        plans[name] = tick_reply.opponent(opponent)
    if not deep or dm:
        plans = {n: wide_pool.fighter('redOpen' if n in names else 'frontier', deep, dm)
                 for n in plans}
    plans['responseTrial'] = blue_response.challenger(deep, dm)
    return plans


def recovered(deep, dm):
    """Unpublished generations reconstructed by permanent_recover.py."""
    from arena import round_policy
    from loadouts import LOW, BIS, CONTENDERS, TRIBRID
    from tribrid import initial

    entries = {}
    basic = dict(worn={'3': 1333}, spare=1319)
    gear = dict(low=LOW, bis=BIS, random=CONTENDERS['mixed'])
    for family in ('mobile', 'league', 'tri', 'q'):
        path = HERE/'recovered'/f'{family}.json'
        if not path.exists():
            continue
        for i, item in enumerate(json.loads(path.read_text()), 1):
            name = f'{family}-g{i}'
            if family == 'league':
                for k, policy in item.items():
                    entries[name+'-'+k] = gear[k], policy
            elif family == 'q':
                entries[name] = TRIBRID, dict(initial()[50], network=item)
            else:
                entries[name] = (basic if family == 'mobile' else TRIBRID), item
    return {k: (dict(kit, deep=deep, deathmatch=dm), round_policy(plan, dm))
            for k, (kit, plan) in entries.items()}


@cache
def reply_leaders():
    """Recreate the generation leaders using the saved, ordered fitness results."""
    import numpy as np
    import tick_reply

    state = saved('tick-reply-model')['blue']
    rng = np.random.default_rng(235)
    mean = np.zeros((7, 18))
    spread = np.full_like(mean, .45)
    leaders = {}
    for stage in tick_reply.GENERATIONS:
        batch = rng.normal(mean, spread, (10, 7, 18)).round(5)
        top = batch[list(map(int, state['history'][stage]))[:3]]
        leaders[stage] = dict(attack=top[0, :4].tolist(), protect=top[0, 4:].tolist())
        mean = .25*mean + .75*top.mean(axis=0)
        spread = np.maximum(.12, .25*spread + .75*top.std(axis=0))
    if leaders[state['candidate']] != state['weights']:
        raise ValueError('Reply replay did not match selected weights')
    return leaders

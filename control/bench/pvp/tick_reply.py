"""Cross-entropy training for a per-tick attack and prayer policy at safety 50."""
import json
from pathlib import Path

import numpy as np

import pivot
import rush_gate as gate
import short_reply as short
from hybrid_report import key

HERE = Path(__file__).resolve().parent
MODEL = HERE/'tick-reply-model.json'
BASE = short.RED
WEAVE = '6/weave'
POOL = (BASE, WEAVE, '6/darts/4', '10/feint/8')
RED = tuple(f'{t}/{a}/{d}' for t, d in ((6, 3), (9, 11)) for a in ('whip', 'switch', 'darts', 'weave'))
GENERATIONS = ('gen0', 'gen1', 'gen2')
BLUE_KEYS = (*GENERATIONS, 'validate')
TRAIN = (*BLUE_KEYS, 'screen', 'final')


def opponent(name):
    if name in (BASE, WEAVE, pivot.OPEN):
        return short.red(name)
    start, attack, duration, *condition = name.split('/')
    kit, plan = short.red(BASE)
    phase = dict(tick=int(start), attack=attack, duration=int(duration))
    if condition:
        phase['reactTo'], = condition
    plan['hybrid']['pivot']['second'] = phase
    return kit, plan


def policy(weights):
    kit, plan = short.fighter(short.BASE)
    rule = short.PRIOR['rule']
    check = dict(tick=rule['tick'], delay=0, cues=rule['cues'], dynamic=weights)
    return kit, dict(plan, rushRead=dict(plan['rushRead'], recheck=check))


def schedule(first, count, policies, opponents):
    return pivot.schedule(first, count, policies, {name: opponent(name) for name in opponents})


def checked(raw, batch):
    rows = short.checked(raw, batch)
    for g in batch[0]:
        r = rows[key(g)]
        own, rival = g['mobile'][::1-2*g['side']]
        change = rival.get('hybrid', {}).get('pivot', {}).get('second', {})
        end = r.get('endSecond')
        if 'duration' in change:
            deadline = change['tick'] + change['duration']
            if end is None:
                if r['ticks'] > deadline:
                    raise ValueError('Missing return')
            elif end > deadline or end < change['tick'] + 2 or ('reactTo' not in change and end != deadline):
                raise ValueError('Invalid duration')
        elif end is not None:
            raise ValueError('Unexpected return')
        model = own.get('rushRead', {}).get('recheck', {}).get('dynamic')
        stats = r.get('tickStats')
        if model and 'reply' in r:
            if not stats or stats['ticks'] != r['ticks'] - r['reply'] or stats['ticks'] <= 0:
                raise ValueError('Missing decisions')
            if any(not 0 <= stats[k] < stats['ticks'] for k in ('attackChanges', 'prayerChanges')):
                raise ValueError('Invalid change count')
            for k, width in (('attacks', 5), ('prayers', 4)):
                if len(stats[k]) != width or sum(stats[k]) != stats['ticks'] or min(stats[k]) < 0:
                    raise ValueError('Invalid action counts')
        elif stats:
            raise ValueError('Unscheduled decisions')
    return rows


def fitness(rows, names):
    result = {}
    for a in names:
        parts = {b: short.stats([r for k, r in rows.items() if k[1:3] == (a, b)]) for b in POOL}
        result[a] = dict(**short.stats([r for k, r in rows.items() if k[1] == a]), against=parts)
    return result


def fit_blue(run):
    """Select elite policies by full duel returns. No training RNG reaches the controller."""
    rng = np.random.default_rng(235)
    mean = np.zeros((7, 18))
    spread = np.full_like(mean, .45)
    elites, log = {}, {}
    for i, stage in enumerate(GENERATIONS):
        batch = rng.normal(mean, spread, (10, 7, 18)).round(5)
        models = {str(j): dict(attack=w[:4].tolist(), protect=w[4:].tolist()) for j, w in enumerate(batch)}
        actors = {n: policy(w) for n, w in models.items()}
        rows = run(stage, schedule(99000000+i*100, 3, actors, POOL))
        table = fitness(rows, actors)
        order = sorted(table, key=lambda n: (-table[n]['score5'], table[n]['deaths']))
        log[stage] = {a: table[a]['score5'] for a in order}
        elites[stage] = models[order[0]]
        top = batch[list(map(int, order[:3]))]
        mean = .25*mean + .75*top.mean(axis=0)
        spread = np.maximum(.12, .25*spread + .75*top.std(axis=0))
    actors = {'rush': short.fighter(short.BASE), **{n: policy(w) for n, w in elites.items()}}
    table = fitness(run('validate', schedule(99001000, 16, actors, POOL)), actors)
    base = table['rush']
    eligible = [n for n in elites if table[n]['score5'] > base['score5'] and
                all(table[n]['against'][b]['score5'] >= base['against'][b]['score5'] for b in (BASE, WEAVE))]
    winner = short.best(table, eligible or elites)
    return dict(history=log, validation=table, candidate=winner, selected=winner if eligible else 'rush',
                weights=elites[winner])


def runner(root, jobs):
    def run(stage, batch):
        raw = pivot.collect(root, stage, batch, jobs, size=1600)
        return checked(raw, batch)
    return run


def red_batch(trained, names):
    actors = dict(rush=short.fighter(short.BASE), dynamic=policy(trained['weights']))
    first, count = (99002000, 8) if names == RED else (99003000, 24)
    return schedule(first, count, actors, names)


def fit_red(trained, run):
    tables = {}
    names = RED
    for stage in ('screen', 'final'):
        rows = run(stage, red_batch(trained, names))
        table = {}
        for b in names:
            scores = {a: pivot.fifths([r for k, r in rows.items() if k[1:3] == (a, b)]) for a in ('rush', 'dynamic')}
            table[b] = dict(**scores, objective=scores['rush']-2*scores['dynamic'])
        tables[stage] = table
        names = tuple(sorted(table, key=lambda b: -table[b]['objective'])[:3])
    return dict(safety=50, blue=trained, red=dict(**tables, selected=names[0]))


def distinct_search(model, screen, run):
    """Keep the registered search intact. Remove duplicates only in this follow-up."""
    trained = model['blue']
    rows = checked(screen, red_batch(trained, RED))

    def outcomes(name):
        return tuple((r['result'], tuple(r['dead']), r['ticks'], tuple(r['direct']), tuple(r['poison']))
                     for k, r in sorted(rows.items()) if k[2] == name)

    baseline = outcomes('6/switch/3')
    signatures = {baseline}
    unique = []
    for b in sorted(RED, key=lambda b: -model['red']['screen'][b]['objective']):
        signature = outcomes(b)
        if signature not in signatures:
            signatures.add(signature)
            unique.append(b)
    if len(unique) < 3:
        raise ValueError('Insufficient distinct Red behaviors')
    actors = dict(rush=short.fighter(short.BASE), dynamic=policy(trained['weights']))
    trials = run('distinct', schedule(99004000, 24, actors, unique[:3]))
    table = {}
    for b in unique[:3]:
        f, p = (pivot.fifths([r for k, r in trials.items() if k[1:3] == (a, b)]) for a in actors)
        table[b] = dict(rush=f, dynamic=p, objective=f-2*p)
    return dict(unique=unique, scores=table, selected=max(table, key=lambda b: table[b]['objective']))

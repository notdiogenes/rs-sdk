"""Paired cooperative training of a six-tick Blue response and Red's second change."""
import argparse
import gzip
import hashlib
from collections import Counter
from itertools import product
import json
from pathlib import Path

import numpy as np

import blue
import pivot
import rush_gate as gate
from hybrid import GROUPS
from hybrid_report import key, totals
from referee import describe, paired

HERE = Path(__file__).resolve().parent
MODEL = HERE/'short-reply-model.json'
PRIOR = json.loads(pivot.MODEL.read_text())
RED = PRIOR['red']['choice']
BASE = 'normal/normal'
PRAYER = {'normal': None, 'magic': 12, 'melee': 14}
ATTACK = ('normal', 'whip', 'darts', 'flames', 'switch')
ARMS = tuple(f'{a}/{p}' for a, p in product(ATTACK, PRAYER))
CHANGES = tuple(f'{t}/{a}' for t in (6, 10) for a in ('feint', 'counter', 'darts', 'flames', 'wave', 'weave'))


def fighter(name):
    kit, plan = pivot.controls()['previous']
    if name == BASE:
        return kit, plan
    if name not in ARMS:
        raise ValueError('Unknown response')
    attack, prayer = name.split('/')
    reply = {}
    if attack != 'normal':
        reply['attack'] = attack
    if prayer != 'normal':
        reply['protect'] = PRAYER[prayer]
    rule = PRIOR['rule']
    check = dict(tick=rule['tick'], delay=0, cues=rule['cues'], reply=reply)
    return kit, dict(plan, rushRead=dict(plan['rushRead'], recheck=check))


def red(name):
    if name in (RED, pivot.OPEN):
        return pivot.rival(name)
    if name not in CHANGES:
        raise ValueError('Unknown follow-up')
    kit, plan = pivot.rival(RED)
    tick, attack = name.split('/')
    plan['hybrid']['pivot']['second'] = dict(tick=int(tick), attack=attack)
    return kit, plan


def training(stage, choices):
    if stage == 'screen':
        return pivot.schedule(98500000, 16, {a: fighter(a) for a in ARMS}, {RED: red(RED)})
    if stage == 'validation':
        return pivot.schedule(98501000, 48, {a: fighter(a) for a in choices}, {RED: red(RED)})
    actors = {'previous': fighter(BASE), 'reply': fighter(choices['challenger'])}
    if stage == 'red':
        return pivot.schedule(98502000, 12, actors, {b: red(b) for b in CHANGES})
    if stage == 'redcheck':
        return pivot.schedule(98503000, 32, actors, {b: red(b) for b in choices['finalists']})
    raise ValueError(stage)


def checked(raw, batch):
    rows = pivot.checked(raw, batch)
    for game in batch[0]:
        row = rows[key(game)]
        own = game['mobile'][game['side']]
        other = game['mobile'][1-game['side']]
        second = other.get('hybrid', {}).get('pivot', {}).get('second')
        if row.get('second') != (second and second['tick']):
            raise ValueError('Wrong second change')
        cue = own.get('rushRead', {}).get('recheck', {})
        if row.get('reply') is not None and (not (cue.get('reply') or cue.get('dynamic')) or row['rush'] != 3 or
                                             row['reply'] != cue['tick'] or row['back'] is not None):
            raise ValueError('Invalid reply')
    return rows


def stats(fights):
    return dict(wins=sum(r['dead'] == [False, True] for r in fights),
                deaths=sum(r['dead'][0] for r in fights), score5=pivot.fifths(fights),
                replies=sum('reply' in r for r in fights))


def scores(raw, stage, choices):
    rows = checked(raw, training(stage, choices))
    return {a: stats([r for k, r in rows.items() if k[1] == a]) for a in (ARMS if stage == 'screen' else choices)}


def best(table, names):
    return max(names, key=lambda a: (table[a]['score5'], -table[a]['deaths']))


def shortlist(screen):
    return [BASE] + [best(screen, [a for a in ARMS if (not a.startswith('normal/'), not a.endswith('/normal')) == pair])
                     for pair in ((True, False), (False, True), (True, True))]


def select(screen, validation):
    first = scores(screen, 'screen', None)
    arms = shortlist(first)
    final = scores(validation, 'validation', arms)
    challenger = best(final, arms[1:])
    choice = challenger if final[challenger]['score5'] > final[BASE]['score5'] else BASE
    return dict(screen=first, arms=arms, validation=final, challenger=challenger, choice=choice)


def train_blue(root, jobs):
    screen = pivot.collect(root, 'screen', training('screen', None), jobs)
    table = scores(screen, 'screen', None)
    print(table, flush=True)
    arms = shortlist(table)
    raw = pivot.collect(root, 'validation', training('validation', arms), jobs)
    return select(screen, raw)


def red_scores(data, stage, choices):
    rows = checked(data, training(stage, choices))
    names = CHANGES if stage == 'red' else choices['finalists']
    table = {}
    for b in names:
        pair = {a: stats([r for k, r in rows.items() if k[1:3] == (a, b)]) for a in ('previous', 'reply')}
        pair['objective'] = pair['previous']['score5'] - 2*pair['reply']['score5']
        table[b] = pair
    return dict(sorted(table.items(), key=lambda x: -x[1]['objective']))


def red_screen(blue_model, data):
    table = red_scores(data, 'red', blue_model)
    return dict(**blue_model, red=table, finalists=list(table)[:3])


def finish(model, data):
    table = red_scores(data, 'redcheck', model)
    return dict(**model, safety=50, redcheck=table, opponent=next(iter(table)))


def train_red(root, jobs, blue_model):
    screen = pivot.collect(root, 'red', training('red', blue_model), jobs)
    model = red_screen(blue_model, screen)
    print(model['finalists'], flush=True)
    validation = pivot.collect(root, 'redcheck', training('redcheck', model), jobs)
    return finish(model, validation)


TRAIN = ('screen', 'validation', 'red', 'redcheck')
EVAL = ('pivot', 'rematch', 'open', *pivot.HISTORY, 'confirm')


def holdout(stage, model):
    """Keep a Frontier replay, sharing the two identical Blues outside deep escape."""
    if stage in pivot.HISTORY:
        deep, dm = stage.endswith('30'), stage.startswith('deathmatch')
        base = blue.release('frontier', deep, dm)
        players = {'frontier': base}
        if deep and not dm:
            players.update(previous=fighter(BASE), reply=fighter(model['challenger']))
        else:
            players['reply'] = base
        rivals = {a: blue.release(a, deep, dm) for a in GROUPS}
        direct = [(a, 'frontier') for a in players if a != 'frontier']
        return pivot.schedule(988100000+32*pivot.HISTORY.index(stage), 32, players, rivals, deep, dm, direct)
    players = dict(frontier=blue.release('frontier', True, False),
                   previous=fighter(BASE), reply=fighter(model['challenger']))
    if stage == 'confirm':
        players['reply'] = fighter('darts/normal')
        return pivot.schedule(989100000, 256, players, {RED: red(RED)})
    if stage == 'open':
        return pivot.schedule(987100000, 64, players, {pivot.OPEN: red(pivot.OPEN)})
    players['return'] = pivot.policy(True, False, PRIOR)
    players.update({a: fighter(a) for a in model['arms'][1:] if a != model['challenger']})
    first, foe = {'pivot': (985100000, RED), 'rematch': (986100000, model['opponent'])}[stage]
    return pivot.schedule(first, 128, players, {foe: red(foe)})


def components(stage, model):
    """Complete the 2 x 2 comparison when the combined arm uses a different component."""
    attack, protection = model['arms'][3].split('/')
    names = [n for n in (f'{attack}/normal', f'normal/{protection}') if n not in model['arms']]
    if not names:
        return None
    seed, opponent = {'pivot': (985100000, RED), 'rematch': (986100000, model['opponent'])}[stage]
    return pivot.schedule(seed, 128, {n: fighter(n) for n in names}, {opponent: red(opponent)})


def evaluate(stage, model, raw):
    rows = checked(raw(stage), holdout(stage, model))
    if stage in ('pivot', 'rematch'):
        extra = components(stage, model)
        if extra:
            additions = checked(raw(stage+'-components'), extra)
            if rows.keys() & additions.keys():
                raise ValueError('Duplicate component')
            rows.update(additions)
    seeds = sorted({k[0] for k in rows})
    names = list(dict.fromkeys(k[1] for k in rows))
    opponents = list(dict.fromkeys(k[2] for k in rows if k[2] != 'frontier'))
    n = len(seeds)
    rng = np.random.default_rng(235)
    weights = rng.multinomial(n, np.full(n, 1/n), 5000)
    values, policy = {}, {}
    for a in names:
        pairs = [[rows[s, a, b, i] for b in opponents for i in (0, 1)] for s in seeds]
        x = values[a] = np.stack([totals(pair) for pair in pairs])
        fights = [r for pair in pairs for r in pair]
        times = {event: dict(Counter(str(r[event]) for r in fights if r.get(event) is not None))
                 for event in ('rush', 'back', 'reply', 'pivot', 'second')}
        diff = sum(not gate.same(r, rows[r['seed'], 'frontier', r['rival'], r['side']]) for r in fights)
        policy[a] = dict(**describe(x.sum(axis=0)), events=times, changedFromFrontier=diff)
        if stage in pivot.HISTORY and stage != 'escape30' and diff:
            raise ValueError('Unchanged context diverged')
    deltas = {a+'-'+b: paired(values[a], values[b], weights)
              for a in names for b in ('frontier', 'previous') if b in values and a not in ('frontier', b)}
    if stage in ('pivot', 'rematch'):
        attack, protection = model['arms'][3].split('/')
        for part in (f'{attack}/normal', f'normal/{protection}'):
            target = 'reply' if model['arms'][3] == model['challenger'] else model['arms'][3]
            component = 'reply' if part == model['challenger'] else part
            deltas[target+'-'+component] = paired(values[target], values[component], weights)
    direct = {a: describe(totals([r for k, r in rows.items() if k[1:3] == (a, 'frontier')]))
              for a in names if (seeds[0], a, 'frontier', 0) in rows}
    return dict(starts=len(rows), first=seeds[0], last=seeds[-1], opponents=opponents,
                reply='darts/normal' if stage == 'confirm' else model['challenger'],
                fighters=policy, differences=deltas, direct=direct)


def report(model, raw):
    data = {stage: evaluate(stage, model, raw) for stage in EVAL}
    combined = {}
    for mode in ('escape', 'deathmatch'):
        groups = combined[mode] = dict(panel={}, direct={})
        fights = {k: list(map(json.loads, raw(k).splitlines())) for k in pivot.HISTORY if k.startswith(mode)}
        for a in ('frontier', 'previous', 'reply'):
            own = []
            for k, records in fights.items():
                # The previous and experimental Blues are both Frontier outside deep escape.
                actor = 'reply' if a == 'previous' and k != 'escape30' else a
                own.extend(r for r in records if r['candidate'] == actor)
            for kind in groups:
                block = [r for r in own if (r['rival'] == 'frontier') == (kind == 'direct')]
                if block:
                    groups[kind][a] = describe(totals(block))
    files = [*TRAIN, *EVAL]
    files.extend(s+'-components' for s in ('pivot', 'rematch') if components(s, model))
    hashes = {s: hashlib.sha256(raw(s)).hexdigest() for s in files}
    return dict(safety=50, starts=sum(v['starts'] for v in data.values()), combined=combined,
                rawSha256=hashes, **data)


def freeze(raw):
    model = select(raw('screen'), raw('validation'))
    return finish(red_screen(model, raw('red')), raw('redcheck'))


def archive(name):
    return gzip.decompress((HERE/'league'/f'short-reply-{name}.jsonl.gz').read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'test', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    results = HERE/'short-reply-results.json'
    if args.action == 'verify':
        model = freeze(archive)
        if model != json.loads(MODEL.read_text()):
            raise ValueError('Different training result')
        data = report(model, archive)
        if data != json.loads(results.read_text()):
            raise ValueError('Different evaluation')
        print('Verified both choices and', data['starts'], 'evaluation starts')
        return
    if not args.root:
        parser.error('Choose a fresh output directory')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    if args.action == 'train':
        model = train_red(root, args.jobs, train_blue(root, args.jobs))
        gate.save(root/MODEL.name, model)
        return
    model = json.loads((root/MODEL.name).read_text())
    if model != json.loads(MODEL.read_text()):
        raise ValueError('Expected the frozen choices')
    for stage in EVAL:
        pivot.collect(root, stage, holdout(stage, model), args.jobs, size=1600)
        if stage in ('pivot', 'rematch'):
            extra = components(stage, model)
            if extra:
                pivot.collect(root, stage+'-components', extra, args.jobs)
    gate.save(root/results.name, report(model, lambda stage: (root/f'pivot-{stage}.jsonl').read_bytes()))


if __name__ == '__main__':
    main()

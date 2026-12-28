"""Independent safety-50 evaluation of frozen Blue and Red against Fleet Frontier."""
import argparse
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np

from arena import fleet_match, round_policy
from field_rl import episodes
from hybrid import GROUPS, MODES, record
from hybrid_report import key, rates, summary, totals

PLAYERS = ('blue', 'red', 'frontier', 'blue1', 'ablation')
DIRECT = (('blue', 'frontier'), ('red', 'frontier'), ('blue', 'red'))
PAIRS = (*product(PLAYERS, GROUPS), *DIRECT)


def lineup(deep, dm):
    import blue
    import red

    actors = dict(blue=blue.policy(deep, dm), red=red.policy(deep, dm),
                  blue1=blue.initial(deep, dm), ablation=blue.ablation(deep, dm))
    for name in ('frontier', *GROUPS):
        kits, actor = fleet_match(name, 50, deep, dm)
        actors[name] = dict(kits[1], deep=deep, deathmatch=dm), round_policy(actor['policy'], dm)
    return actors


def fixtures(first, count):
    if count <= 0 or first < 0 or first + 4 * count > 2**31:
        raise ValueError('Invalid seed block')
    for cell, (mode, deep) in enumerate(product(MODES, (False, True))):
        for i in range(count):
            for (a, b), side in product(PAIRS, (0, 1)):
                yield (first + cell*count + i, a, b, side), (mode, deep)


def require_fresh(first, count):
    import blue
    import red

    for trainer in (blue, red):
        for start in trainer.START.values():
            if first < start + 4*trainer.COUNT and start < first + 4*count:
                raise ValueError(f'Holdout overlaps {trainer.__name__} training')


def schedule(first, count):
    games, networks, actors = [], {}, {}
    for (seed, a, b, side), cell in fixtures(first, count):
        if cell not in actors:
            mode, deep = cell
            dm = mode == 'deathmatch'
            actors[cell] = {}
            for name, (kit, policy) in lineup(deep, dm).items():
                if kit['deep'] != deep or kit['deathmatch'] != dm:
                    raise ValueError(f'Wrong kit for {name} at {cell}')
                plan = dict(policy)
                agent = None
                if 'network' in plan:
                    # Save per cell so a fitted model cannot silently replace another.
                    agent = f'{name}-{int(deep)}-{mode}'
                    networks[agent] = plan.pop('network')
                actors[cell][name] = kit, plan, agent
        order = (a, b) if side == 0 else (b, a)
        gear, mobile, agents = zip(*(actors[cell][k] for k in order))
        games.append(dict(seed=seed, safety=50, candidate=a, rival=b, side=side,
                          gear=list(gear), mobile=list(mobile), agents=list(agents)))
    return games, networks


def validate(rows, first, count):
    expected = dict(fixtures(first, count))
    records = {}
    for row in rows:
        k = key(row)
        if k not in expected:
            raise ValueError(f'Duplicate or unscheduled start {k}')
        mode, deep = expected.pop(k)
        if (type(row['ticks']) is not int or row['ticks'] <= 0
                or len(row['dead']) != 2 or any(type(v) is not bool for v in row['dead'])
                or row['result'] not in ('ko', 'draw', 'exit')
                or any(row['dead']) != (row['result'] == 'ko')
                or (mode == 'deathmatch' and not any(row['dead']))
                or (row['result'] == 'draw' and not deep)):
            raise ValueError(f'Invalid finish {k}')
        for name in ('direct', 'poison'):
            if len(row[name]) != 2 or any(type(v) is not int or v < 0 for v in row[name]):
                raise ValueError(f'Invalid damage {k}')
        records[k] = row
    if expected:
        raise ValueError(f'Missing {len(expected)} starts')
    return records


def metrics(x):
    out = rates(x)
    out['utility50'] = (out['winPct'] + .8*out['survivalPct']) / 100
    return out


def describe(x):
    result = summary(x)
    result.update(draws=int(x[0]-x[1]-x[2]), utility50=round(float(metrics(x)['utility50']), 6))
    return result


def paired(a, b, weights):
    # Each column carries every rival and both seats of a seed together.
    base, alt = metrics(a.sum(axis=0)), metrics(b.sum(axis=0))
    boot, other = metrics(weights @ a), metrics(weights @ b)
    return {k: dict(delta=round(float(base[k]-alt[k]), 6),
                    interval95=np.quantile(boot[k]-other[k], [.025, .975]).round(6).tolist())
            for k in base}


def build(rows, first, count):
    records = validate(rows, first, count)
    report = dict(safety=50, firstSeed=first, seedsPerDepthAndMode=count, starts=len(records))
    rng = np.random.default_rng(235)
    for index, mode in enumerate(MODES):
        start = first + 2*index*count
        seeds = range(start, start+2*count)
        weights = np.concatenate([rng.multinomial(count, np.full(count, 1/count), 5000)
                                  for _ in range(2)], axis=1)
        pairs = {(a, b): np.stack([totals([records[s, a, b, side] for side in (0, 1)])
                                    for s in seeds]) for a, b in PAIRS}
        panel = {a: sum(pairs[a, r] for r in GROUPS) for a in PLAYERS}

        def breakdown(x):
            return dict(**describe(x.sum(axis=0)), shallow=describe(x[:count].sum(axis=0)),
                        deep=describe(x[count:].sum(axis=0)))

        table = {a: dict(**breakdown(panel[a]),
                         against={r: describe(pairs[a, r].sum(axis=0)) for r in GROUPS})
                 for a in PLAYERS}
        contrasts = (*DIRECT, ('blue', 'blue1'), ('blue1', 'frontier'), ('blue', 'ablation'),
                     ('ablation', 'frontier'))
        delta = {a+'-'+b: paired(panel[a], panel[b], weights) for a, b in contrasts}
        duels = {}
        for a, b in DIRECT:
            x = pairs[a, b]
            # Exchange own and rival columns of hybrid_report.totals, without replaying.
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            duels[a+'-'+b] = dict(**breakdown(x), difference=paired(x, reverse, weights))
        report[mode] = dict(panel=table, differences=delta, direct=duels)
    return report


def fingerprints(games, nets):
    """Identify identical frozen policies across actors, independent of schedule labels."""
    result = {}
    for game in games:
        if game['side'] or game['rival'] != GROUPS[0]:
            continue
        kit = game['gear'][0]
        context = f"{MODES[int(kit['deathmatch'])]}/{30 if kit['deep'] else 1}"
        players = result.setdefault(context, {})
        name = game['candidate']
        if name not in players:
            network = nets.get(game['agents'][0])
            data = json.dumps([kit, game['mobile'][0], network], sort_keys=True, separators=(',', ':'))
            players[name] = hashlib.sha256(data.encode()).hexdigest()
    return result


def collect(root, first, count, jobs):
    require_fresh(first, count)
    games, nets = schedule(first, count)
    frozen = fingerprints(games, nets)
    root.mkdir(parents=True, exist_ok=True)
    path = root/'referee.jsonl'
    with path.open('x') as out:
        size = min(32, count) * len(PAIRS) * 2
        for game, row in episodes(root, games, jobs, size=size, networks=nets):
            out.write(json.dumps(record(game, row), separators=(',', ':'))+'\n')
    with path.open() as source:
        report = build(map(json.loads, source), first, count)
    report['policySha256'] = frozen
    report['rawSha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
    (root/'referee-results.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--first', required=True, type=int)
    parser.add_argument('--count', type=int, default=32)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=4)
    args = parser.parse_args()
    collect(args.root.resolve(), args.first, args.count, args.jobs)

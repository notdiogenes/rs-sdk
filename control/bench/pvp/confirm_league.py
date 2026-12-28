"""Fresh safety-50 Blue confirmation and independent evaluation of expanded Red."""
import argparse
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np

import blue
from arena import fleet_match, round_policy
from field_rl import episodes
from hybrid import GROUPS, MODES, record
from hybrid_report import key, totals
from referee import describe, paired, require_fresh

COUNTS = {'confirmation': 64, 'expanded': 32}
COMMITMENTS = {
    'confirmation': 'c4696e9a1cccf07ab6017a84f2a3b4026842005d67d96b7bcdc87aa47af6495c',
    'expanded': 'c9df0c56c788a944517bccaa4513b55cb7fa1623f922598f5ce082e7b2e7cc02',
}
PLAYERS = {'confirmation': ('blue', 'frontier'), 'expanded': ('expanded', 'frontier')}
RIVALS = {'confirmation': GROUPS, 'expanded': ('blue',)}
DUELS = {'confirmation': (('blue', 'frontier'),),
         'expanded': (('expanded', 'blue'), ('frontier', 'blue'), ('expanded', 'frontier'))}


def pairs(stage):
    return tuple(dict.fromkeys((*product(PLAYERS[stage], RIVALS[stage]), *DUELS[stage])))


def fixtures(stage, first):
    count = COUNTS[stage]
    for i, (mode, deep) in enumerate(product(MODES, (False, True))):
        for n, (a, b), side in product(range(count), pairs(stage), (0, 1)):
            yield (first + i*count + n, a, b, side), (mode, deep)


def lineup(stage, deep, dm):
    actors = dict(blue=blue.policy(deep, dm))
    if stage == 'expanded':
        import red_open
        actors['expanded'] = red_open.policy(deep, dm)
    for name in ('frontier', *RIVALS[stage]):
        if name not in actors:
            kits, actor = fleet_match(name, 50, deep, dm)
            actors[name] = dict(kits[1], deep=deep, deathmatch=dm), round_policy(actor['policy'], dm)
    return actors


def schedule(stage, first):
    count = COUNTS[stage]
    require_fresh(first, count)
    if first < 95000000:
        raise ValueError('Reserved for previous training and validation')
    prior = json.loads((Path(__file__).parent/'referee-results.json').read_text())
    old = prior['firstSeed']
    if first < old+4*prior['seedsPerDepthAndMode'] and old < first+4*count:
        raise ValueError('Reused original holdout')
    games, nets, cells, hashes = [], {}, {}, {}
    for (seed, a, b, side), cell in fixtures(stage, first):
        if cell not in cells:
            mode, deep = cell
            dm = mode == 'deathmatch'
            ctx = blue.context(deep, dm)
            cells[cell], hashes[ctx] = {}, {}
            for name, (kit, policy) in lineup(stage, deep, dm).items():
                if kit['deep'] != deep or kit['deathmatch'] != dm:
                    raise ValueError(f'Invalid kit for {name} at {ctx}')
                plan = dict(policy)
                agent = None
                if 'network' in plan:
                    agent = f'{name}-{ctx}'
                    nets[agent] = plan.pop('network')
                if name in ('blue', 'frontier', 'expanded'):
                    data = json.dumps([kit, plan, nets.get(agent)], sort_keys=True, separators=(',', ':'))
                    digest = hashlib.sha256(data.encode()).hexdigest()
                    if name != 'expanded' and digest != prior['policySha256'][ctx][name]:
                        raise ValueError(f'Changed frozen {name} at {ctx}')
                    hashes[ctx][name] = digest
                cells[cell][name] = kit, plan, agent
        order = (a, b) if not side else (b, a)
        gear, mobile, agents = zip(*(cells[cell][k] for k in order))
        games.append(dict(seed=seed, safety=50, side=side, candidate=a, rival=b,
                          gear=list(gear), mobile=list(mobile), agents=list(agents)))
    return games, nets, hashes


def collect(root, stage, first, jobs):
    if hashlib.sha256(str(first).encode()).hexdigest() != COMMITMENTS[stage]:
        raise ValueError('First seed does not match the registered commitment')
    games, nets, frozen = schedule(stage, first)
    root.mkdir(parents=True, exist_ok=True)
    path = root/(stage+'.jsonl')
    size = len(games)//4 if stage == 'confirmation' else len(games)
    with path.open('x') as out:
        for i, (game, row) in enumerate(episodes(root, games, jobs, size=size, networks=nets), 1):
            out.write(json.dumps(record(game, row), separators=(',', ':'))+'\n')
            if i % size == 0:
                out.flush()
    return path, frozen


def validate(stage, first, rows):
    expected = dict(fixtures(stage, first))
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


def build(stage, first, rows):
    records = validate(stage, first, rows)
    count = COUNTS[stage]
    report = dict(stage=stage, safety=50, firstSeed=first, lastSeed=first+4*count-1,
                  seedsPerDepthAndMode=count, starts=len(records))
    rng = np.random.default_rng(235)
    for i, mode in enumerate(MODES):
        start = first + 2*i*count
        weights = np.concatenate([rng.multinomial(count, np.full(count, 1/count), 5000)
                                  for _ in range(2)], axis=1)
        by_pair = {(a, b): np.stack([totals([records[s, a, b, side] for side in (0, 1)])
                                     for s in range(start, start+2*count)]) for a, b in pairs(stage)}

        def describe_both(x):
            return dict(**describe(x.sum(axis=0)), shallow=describe(x[:count].sum(axis=0)),
                        deep=describe(x[count:].sum(axis=0)))

        panel = {a: sum(by_pair[a, r] for r in RIVALS[stage]) for a in PLAYERS[stage]}
        table = {a: dict(**describe_both(panel[a]),
                         against={r: describe(by_pair[a, r].sum(axis=0)) for r in RIVALS[stage]})
                 for a in PLAYERS[stage]}
        left, right = PLAYERS[stage]
        differences = {left+'-'+right: paired(panel[left], panel[right], weights)}
        direct = {}
        for a, b in DUELS[stage]:
            x = by_pair[a, b]
            # Exchange own and rival columns of hybrid_report.totals without replay.
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            direct[a+'-'+b] = dict(**describe_both(x), difference=paired(x, reverse, weights))
        report[mode] = dict(panel=table, differences=differences, direct=direct)
    return report


def score(path, stage, first, frozen):
    with path.open() as source:
        report = build(stage, first, map(json.loads, source))
    report['policySha256'] = frozen
    report['rawSha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
    report['firstSeedSha256'] = hashlib.sha256(str(first).encode()).hexdigest()
    if report['firstSeedSha256'] != COMMITMENTS[stage]:
        raise ValueError('Seed commitment mismatch')
    (path.parent/(stage+'-results.json')).write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('stage', choices=COUNTS)
    parser.add_argument('--first', type=int, required=True)
    parser.add_argument('--jobs', type=int, default=5, choices=range(1, 9))
    parser.add_argument('--score-only', action='store_true', help='Rebuild a report from an existing JSONL')
    args = parser.parse_args()
    out = args.root.resolve()
    if args.score_only:
        data = out/(args.stage+'.jsonl')
        _, _, hashes = schedule(args.stage, args.first)
    else:
        data, hashes = collect(out, args.stage, args.first, args.jobs)
    score(data, args.stage, args.first, hashes)

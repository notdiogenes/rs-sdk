"""Paired confirmation of the gated response, with a separate exploratory challenger."""
import argparse
from collections import Counter
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np

import blue
import red_open
from field_rl import episodes
from hybrid import GROUPS, record
from hybrid_report import key, totals
from referee import describe, paired

HISTORY = 32
RED = 128
COMMITMENTS = ('89304f5f41a2a55ceaf9adf048721bcf9bfe05871093ac16aba9fea9420784eb',
               '6d598c2f792b5886184915ce3773c5a04b0ebd43e5bd3e458a3bcf19851d6fa6')
PLAYERS = ('frontier', 'response', 'exploratory')
DIRECT = (('response', 'frontier'), ('exploratory', 'frontier'))


def verify_seeds(history_first, red_first):
    hashes = tuple(hashlib.sha256(str(n).encode()).hexdigest() for n in (history_first, red_first))
    if hashes != COMMITMENTS:
        raise ValueError('Incorrect seed commitment')
    if history_first < red_first + 2*RED and red_first < history_first + 4*HISTORY:
        raise ValueError('Overlapping holdouts')


def panels(history_first, red_first):
    return {
        'escape': (history_first, HISTORY, PLAYERS, GROUPS, DIRECT),
        'deathmatch': (history_first+2*HISTORY, HISTORY, PLAYERS, GROUPS, DIRECT),
        'redOpen': (red_first, RED, (*PLAYERS, 'blue'), ('expanded',), ()),
    }


def actors(deep, dm):
    import blue_response

    values = {k: blue.release(k, deep, dm) for k in ('frontier', *GROUPS)}
    values['response'] = blue_response.policy(deep, dm)
    values['exploratory'] = blue_response.challenger(deep, dm)
    if not dm:
        values['blue'] = blue.policy(deep, dm)
        values['expanded'] = red_open.policy(deep, dm)
    return values


def schedule(history_first, red_first):
    """Map each requested perspective to a physical start with identical ordered actors."""
    prior = json.loads(Path(__file__).with_name('expanded-results.json').read_text())['policySha256']
    games, networks, hashes, lineups, sources, seen = [], {}, {}, {}, {}, {}
    for block, (first, count, players, rivals, direct) in panels(history_first, red_first).items():
        dm = block == 'deathmatch'
        pairs = (*product(players, rivals), *direct)
        for deep in (False, True):
            ctx = blue.context(deep, dm)
            if ctx not in lineups:
                hashes[ctx], lineups[ctx] = {}, {}
                for name, (kit, raw) in actors(deep, dm).items():
                    if kit['deep'] != deep or kit['deathmatch'] != dm:
                        raise ValueError(f'Wrong context for {name} in {ctx}')
                    plan = dict(raw)
                    agent = None
                    if 'network' in plan:
                        agent = f'{name}-{ctx}'
                        networks[agent] = plan.pop('network')
                    data = json.dumps([kit, plan, networks.get(agent)], sort_keys=True, separators=(',', ':'))
                    digest = hashlib.sha256(data.encode()).hexdigest()
                    if name in prior[ctx] and digest != prior[ctx][name]:
                        raise ValueError(f'Changed baseline {name} in {ctx}')
                    hashes[ctx][name] = digest
                    lineups[ctx][name] = kit, plan, agent
            for n, (a, b), side in product(range(count), pairs, (0, 1)):
                seed = first + int(deep)*count + n
                order = (a, b) if side == 0 else (b, a)
                k = (seed, a, b, side)
                identity = (seed, *(hashes[ctx][p] for p in order))
                sources[k] = seen.setdefault(identity, k)
                if sources[k] != k:
                    continue
                gear, mobile, agents = zip(*(lineups[ctx][p] for p in order))
                games.append(dict(seed=seed, safety=50, candidate=a, rival=b, side=side,
                                  gear=list(gear), mobile=list(mobile), agents=list(agents)))
    return games, networks, sources, hashes


def restore(rows, games, sources):
    expected = {key(g): g['gear'][0] for g in games}
    records = {}
    for row in rows:
        k = key(row)
        if k not in expected:
            raise ValueError(f'Duplicate or unscheduled physical start {k}')
        gear = expected.pop(k)
        if (type(row['ticks']) is not int or row['ticks'] <= 0
                or len(row['dead']) != 2 or any(type(v) is not bool for v in row['dead'])
                or row['result'] not in ('ko', 'draw', 'exit')
                or any(row['dead']) != (row['result'] == 'ko')
                or (gear['deathmatch'] and not any(row['dead']))
                or (not gear['deep'] and row['result'] == 'draw')):
            raise ValueError(f'Invalid finish {k}')
        for name in ('direct', 'poison'):
            if len(row[name]) != 2 or any(type(v) is not int or v < 0 for v in row[name]):
                raise ValueError(f'Invalid damage {k}')
        records[k] = row
    if expected:
        raise ValueError(f'Missing {len(expected)} physical starts')
    for k, source in sources.items():
        if k == source:
            continue
        original = records[source]
        # In a direct mirror the physical seats stay fixed. Only the scoring
        # perspective changes. Do not attribute the other fighter's switch log.
        reverse = k[-1] != source[-1]
        metrics = {name: original[name][::-1] if reverse else original[name]
                   for name in ('direct', 'poison', 'dead')}
        records[k] = dict(seed=k[0], candidate=k[1], rival=k[2], side=k[3],
                          ticks=original['ticks'], result=original['result'], **metrics)
    return records


def usage(first, count, sources):
    requested, aliases = 0, Counter()
    for k, source in sources.items():
        if first <= k[0] < first+count:
            requested += 1
            if source != k:
                aliases[(k[1:], source[1:])] += 1
    reused = sum(aliases.values())
    return dict(firstSeed=first, lastSeed=first+count-1, scheduled=requested,
                simulated=requested-reused, reused=reused,
                aliases=[dict(target=list(k), source=list(s), starts=v) for (k, s), v in aliases.items()])


def evaluate(block, records, sources, rng):
    first, count, players, rivals, direct = block
    seeds = range(first, first+2*count)
    samples = np.hstack([rng.multinomial(count, np.full(count, 1/count), 5000) for _ in range(2)])
    pairs = {(a, b): np.stack([totals([records[s, a, b, side] for side in (0, 1)]) for s in seeds])
             for a, b in (*product(players, rivals), *direct)}
    data = {a: sum(pairs[a, r] for r in rivals) for a in players}

    def compare(selection):
        weights = samples[:, selection]
        table = {a: dict(**describe(x[selection].sum(axis=0)),
                         against={r: describe(pairs[a, r][selection].sum(axis=0)) for r in rivals})
                 for a, x in data.items()}
        deltas = {a+'-'+b: paired(data[a][selection], data[b][selection], weights)
                  for a in players for b in ('frontier', 'blue') if b in data and a != b
                  and (a, b) != ('frontier', 'blue')}
        duels = {}
        for a, b in direct:
            x = pairs[a, b][selection]
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            duels[a+'-'+b] = dict(**describe(x.sum(axis=0)), difference=paired(x, reverse, weights))
        return dict(panel=table, differences=deltas, direct=duels)

    shallow = dict(**compare(slice(0, count)), usage=usage(first, count, sources))
    deep = dict(**compare(slice(count, None)), usage=usage(first+count, count, sources))
    return dict(firstSeed=first, seedsPerDepth=count, lastSeed=first+2*count-1,
                **compare(slice(None)), shallow=shallow, deep=deep)


def build(raw, history_first, red_first, frozen):
    games, _, sources, hashes = frozen
    records = restore(map(json.loads, raw.splitlines()), games, sources)
    rng = np.random.default_rng(235)
    results = {name: evaluate(block, records, sources, rng)
               for name, block in panels(history_first, red_first).items()}
    return dict(safety=50, historyFirst=history_first, redFirst=red_first, scheduled=len(sources),
                simulated=len(games), reused=len(sources)-len(games), policySha256=hashes,
                rawSha256=hashlib.sha256(raw).hexdigest(), **results)


def report(raw, history_first, red_first):
    verify_seeds(history_first, red_first)
    return build(raw, history_first, red_first, schedule(history_first, red_first))


def collect(root, history_first, red_first, jobs):
    verify_seeds(history_first, red_first)
    frozen = schedule(history_first, red_first)
    games, networks, _, _ = frozen
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = root/'response-eval.jsonl'
    with path.open('x') as out:
        for name, (first, count, *_) in panels(history_first, red_first).items():
            batch = [g for g in games if first <= g['seed'] < first + 2*count]
            print(name, len(batch), 'physical starts', flush=True)
            for game, row in episodes(root, batch, jobs, size=len(batch), networks=networks):
                out.write(json.dumps(record(game, row), separators=(',', ':'))+'\n')
            out.flush()
    result = build(path.read_bytes(), history_first, red_first, frozen)
    (root/'response-eval-results.json').write_text(json.dumps(result, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--history-first', type=int, required=True)
    parser.add_argument('--red-first', type=int, required=True)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=6)
    args = parser.parse_args()
    collect(args.root.resolve(), args.history_first, args.red_first, args.jobs)

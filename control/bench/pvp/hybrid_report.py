"""Validate complete paired panels and resample whole seeds, separately by depth."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np

from hybrid import GROUPS, MODES, PANELS, PARENTS, opponents, schedule


def key(row):
    return tuple(row[k] for k in ('seed', 'candidate', 'rival', 'side'))


def validate(rows, panel, candidates, rivals=GROUPS):
    records = {}
    for row in rows:
        if key(row) in records:
            raise ValueError(f'Duplicate start {key(row)}')
        records[key(row)] = row
    games, _ = schedule(panel, candidates, rivals)
    if set(records) != {key(m) for m in games}:
        raise ValueError('Missing or unexpected starts')
    for game in games:
        row = records[key(game)]
        gear = game['gear'][0]
        if (type(row['ticks']) is not int or row['ticks'] <= 0 or
                len(row['dead']) != 2 or not all(type(v) is bool for v in row['dead']) or
                row['result'] not in ('ko', 'draw', 'exit') or
                any(row['dead']) != (row['result'] == 'ko') or
                (gear['deathmatch'] and not any(row['dead'])) or
                (row['result'] == 'draw' and not gear['deep'])):
            raise ValueError(f'Invalid finish {key(row)}')
        for metric in ('direct', 'poison'):
            if len(row[metric]) != 2 or not all(type(v) is int and v >= 0 for v in row[metric]):
                raise ValueError(f'Invalid damage {key(row)}')
        seed, actor, foe, seat = key(row)
        back = records.get((seed, foe, actor, 1-seat))
        if back and (any(row[m] != back[m][::-1] for m in ('direct', 'poison', 'dead')) or
                     any(row[m] != back[m] for m in ('ticks', 'result'))):
            raise ValueError(f'Seat mismatch {key(row)}')
    return records


def totals(rows):
    return np.array([len(rows), sum(r['dead'] == [False, True] for r in rows),
                     sum(r['dead'] == [True, False] for r in rows), sum(all(r['dead']) for r in rows),
                     sum(r['result'] == 'exit' for r in rows), sum(r['result'] == 'draw' for r in rows),
                     sum(r['ticks'] for r in rows), *(sum(r[k][i] for r in rows)
                        for k in ('direct', 'poison') for i in (0, 1))])


def rates(x):
    n, w, loss, mutual, _, _, ticks, hp, taken, poison, _ = x.T
    return dict(winPct=100*w/n, survivalPct=100*(n-loss-mutual)/n, dps=hp/(.4*ticks),
                incomingDps=taken/(.4*ticks), withPoison=(hp+poison)/(.4*ticks))


def summary(x):
    names = 'starts wins losses mutual exits separation ticks dealt taken poisonDealt poisonTaken'
    return dict(zip(names.split(), x.tolist(), strict=True), **{k: round(float(v), 6) for k, v in rates(x).items()})


def comparisons(tensor, pairs, count):
    rng = np.random.default_rng(235)
    counts = np.concatenate([rng.multinomial(count, np.full(count, 1/count), 5000) for _ in range(2)], axis=1)
    changes = {}
    for a, b in pairs:
        def difference(x, y):
            return {k: x[k] - y[k] for k in x}
        delta = difference(*(rates(tensor[k].sum(axis=0)) for k in (a, b)))
        samples = difference(*(rates(counts @ tensor[k]) for k in (a, b)))
        changes[a+'-'+b] = {k: dict(delta=round(float(v), 6),
                                      interval95=np.quantile(samples[k], [.025, .975]).round(6).tolist())
                              for k, v in delta.items()}
    return changes


def utility50(entry):
    # Scale to integers so ties are exact. Same objective as mobile.utility at 50.
    return 5 * entry['wins'] + 4 * (entry['starts'] - entry['losses'] - entry['mutual'])


def select(scores):
    # Frozen order breaks ties in favor of the simpler rule.
    eligible = [k for k in ('hybrid', 'probe', 'advance', 'rush', 'guarded')
                if scores[k]['wins'] >= scores['hybrid']['wins']]
    return max(eligible, key=lambda k: utility50(scores[k]))


def qualifies(scores):
    """Require both tribrid improvement and retention against each melee rival."""
    candidate, base = (scores[k] for k in ('guarded', 'hybrid'))
    for group in ('mixed', 'bis'):
        actual = candidate['against'][group]
        for prior in (base, scores['field']):
            reference = prior['against'][group]
            if actual['wins'] < reference['wins'] or utility50(actual) < utility50(reference):
                return False
    a, b = candidate['tribrids'], base['tribrids']
    return a['wins'] >= b['wins'] and utility50(a) >= utility50(b)


def build(rows, panel, candidates, rivals=GROUPS):
    first, count = PANELS[panel]
    lookup = validate(rows, panel, candidates, rivals)
    report = dict(panel=panel, safety=50, firstSeed=first, seedsPerDepth=count, scheduled=len(lookup))
    pairs = [(c, p) for c in candidates if c not in PARENTS for p in PARENTS if p in candidates]
    if panel == "darts":
        pairs = [("guarded", "advance")]
    if "hybrid" in candidates:
        pairs += [(c, 'hybrid') for c in candidates if c not in (*PARENTS, 'hybrid')]
    for mode in MODES:
        start = first + MODES.index(mode)*count*2
        seeds = range(start, start+count*2)
        table, tensor = {}, {}
        for c in candidates:
            def fights(seed, rival):
                return [lookup[seed, c, rival, side] for side in (0, 1)]
            by_rival = {}
            for r in rivals:
                subset = [x for seed in seeds for x in fights(seed, r)]
                data = totals(subset)
                entry = summary(data)
                if c not in PARENTS:
                    signals = Counter((x.get('switch') or {}).get('cue', 'none') for x in subset)
                    entry['signals'] = dict(signals)
                if panel in ('screen', 'confirm'):
                    entry.update(shallow=summary(totals(subset[:2*count])), deep=summary(totals(subset[2*count:])))
                    entry['fallbacks'] = sum('fallback' in (x.get('switch') or {}) for x in subset)
                by_rival[r] = entry
            tensor[c] = np.stack([totals([x for r in rivals for x in fights(seed, r)]) for seed in seeds])
            table[c] = dict(**summary(tensor[c].sum(axis=0)), against=by_rival,
                            shallow=summary(tensor[c][:count].sum(axis=0)),
                            deep=summary(tensor[c][count:].sum(axis=0)))
            if panel in ('screen', 'confirm'):
                tri = [x for seed in seeds for r in GROUPS[:3] for x in fights(seed, r)]
                table[c]['tribrids'] = summary(totals(tri))
        report[mode] = dict(scores=table, paired=comparisons(tensor, pairs, count))
        if panel == 'screen':
            report[mode]['selected'] = select(table)
        if panel == 'confirm':
            report[mode]['guardedQualified'] = qualifies(table)
    return report


def recheck(root, rows, panel, candidates, rivals=GROUPS):
    """Resolve only duration conflicts. Never discard an outcome or silently alter a source record."""
    from hybrid import episodes, record

    games, nets = schedule(panel, candidates, rivals)
    by_key = {key(m): m for m in games}
    observed = {key(r): r for r in rows}
    audit = []
    for row in rows:
        seed, a, b, seat = key(row)
        other = observed.get((seed, b, a, 1-seat))
        if seat or other is None or row['ticks'] == other['ticks']:
            continue
        if any(row[m] != other[m][::-1] for m in ('direct', 'poison', 'dead')) or row['result'] != other['result']:
            raise ValueError(f'Conflicting outcomes {key(row)}')
        pair = [by_key[key(row)], by_key[key(other)]]
        checks = []
        for game, result in episodes(root, pair*4, 1, networks=nets):
            replay = record(game, result)
            if any(replay[m] != observed[key(game)][m] for m in ('direct', 'poison', 'dead', 'result')):
                raise ValueError(f'Non-reproducible outcome {key(game)}')
            checks.append(replay['ticks'])
        if len(checks) != 8 or len(set(checks)) != 1 or checks[0] not in (row['ticks'], other['ticks']):
            raise ValueError(f'Non-reproducible duration {key(row)}')
        audit.append(dict(originals=[row, other], replayTicks=checks))
        for item in (row, other):
            observed[key(item)] = dict(item, ticks=checks[0])
    return [observed[key(row)] for row in rows], audit


def read(root, panel, candidates):
    with (root / (panel+'-'+'-'.join(candidates)+'.jsonl')).open() as f:
        return [json.loads(line) for line in f]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('panel', choices=PANELS)
    parser.add_argument('candidates', nargs='+')
    args = parser.parse_args()
    actors = args.candidates
    rows = read(args.out, args.panel, actors)
    if args.panel in ('first', 'confirm'):
        rows.extend(read(args.out, args.panel, PARENTS))
        actors += list(PARENTS)
    rivals = opponents(args.panel)
    checked, audit = recheck(args.out, rows, args.panel, actors, rivals)
    result = build(checked, args.panel, actors, rivals)
    if args.panel != 'pilot':
        result['durationChecks'] = audit
    (args.out / ('hybrid-'+args.panel+'.json')).write_text(json.dumps(result, indent=2)+'\n')
    for mode in MODES:
        for name, entry in result[mode]['scores'].items():
            print(mode, name, entry['wins'], entry['winPct'], entry['survivalPct'], entry['dps'])

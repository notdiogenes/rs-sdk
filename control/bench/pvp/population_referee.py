"""Held-out safety-50 comparisons for two frozen population policies."""
from itertools import product

import numpy as np

import blue
import pivot
import rush_gate
import tick_reply
from hybrid import GROUPS
from hybrid_report import key, totals
from referee import describe, paired

RESERVED = ('6/darts/10/weapon', '9/whip/14/cast', '12/weave/17/prayer')
TEST = ('reserved', *pivot.HISTORY)
LEARNED = ('red', 'blue')
BASELINES = ('frontier', 'rush')
PLAYERS = (*LEARNED, *BASELINES)
DIRECT = (*product(LEARNED, BASELINES), ('red', 'blue'))


def design(stage):
    if stage in ('reserved', 'repeat'):
        return (1031000000 if stage == 'reserved' else 1033000000), 64, RESERVED
    if stage == 'confirm30':
        return 1034000000, 32, GROUPS
    return 1032000000 + 32*pivot.HISTORY.index(stage), 32, GROUPS


def fixtures(stage, fighter):
    first, count, opponents = design(stage)
    deep, dm = not stage.endswith('1'), stage.startswith('deathmatch')
    actors = {a: fighter(a, deep, dm) for a in PLAYERS}
    if stage in ('reserved', 'repeat'):
        return tick_reply.schedule(first, count, actors, opponents)
    rivals = {b: blue.release(b, deep, dm) for b in opponents}
    return pivot.schedule(first, count, actors, rivals, deep, dm, DIRECT)


def check_log(row, player, field):
    log = row.get(field)
    if player not in LEARNED:
        if log is not None:
            raise ValueError('Unscheduled population decisions')
        return
    if not isinstance(log, dict) or set(log) != {'turns', 'changes', 'actions'}:
        raise ValueError('Missing population decisions')
    counts = log['actions']
    if (not isinstance(counts, list) or len(counts) != 7
            or any(type(v) is not int or v < 0 for v in (*counts, log['turns'], log['changes']))
            or sum(counts) != log['turns'] or not log['changes'] <= log['turns'] <= row['ticks']):
        raise ValueError('Invalid population counts')
    # Every additional style needs one transition. Consecutive repeats of
    # the most frequent style cannot produce more than two per other action.
    turns = log['turns']
    minimum = max(0, sum(v > 0 for v in counts)-1)
    maximum = min(max(0, turns-1), 2*(turns-max(counts)))
    if not minimum <= log['changes'] <= maximum or (player == 'blue' and any(counts[4:])):
        raise ValueError('Impossible population decisions')


def checked(stage, rows):
    first, count, foes = design(stage)
    seeds = range(first, first+count)
    pairs = list(product(PLAYERS, foes))
    if stage in pivot.HISTORY or stage == 'confirm30':
        pairs.extend(DIRECT)
    expected = {(s, a, b, i) for s, (a, b), i in product(seeds, pairs, (0, 1))}
    records = {}
    for row in rows:
        k = key(row)
        if k not in expected or type(k[0]) is not int or type(k[3]) is not int:
            raise ValueError(f'Duplicate or unexpected start {k}')
        expected.remove(k)
        if (type(row['ticks']) is not int or row['ticks'] <= 0
                or len(row['dead']) != 2 or any(type(v) is not bool for v in row['dead'])
                or row['result'] not in ('ko', 'draw', 'exit')
                or any(row['dead']) != (row['result'] == 'ko')
                or (stage.startswith('deathmatch') and row['result'] != 'ko')
                or (stage == 'escape1' and row['result'] == 'draw')
                or any(len(row[m]) != 2 or any(type(v) is not int or v < 0 for v in row[m])
                       for m in ('direct', 'poison'))):
            raise ValueError(f'Invalid finish {k}')
        check_log(row, k[1], 'population')
        check_log(row, k[2], 'otherPopulation')
        records[k] = row
    if expected:
        raise ValueError(f'Missing {len(expected)} starts')
    # Rush uses Frontier outside deep escape. These repeats are a consistency
    # check and never supply additional independent seeds for the comparison.
    if stage in pivot.HISTORY and stage != 'escape30':
        for seed, side in product(seeds, (0, 1)):
            for foe in foes:
                if not rush_gate.same(records[seed, 'frontier', foe, side], records[seed, 'rush', foe, side]):
                    raise ValueError('Control fallback changed a historical result')
            for actor in LEARNED:
                a, b = (records[seed, actor, rival, side] for rival in BASELINES)
                if not rush_gate.same(a, b) or a['population'] != b['population']:
                    raise ValueError('Control fallback changed a direct result')
    return records


def stats(x, fights, field='population'):
    result = describe(x.sum(axis=0))
    result['deaths'] = result['losses'] + result['mutual']
    result['deathPct'] = round(100*result['deaths']/result['starts'], 6)
    logs = [r[field] for r in fights if r.get(field) is not None]
    if logs:
        result['population'] = dict(turns=sum(v['turns'] for v in logs), changes=sum(v['changes'] for v in logs),
                                    actions=[sum(col) for col in zip(*(v['actions'] for v in logs), strict=True)])
    return result


def difference(a, b, weights):
    result = paired(a, b, weights)
    survival = result['survivalPct']
    result['deathPct'] = dict(delta=-survival['delta'], interval95=[-v for v in survival['interval95'][::-1]])
    return result


def score(stage, rows):
    first, count, foes = design(stage)
    records = checked(stage, rows)
    seeds = range(first, first+count)
    return summarize(records, seeds, foes, (stage,), count)


def combined(stages):
    """Pool historical stages by mode. Exclude the distinct reactive test."""
    result = {}
    for mode in ('escape', 'deathmatch'):
        names = (mode+'1', mode+'30')
        records = {}
        for stage in names:
            records.update(checked(stage, stages[stage]))
        first, count, foes = design(names[0])
        seeds = range(first, first+2*count)
        result[mode] = summarize(records, seeds, foes, names, count)
    return result


def summarize(records, seeds, foes, stages, count):
    # Resample within each depth. Preserve both seats, all actors and every
    # opponent on a seed. A mirror or fallback never contributes a new draw.
    rng = np.random.default_rng(235)
    weights = np.hstack([rng.multinomial(count, np.full(count, 1/count), 5000) for _ in stages])

    def sample(actor, rivals):
        groups = [[records[s, actor, b, side] for b, side in product(rivals, (0, 1))] for s in seeds]
        return np.stack([totals(group) for group in groups]), [r for group in groups for r in group]

    def panel(rivals):
        values, fighters = {}, {}
        for a in PLAYERS:
            values[a], fights = sample(a, rivals)
            entry = fighters[a] = stats(values[a], fights)
            for base in BASELINES:
                entry['changedFrom'+base.title()] = sum(
                    not rush_gate.same(r, records[r['seed'], base, r['rival'], r['side']]) for r in fights)
        contrasts = {a+'-'+b: difference(values[a], values[b], weights)
                     for a, b in (*DIRECT, ('rush', 'frontier'))}
        return dict(fighters=fighters, comparisons=contrasts)

    fallbacks = [s for s in stages if s in pivot.HISTORY and s != 'escape30']
    result = dict(first=seeds[0], last=seeds[-1], starts=len(records), opponents=list(foes),
                  sameControls=len(fallbacks) == len(stages), fallbackStages=fallbacks,
                  panel=panel(foes), against={b: panel((b,)) for b in foes})
    if stages[0] in pivot.HISTORY or stages[0] == 'confirm30':
        result['direct'] = {}
        for a, b in DIRECT:
            x, fights = sample(a, (b,))
            # Invert the candidate-oriented wins, losses, direct HP and poison
            # in hybrid_report.totals. Mutual KOs count as a death on each side.
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            result['direct'][a+'-'+b] = dict(**stats(x, fights),
                                            reverse=stats(reverse, fights, 'otherPopulation'),
                                            difference=difference(x, reverse, weights))
    return result

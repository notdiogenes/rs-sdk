"""Held-out safety-50 evaluation of Blue against nine common opponents."""
from itertools import product

import numpy as np

import pivot
import rush_gate
import tick_reply
import wide_pool
from hybrid_report import totals, utility50
from population_referee import check_log, difference, stats
from response_eval import restore

RESERVED = ('7/darts/11/weapon', '10/whip/15/cast', '13/weave/18/prayer')
TEST = ('reserved', *pivot.HISTORY)
REACTIVE = ('reserved', 'repeat')
PLAYERS = ('blue', 'priorBlue', 'frontier', 'rush')
BASELINES = ('frontier', 'rush')
ROLES = dict(blue='blue', priorBlue='blue', redDM='red', redEscape='red', priorRed='red')
DIRECT = tuple(product(('blue',), PLAYERS[1:]))
COMPARISONS = (*DIRECT, *product(('priorBlue',), BASELINES), ('rush', 'frontier'))


def design(stage):
    if stage in REACTIVE:
        return (1051000000 if stage == 'reserved' else 1051001000), 64, RESERVED
    return 1052000000 + 32*pivot.HISTORY.index(stage), 32, wide_pool.TEST


def fixtures(stage, fighter):
    first, count, opponents = design(stage)
    deep, dm = not stage.endswith('1'), stage.startswith('deathmatch')
    actors = {name: fighter(name, deep, dm) for name in PLAYERS}
    if stage in REACTIVE:
        return tick_reply.schedule(first, count, actors, opponents)
    rivals = {name: fighter(name, deep, dm) for name in opponents}
    return pivot.schedule(first, count, actors, rivals, deep, dm, DIRECT)


def checked(stage, rows):
    first, count, foes = design(stage)
    seeds = range(first, first+count)
    pairs = list(product(PLAYERS, foes))
    if stage not in REACTIVE:
        pairs.extend(DIRECT)
    cell = 'escape30' if stage in REACTIVE else stage
    kit = dict(deep=cell.endswith('30'), deathmatch=cell.startswith('deathmatch'))
    expected = (dict(seed=s, candidate=a, rival=b, side=i, gear=[kit, kit])
                for s, (a, b), i in product(seeds, pairs, (0, 1)))
    records = restore(rows, expected, {})
    for (seed, a, b, side), row in records.items():
        if type(seed) is not int or type(side) is not int or row['cell'] != cell:
            raise ValueError('Invalid start or cell')
        check_log(row, ROLES.get(a), 'population')
        check_log(row, ROLES.get(b), 'otherPopulation')
    if cell != 'escape30':
        # Rush uses Frontier here. Compare the learned actor's actions as well
        # as the outcome, including when a Red opponent holds the other seat.
        for seed, side in product(seeds, (0, 1)):
            for foe in foes:
                a, b = (records[seed, base, foe, side] for base in BASELINES)
                if not rush_gate.same(a, b) or a.get('otherPopulation') != b.get('otherPopulation'):
                    raise ValueError('Control fallback changed a panel result')
            a, b = (records[seed, 'blue', base, side] for base in BASELINES)
            if not rush_gate.same(a, b) or a['population'] != b['population']:
                raise ValueError('Control fallback changed a direct result')
    return records


def score(stage, rows):
    return summarize((stage,), checked(stage, rows))


def combined(records):
    result = {}
    for mode in ('escape', 'deathmatch'):
        stages = (mode+'1', mode+'30')
        pooled = {}
        for stage in stages:
            pooled.update(checked(stage, records[stage]))
        result[mode] = summarize(stages, pooled)
    return result


def consistency(against):
    """Every opponent has equal starts. Count ties in exact fifths before rounding."""
    scale = 5*next(iter(against.values()))['fighters']['priorBlue']['starts']
    scores = {a: {b: utility50(panel['fighters'][a]) for b, panel in against.items()} for a in PLAYERS}
    result = {}
    for a, values in scores.items():
        delta = [v-scores['priorBlue'][b] for b, v in values.items()]
        lo, hi = min(values.values()), max(values.values())
        result[a] = dict(worstUtility50=round(lo/scale, 6), bestUtility50=round(hi/scale, 6),
                         worstThreeUtility50=round(sum(sorted(values.values())[:3])/(3*scale), 6),
                         rangeUtility50=round((hi-lo)/scale, 6),
                         worstOpponents=[b for b, v in values.items() if v == lo],
                         gains=sum(d > 0 for d in delta), ties=delta.count(0), losses=sum(d < 0 for d in delta))
    return result


def tail_comparisons(foes, values, weights):
    """Re-rank the bottom three foes for each actor on every paired draw."""
    tail = {}
    for actor in PLAYERS:
        # Per-seed utility in fifths, for each opponent and both seats.
        x = np.stack([values[b][actor] for b in foes], axis=1)
        points = 5*x[:, :, 1] + 4*(x[:, :, 0]-x[:, :, 2]-x[:, :, 3])
        draws = np.vstack((points.sum(axis=0), weights @ points))
        tail[actor] = np.partition(draws, 2, axis=1)[:, :3].sum(axis=1)
    scale = 5*2*3*weights.shape[1]
    result = {}
    for a, b in DIRECT:
        delta = (tail[a]-tail[b])/scale
        result[a+'-'+b] = dict(delta=round(float(delta[0]), 6),
                               interval95=np.quantile(delta[1:], [.025, .975]).round(6).tolist())
    return result


def summarize(stages, records):
    first, count, foes = design(stages[0])
    seeds = range(first, first+count*len(stages))
    # Each draw carries both seats and all nine opponents for the same seed.
    # Combine depths at fixed weight, resampling independently within each.
    rng = np.random.default_rng(235)
    weights = np.hstack([rng.multinomial(count, np.full(count, 1/count), 5000) for _ in stages])

    def sample(actor, opponents):
        groups = [[records[s, actor, b, i] for b, i in product(opponents, (0, 1))] for s in seeds]
        return np.stack([totals(g) for g in groups]), [r for g in groups for r in g]

    per_foe = {}

    def panel(opponents):
        fighters, values = {}, {}
        for a in PLAYERS:
            values[a], fights = sample(a, opponents)
            entry = fighters[a] = stats(values[a], fights)
            for base in BASELINES:
                entry['changedFrom'+base.title()] = sum(
                    not rush_gate.same(r, records[r['seed'], base, r['rival'], r['side']]) for r in fights)
        if len(opponents) == 1:
            per_foe[opponents[0]] = values
        differences = {a+'-'+b: difference(values[a], values[b], weights) for a, b in COMPARISONS}
        return dict(fighters=fighters, comparisons=differences)

    fallbacks = [s for s in stages if s not in ('escape30', *REACTIVE)]
    against = {b: panel((b,)) for b in foes}
    result = dict(first=first, last=seeds[-1], starts=len(records), opponents=list(foes),
                  sameControls=len(fallbacks) == len(stages), fallbackStages=fallbacks,
                  panel=panel(foes), against=against, consistency=consistency(against),
                  tailComparisons=tail_comparisons(foes, per_foe, weights))
    if stages[0] in REACTIVE:
        return result
    direct = result['direct'] = {}
    for a, b in DIRECT:
        x, fights = sample(a, (b,))
        # Exchange wins/losses, damage and poison, leaving mutual deaths intact.
        reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
        direct[a+'-'+b] = dict(**stats(x, fights), reverse=stats(reverse, fights, 'otherPopulation'),
                               difference=difference(x, reverse, weights))
    return result

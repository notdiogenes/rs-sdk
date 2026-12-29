"""Fresh, paired comparisons of the split Red policies and the new Blue policy."""
from itertools import combinations, product

import numpy as np

import blue
import pivot
import rush_gate
import tick_reply
from hybrid import GROUPS
from hybrid_report import totals
from population_referee import RESERVED, check_log, difference, stats
from response_eval import restore

TEST = ('reserved', *pivot.HISTORY)
CHALLENGERS = ('redDM', 'redEscape', 'blue')
BASELINES = ('frontier', 'rush')
PRIOR = ('priorRed', 'priorBlue')
PLAYERS = (*CHALLENGERS, *BASELINES, *PRIOR)
ROLES = dict(redDM='red', redEscape='red', blue='blue', priorRed='red', priorBlue='blue')
DIRECT = (*product(CHALLENGERS, BASELINES), *combinations(CHALLENGERS, 2))
COMPARISONS = (*DIRECT, *product(CHALLENGERS, PRIOR), *product(PRIOR, BASELINES),
               ('priorRed', 'priorBlue'), ('rush', 'frontier'))


def players(stage):
    if stage == 'repeat':
        return ('redEscape', 'frontier', 'rush', 'priorRed')
    return PLAYERS


def design(stage):
    if stage == 'repeat':
        return 1043000000, 64, RESERVED
    if stage == 'reserved':
        return 1041000000, 64, RESERVED
    return 1042000000 + 32*pivot.HISTORY.index(stage), 32, GROUPS


def fixtures(stage, fighter):
    first, count, opponents = design(stage)
    deep, dm = not stage.endswith('1'), stage.startswith('deathmatch')
    actors = {name: fighter(name, deep, dm) for name in players(stage)}
    if stage in ('reserved', 'repeat'):
        return tick_reply.schedule(first, count, actors, opponents)
    rivals = {b: blue.release(b, deep, dm) for b in opponents}
    return pivot.schedule(first, count, actors, rivals, deep, dm, DIRECT)


def checked(stage, rows):
    """Check both decision logs and require a physical record for every scheduled seat."""
    first, count, foes = design(stage)
    seeds = range(first, first+count)
    pairs = list(product(players(stage), foes))
    if stage in pivot.HISTORY:
        pairs.extend(DIRECT)
    cell = 'escape30' if stage in ('reserved', 'repeat') else stage
    kit = dict(deep=cell.endswith('30'), deathmatch=cell.startswith('deathmatch'))
    expected = (dict(seed=s, candidate=a, rival=b, side=i, gear=[kit, kit])
                for s, (a, b), i in product(seeds, pairs, (0, 1)))
    records = restore(rows, expected, {})
    for (seed, a, b, side), row in records.items():
        if type(seed) is not int or type(side) is not int or row['cell'] != cell:
            raise ValueError('Invalid start or cell')
        check_log(row, ROLES.get(a), 'population')
        check_log(row, ROLES.get(b), 'otherPopulation')
    if stage in pivot.HISTORY and stage != 'escape30':
        # In these cells Rush runs the unmodified Frontier policy.
        for seed, side in product(seeds, (0, 1)):
            for foe in foes:
                if not rush_gate.same(records[seed, 'rush', foe, side], records[seed, 'frontier', foe, side]):
                    raise ValueError('Control fallback changed a historical result')
            for name in CHALLENGERS:
                a, b = (records[seed, name, control, side] for control in BASELINES)
                if not rush_gate.same(a, b) or a['population'] != b['population']:
                    raise ValueError('Control fallback changed a direct result')
    return records


def score(stage, rows):
    return summarize((stage,), checked(stage, rows))


def combined(records):
    """Pool historical fights by mode, keeping the reactive panel separate."""
    result = {}
    for mode in ('escape', 'deathmatch'):
        stages = (mode+'1', mode+'30')
        pooled = {}
        for stage in stages:
            pooled.update(checked(stage, records[stage]))
        result[mode] = summarize(stages, pooled)
    return result


def summarize(stages, records):
    first, count, foes = design(stages[0])
    seeds = range(first, first+count*len(stages))
    # One shared sample per depth. Every seed carries both seats and all its rivals.
    rng = np.random.default_rng(235)
    weights = np.hstack([rng.multinomial(count, np.full(count, 1/count), 5000) for _ in stages])

    def sample(actor, opponents):
        groups = [[records[s, actor, b, i] for b, i in product(opponents, (0, 1))] for s in seeds]
        return np.stack([totals(g) for g in groups]), [r for g in groups for r in g]

    def panel(opponents):
        fighters, values = {}, {}
        for a in players(stages[0]):
            values[a], fights = sample(a, opponents)
            entry = fighters[a] = stats(values[a], fights)
            for base in BASELINES:
                entry['changedFrom'+base.title()] = sum(
                    not rush_gate.same(r, records[r['seed'], base, r['rival'], r['side']]) for r in fights)
        differences = {a+'-'+b: difference(values[a], values[b], weights) for a, b in COMPARISONS
                       if a in values and b in values}
        return dict(fighters=fighters, comparisons=differences)

    fallbacks = [s for s in stages if s in pivot.HISTORY and s != 'escape30']
    result = dict(first=first, last=seeds[-1], starts=len(records), opponents=list(foes),
                  sameControls=len(fallbacks) == len(stages), fallbackStages=fallbacks,
                  panel=panel(foes), against={b: panel((b,)) for b in foes})
    if stages[0] in pivot.HISTORY:
        result['direct'] = {}
        for a, b in DIRECT:
            x, fights = sample(a, (b,))
            # Exchange wins/losses, direct hits and poison in hybrid_report.totals.
            # Mutual deaths are still deaths from the reverse perspective.
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            result['direct'][a+'-'+b] = dict(**stats(x, fights),
                                            reverse=stats(reverse, fights, 'otherPopulation'),
                                            difference=difference(x, reverse, weights))
    return result

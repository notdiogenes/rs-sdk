"""Independent, paired safety-50 tests for interventions after the Rush cue."""
from collections import Counter
from itertools import product

import numpy as np

import blue
import intervene_blue
import pivot
import rush_gate as gate
import tick_reply as tick
from hybrid import GROUPS
from hybrid_report import key, totals
from referee import describe, paired

RESERVED = ('7/darts/16/prayer', '9/weave/13/cast', '11/flames/17/weapon')
PLAYERS = ('blue', 'frontier', 'rush')
DIRECT = (('blue', 'frontier'), ('blue', 'rush'))
TEST = ('primary', 'counter', 'ordinary', *pivot.HISTORY)


def design(stage, counter):
    if counter in RESERVED:
        raise ValueError('Reserved attack used as a trained counter')
    if stage in pivot.HISTORY:
        return 1024000000 + 32*pivot.HISTORY.index(stage), 32, GROUPS
    if stage == 'confirm':
        return 1025000000, 128, (RESERVED[0],)
    if stage == 'primary':
        return 1021000000, 64, RESERVED
    if stage == 'counter' and counter:
        return 1022000000, 64, (counter,)
    if stage == 'ordinary':
        return 1023000000, 64, (pivot.OPEN,)
    raise ValueError(f'Invalid stage or missing counter for {stage}')


def fixtures(stage, fighter, counter):
    first, count, foes = design(stage, counter)
    deep = not stage.endswith('1')
    dm = stage.startswith('deathmatch')
    actors = {a: fighter(a, deep, dm) for a in PLAYERS}
    if stage in pivot.HISTORY:
        rivals = {b: blue.release(b, deep, dm) for b in foes}
        return pivot.schedule(first, count, actors, rivals, deep, dm, DIRECT)
    return tick.schedule(first, count, actors, foes)


def choice(row):
    return row.get('choice', 'rush')


def activity(rows):
    counts = Counter(choice(r) for r in rows)
    return dict(choices=dict(sorted(counts.items())), activations=len(rows)-counts['rush'],
                cues=sum(bool(r.get('frames')) for r in rows))


def check_fallbacks(stage, records, seeds, foes):
    fallback = stage in pivot.HISTORY and stage != 'escape30'
    for seed, foe, side in product(seeds, foes, (0, 1)):
        blue, frontier, rush = [records[seed, a, foe, side] for a in PLAYERS]
        if choice(blue) == 'rush' and not gate.same(blue, rush):
            raise ValueError('Abstention differed from Rush')
        if fallback and not gate.same(frontier, rush):
            raise ValueError('Rush fallback differed from Frontier')
    if fallback:
        for seed, side in product(seeds, (0, 1)):
            a = records[seed, 'blue', 'frontier', side]
            b = records[seed, 'blue', 'rush', side]
            if not gate.same(a, b):
                raise ValueError('Direct fallback disagreement')
            reverse = records[seed, 'blue', 'frontier', 1-side]
            if (any(a[k] != reverse[k][::-1] for k in ('dead', 'direct', 'poison'))
                    or a['ticks'] != reverse['ticks'] or a['result'] != reverse['result']):
                raise ValueError('Fallback duel did not mirror')


def score(stage, rows):
    """Resample whole seeds, keeping both seats and every matchup together."""
    rows = list(rows)
    counter = rows[0]['rival'] if stage == 'counter' and rows else None
    first, count, foes = design(stage, counter)
    seeds = range(first, first+count)
    pairs = list(product(PLAYERS, foes))
    if stage in pivot.HISTORY:
        pairs.extend(DIRECT)
    expected = {(s, a, b, i) for s, (a, b), i in product(seeds, pairs, (0, 1))}
    records = {}
    for r in rows:
        k = key(r)
        if k not in expected:
            raise ValueError(f'Duplicate or unexpected start {k}')
        expected.remove(k)
        if (type(r['side']) is not int or type(r['ticks']) is not int or r['ticks'] <= 0
                or len(r['dead']) != 2 or any(type(x) is not bool for x in r['dead'])
                or r['result'] not in ('ko', 'exit', 'draw') or (r['result'] == 'ko') != any(r['dead'])
                or (stage.startswith('deathmatch') and r['result'] != 'ko')
                or (stage == 'escape1' and r['result'] == 'draw')
                or any(len(r[k]) != 2 or any(type(v) is not int or v < 0 for v in r[k])
                       for k in ('direct', 'poison'))):
            raise ValueError('Invalid duel outcome')
        if choice(r) not in intervene_blue.ARMS:
            raise ValueError('Unknown intervention')
        if choice(r) != 'rush' and (r['candidate'] != 'blue' or not r.get('frames')
                                   or (stage in pivot.HISTORY and stage != 'escape30')):
            raise ValueError('Intervention without an eligible cue')
        records[k] = r
    if expected:
        raise ValueError(f'Missing {len(expected)} starts')
    check_fallbacks(stage, records, seeds, foes)
    weights = np.random.default_rng(235).multinomial(count, np.full(count, 1/count), 5000)

    def summarize(actor, opponents):
        starts = [[records[s, actor, rival, side] for rival, side in product(opponents, (0, 1))]
                  for s in seeds]
        tensor = np.stack([totals(group) for group in starts])
        fights = [r for group in starts for r in group]
        stats = dict(**describe(tensor.sum(axis=0)), **activity(fights))
        return tensor, stats, fights

    def panel(opponents):
        values, fighters = {}, {}
        for actor in PLAYERS:
            values[actor], stats, fights = summarize(actor, opponents)
            for base in ('rush', 'frontier'):
                stats['changedFrom'+base.title()] = sum(
                    not gate.same(r, records[r['seed'], base, r['rival'], r['side']]) for r in fights)
            fighters[actor] = stats
        comparisons = {a+'-'+b: paired(values[a], values[b], weights)
                       for a, b in (*DIRECT, ('rush', 'frontier'))}
        return dict(fighters=fighters, comparisons=comparisons)

    result = dict(first=first, last=first+count-1, starts=len(records), opponents=list(foes),
                  panel=panel(foes))
    if len(foes) > 1:
        result['against'] = {b: panel((b,)) for b in foes}
    if stage in pivot.HISTORY:
        result['direct'] = {}
        for a, b in DIRECT:
            x, stats, _ = summarize(a, (b,))
            # Exchange wins/losses and outgoing/incoming damage. Mutual deaths
            # count as neither a win nor survival for either fighter.
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            stats['difference'] = paired(x, reverse, weights)
            result['direct'][b] = stats
    return result

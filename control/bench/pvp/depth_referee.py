"""Evaluate two fixed Blue specialists on primary and replication seed blocks."""
from itertools import product

import numpy as np

import pivot
import rush_gate
import tick_reply
import wide_pool as pool
from hybrid_report import key, totals
from population_referee import difference, stats

PLAYERS = ('blue', 'wide', 'split', 'frontier', 'rush')
DIRECT = tuple(('blue', control) for control in PLAYERS[1:])
TACTICS = ('8/darts/12/weapon', '11/whip/16/cast', '14/weave/19/prayer')
CELLS = (*pivot.HISTORY, 'reactive')
TEST = tuple(f'{block}-{cell}' for cell in CELLS for block in ('first', 'repeat'))


def design(stage):
    if stage not in TEST:
        raise ValueError('Unknown test block')
    block, cell = stage.split('-')
    count = 16 if cell.startswith('deathmatch') else 32
    first = 1061000000 + 10000*CELLS.index(cell) + (1000 if block == 'repeat' else 0)
    return first, count, TACTICS if cell == 'reactive' else pool.TEST


def fixtures(stage, actor):
    first, count, opponents = design(stage)
    deep, dm = not stage.endswith('1'), '-deathmatch' in stage
    players = {a: actor(a, deep, dm) for a in PLAYERS}
    if stage.endswith('reactive'):
        return tick_reply.schedule(first, count, players, opponents)
    foes = {a: pool.fighter(a, deep, dm) for a in opponents}
    return pivot.schedule(first, count, players, foes, deep, dm, DIRECT)


def checked(stage, rows):
    first, count, foes = design(stage)
    cell = stage.split('-')[1]
    if cell == 'reactive':
        cell = 'escape30'
    seeds = range(first, first+count)
    direct = () if foes == TACTICS else DIRECT
    pairs = (*product(PLAYERS, foes), *direct)
    expected = {(s, a, b, seat) for s, (a, b), seat in product(seeds, pairs, (0, 1))}
    records = {}
    for row in rows:
        k = key(row)
        if row['cell'] != cell or k not in expected:
            raise ValueError('Unexpected, duplicate or misplaced result')
        expected.remove(k)
        records[k] = row
    if expected:
        raise ValueError('Missing evaluation records')
    if cell != 'escape30':
        for seed, side in product(seeds, (0, 1)):
            for foe in foes:
                a, b = (records[seed, n, foe, side] for n in ('frontier', 'rush'))
                if not rush_gate.same(a, b):
                    raise ValueError('Inconsistent fallback against shared opponent')
            a, b = (records[seed, 'blue', n, side] for n in ('frontier', 'rush'))
            if not rush_gate.same(a, b) or a['population'] != b['population']:
                raise ValueError('Inconsistent direct fallback')
    return records


def summarize(stages, blocks):
    """Keep levels and replications separate unless explicitly pooled by mode."""
    _, _, foes = design(stages[0])
    rng = np.random.default_rng(235)
    groups, samples = [], []
    for stage in stages:
        first, count, rivals = design(stage)
        if foes != rivals:
            raise ValueError('Different opponents across strata')
        groups.extend((blocks[stage], seed) for seed in range(first, first+count))
        samples.append(rng.multinomial(count, np.full(count, 1/count), 5000))
    weights = np.hstack(samples)

    def sample(actor, rivals):
        rows = [[records[seed, actor, b, i] for b in rivals for i in (0, 1)] for records, seed in groups]
        return np.stack([totals(r) for r in rows]), [r for pair in rows for r in pair]

    def panel(rivals):
        fighters, values = {}, {}
        for actor in PLAYERS:
            values[actor], rows = sample(actor, rivals)
            fighters[actor] = stats(values[actor], rows)
        contrasts = {b: difference(values[a], values[b], weights) for a, b in DIRECT}
        return dict(fighters=fighters, differences=contrasts)

    result = dict(stages=list(stages), seeds=len(groups), panel=panel(foes))
    result['opponents'] = {b: {a: stats(*sample(a, (b,))) for a in PLAYERS} for b in foes}
    if foes != TACTICS:
        direct = result['direct'] = {}
        for a, b in DIRECT:
            x, fights = sample(a, (b,))
            reverse = x[:, [0, 2, 1, 3, 4, 5, 6, 8, 7, 10, 9]]
            direct[b] = dict(**stats(x, fights), difference=difference(x, reverse, weights))
    return result

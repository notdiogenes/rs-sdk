"""Check and reduce raw Frontier II records using permanent scorecard definitions."""
import hashlib
import json
from collections import defaultdict
import numpy as np

from frontier_ii import COUNTS, FIRST, RACERS, ROUTES, fixtures, unique
import permanent as v1
import scorecard as sc


def read(folder, panel, cell):
    return read_lineup(folder/f'{panel}-{cell}.jsonl.gz', cell, COUNTS[panel], RACERS, *fixtures(panel, cell))


def read_lineup(path, cell, count, racers, lineup, foes, first):
    players, opponents = unique(lineup), unique(foes)
    slots = {n: v1.digest(a) for n, a in foes.items()}
    rows = v1.read_rows(path)
    canonical = {names[0]: names for names in opponents.values()}
    groups = defaultdict(list)
    for key, seed, foe, seat, *result in rows:
        if key not in players or foe not in canonical or not first <= seed < first+count:
            raise ValueError('Unscheduled fighter, opponent or seed')
        for name in canonical[foe]:
            groups[key, (seed-first)//v1.COUNT].append([seed, name, seat, *result])
    parts = {}
    for key in players:
        chunks = []
        for i in range(count//v1.COUNT):
            chunk = v1.validate(cell, 'confirmation', groups[key, i], slots,
                                opponents=list(foes), explicit_seed=first+i*v1.COUNT)
            chunks.append(sc.tensor(chunk, list(foes)))
        parts[key] = np.concatenate(chunks)
    identity = {name: v1.digest(actor) for name, actor in lineup.items()}
    x = np.stack([parts[identity[name]] for name in racers])
    meta = dict(players=identity, opponents=slots, first=first, seeds=count,
                simulations=len(rows), sha256=hashlib.sha256(v1.encode(rows)).hexdigest())
    return meta, list(foes), x


def summarize(field, group, seed_count, tag, cards, rivals, pairs, racers=RACERS):
    # One stratum per starting level and 16-seed block. Retain seat pairs
    # and all opponent slots when drawing a seed.
    x = np.concatenate(group, axis=1)
    rng = np.random.default_rng(235)
    weights = np.hstack([rng.multinomial(seed_count, [1/seed_count]*seed_count, 5000)
                         for _ in range(len(group))]).astype(float)
    sample = sc.sample(x, weights)
    avg = sc.sample(x, np.ones((1, weights.shape[1])))
    goal = 'winPct' if tag['mode'].startswith('deathmatch') else 'score'
    totals = x.sum(axis=(1, 2))
    for i, name in enumerate(racers):
        info = dict(**tag, model=name)
        lo, hi = sc.interval(sample[goal][i])
        cards.append(dict(**info, **sc.metrics(totals[i]), objective=goal, low=lo, high=hi))
        for j, foe in enumerate(field):
            rivals.append(dict(**info, opponent=foe, **sc.metrics(totals[i, j:j+1])))
        if i == 0:
            continue
        row = dict(**tag, model=racers[0], control=name)
        for k in ('score', 'winPct', 'survivalPct', 'netDps', 'dps', 'incomingDps'):
            row[k] = round(float(avg[k][0, 0]-avg[k][i, 0]), 6)
            row[k+'Low'], row[k+'High'] = sc.interval(sample[k][0]-sample[k][i])
        pairs.append(row)


def report(folder, verify):
    meta = dict(safety=50, routing=ROUTES, source=v1.MANIFEST_SHA256, panels={})
    cards, rivals, pairs = [], [], []
    for panel in FIRST:
        blocks = {}
        specs = meta['panels'][panel] = {}
        for cell in v1.CELLS:
            specs[cell], field, x = read(folder, panel, cell)
            if panel == 'current':
                # Current opponents are shared across levels. Reactive foes
                # exist only for level 30 Escape, and get their own table.
                if cell == 'escape30':
                    summarize(field[3:], [x[:, None, :, 3:]], COUNTS[panel],
                              dict(panel='reactive', mode=cell, block='all'), cards, rivals, pairs)
                field, x = field[:3], x[:, :, :3]
            groups = [g[:, None] for g in np.split(x, 2 if panel == 'fixed' else 1, axis=1)]
            blocks[cell] = field, groups
        tests = {c: [c] for c in v1.CELLS}
        tests.update(escape=['escape1', 'escape30'], deathmatch=['deathmatch1', 'deathmatch30'])
        for mode, cells in tests.items():
            order = blocks[cells[0]][0]
            if any(blocks[c][0] != order for c in cells):
                raise ValueError('Incompatible fields')
            for label in (['first', 'repeat', 'all'] if panel == 'fixed' else ['all']):
                groups = [x for c in cells for i,x in enumerate(blocks[c][1])
                          if label == 'all' or label == ('first', 'repeat')[i]]
                summarize(order, groups, groups[0].shape[2], dict(panel=panel, mode=mode, block=label),
                          cards, rivals, pairs)
    data = {'manifest.json': json.dumps(meta, indent=2)+'\n',
            'scores.csv': sc.csvtext(cards), 'opponents.csv': sc.csvtext(rivals),
            'paired.csv': sc.csvtext(pairs)}
    for name, value in data.items():
        path = folder/name
        if verify:
            if value != path.read_text():
                raise ValueError(f'Changed archive or report {path}')
        else:
            path.write_text(value)
    print('Validated', sum(x['simulations'] for panel in meta['panels'].values() for x in panel.values()),
          'fights,', len(cards), 'scorecards,', len(rivals), 'matchups and', len(pairs), 'paired comparisons')

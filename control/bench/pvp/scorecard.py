"""Reduce paired v1 logs. All rates come from counts, never rounded subgroup rates."""
import csv
import gzip
import hashlib
import io
import json
from collections import defaultdict

import numpy as np

from permanent import BASE, BLOCKS, CELLS, COUNT, FIELD, FIRST, frozen, validate

COUNTS = 'starts wins deaths mutual exits separation ticks dealt taken poisonDealt poisonTaken freezes converted'.split()
METRICS = 'winPct survivalPct score dps incomingDps netDps damageRatio withPoison conversionPct weakestThree'.split()


def read(directory=BASE, build=frozen, first=FIRST, opponents=FIELD):
    checks = json.loads((directory/'checksums.json').read_text())
    ids = {}
    panels = []
    for cell in CELLS:
        _, hashes = build(cell)
        if ids and hashes.keys() != ids[CELLS[0]].keys():
            raise ValueError('Inconsistent catalogue')
        ids[cell] = hashes
        blocks = []
        for block in BLOCKS:
            name = f'{cell}-{block}.jsonl.gz'
            raw = gzip.decompress((directory/name).read_bytes())
            if hashlib.sha256(raw).hexdigest() != checks[name]:
                raise ValueError('Changed result archive')
            grouped = defaultdict(list)
            for line in raw.splitlines():
                key, *r = json.loads(line)
                grouped[key].append(r)
            if set(grouped) != set(hashes.values()):
                raise ValueError('Missing or unexpected fighter')
            values = {}
            for key, rows in grouped.items():
                validate(cell, block, rows, hashes, first, opponents)
                values[key] = tensor(rows, opponents)
            blocks.append(np.stack([values[key] for key in hashes.values()]))
        panels.append(np.stack(blocks, axis=1))
    return ids, np.stack(panels, axis=1)


def tensor(rows, opponents=FIELD):
    """One seed is a unit. Keep both seats and all opponents together."""
    out = np.zeros((COUNT, len(opponents), len(COUNTS)), dtype=np.int64)
    start = min(r[0] for r in rows)
    for seed, foe, _, ticks, end, dead, other, hp, taken, poison, received, impact in rows:
        win = other and not dead
        out[seed-start, opponents.index(foe)] += (
            1, win, dead, other and dead, end == 'exit', end == 'draw', ticks,
            hp, taken, poison, received, impact, impact and win)
    return out


def score(counts):
    return (counts[..., 1] + .8*(counts[..., 0]-counts[..., 2]))/counts[..., 0]


def rate(n, d):
    return round(float(n/d), 6) if d else None


def metrics(opponents):
    raw = opponents.sum(axis=0)
    n, wins, dead, _, _, _, ticks, dealt, taken, poison, _, opportunities, kos = map(int, raw)
    seconds = ticks*.4
    worst = np.sort(score(opponents))[:3]
    return dict(zip(COUNTS, map(int, raw), strict=True),
                winPct=rate(100*wins, n), survivalPct=rate(100*(n-dead), n),
                score=rate(5*wins+4*(n-dead), 5*n), dps=rate(dealt, seconds),
                incomingDps=rate(taken, seconds), netDps=rate(dealt-taken, seconds),
                damageRatio=rate(dealt, taken), withPoison=rate(dealt+poison, seconds),
                conversionPct=rate(100*kos, opportunities),
                weakestThree=rate(worst.sum(), 3) if len(worst) == 3 else None)


def sample_weights(strata, draws=5000):
    rng = np.random.default_rng(235)
    return np.hstack([rng.multinomial(COUNT, [1/COUNT]*COUNT, draws)
                      for _ in range(strata)]).astype(float)


def sample(x, weights):
    # x = players x strata x seeds x opponents x counts. Bootstrap per
    # seed, stratified by level and block. Use the same draws for all players.
    values = x.sum(axis=-2).reshape(len(x), -1, len(COUNTS)).astype(float)
    def col(i):
        return values[:, :, i] @ weights.T
    wins = col(1)/col(0)
    alive = 1-col(2)/col(0)
    dealt = col(7)
    taken = col(8)
    seconds = col(6)*.4
    return dict(score=wins+.8*alive, winPct=100*wins, survivalPct=100*alive,
                netDps=(dealt-taken)/seconds, dps=dealt/seconds, incomingDps=taken/seconds)


def interval(arr):
    return [round(float(v), 6) for v in np.quantile(arr, [.025, .975])]


def csvtext(rows):
    target = io.StringIO()
    writer = csv.DictWriter(target, fieldnames=list(rows[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    return target.getvalue()


def summaries(ids, x, parents, opponents=FIELD, draws=5000):
    names = list(ids[CELLS[0]])
    cards, rivals, paired = [], [], []
    cells = {c: [i] for i, c in enumerate(CELLS)}
    cells.update(escape=[0, 1], deathmatch=[2, 3])
    for mode, ix in cells.items():
        objective = 'winPct' if mode.startswith('deathmatch') else 'score'
        for block, bx in [('reference', [0]), ('confirmation', [1]), ('pooled', [0, 1])]:
            group = x[:, ix][:, :, bx].reshape(len(names), -1, COUNT, len(opponents), len(COUNTS))
            totals = group.sum(axis=(1, 2))
            records = [metrics(t) for t in totals]
            means = sample(group, np.ones((1, group.shape[1]*COUNT)))
            estimates = sample(group, sample_weights(group.shape[1], draws))
            values = [r[objective] for r in records]
            ordered = sorted(set(values), reverse=True)
            rank = {v: i+1 for i, v in enumerate(ordered)}
            if block == 'reference':
                # Choose the reference leader once. Fixed roster order resolves exact ties.
                best = max((n for n in names if n != 'challenger'), key=lambda n: records[names.index(n)][objective])
            for i, name in enumerate(names):
                who = dict(mode=mode, block=block, model=name)
                card = records[i]
                cards.append(dict(**who, rank=rank[values[i]], objective=objective, **card,
                                  low=interval(estimates[objective][i])[0],
                                  high=interval(estimates[objective][i])[1]))
                for j, foe in enumerate(opponents):
                    rivals.append(dict(**who, opponent=foe, **metrics(totals[i, j:j+1])))
                for label, other in [('previous', parents[name]), ('referenceBest', best),
                                     ('original', 'script'), ('frontier', 'frontier')]:
                    j = names.index(other)
                    row = dict(**who, comparison=label, control=other)
                    for metric in ('score', 'netDps', 'survivalPct', 'winPct'):
                        # Recompute deltas from exact counts to avoid double rounding.
                        row[metric] = round(float(means[metric][i, 0]-means[metric][j, 0]), 6)
                        lo, hi = interval(estimates[metric][i]-estimates[metric][j])
                        row[metric+'Low'], row[metric+'High'] = lo, hi
                    paired.append(row)
    return cards, rivals, paired


def catalogue(ids):
    from benchmark_history import lineage
    names = list(ids[CELLS[0]])
    history = lineage(names)
    seen = {}
    for name in names:
        identity = tuple(ids[c][name] for c in CELLS)
        history[name]['sameAs'] = seen.setdefault(identity, name)
    return history


def export(directory, ids, x, draws=5000):
    history = catalogue(ids)
    cards, rivals, delta = summaries(ids, x, {n: v['parent'] for n, v in history.items()}, draws=draws)
    (directory/'history.csv').write_text(csvtext([dict(model=n, **v) for n, v in history.items()]))
    (directory/'scores.csv').write_text(csvtext(cards))
    for filename, rows in [('opponents', rivals), ('comparisons', delta)]:
        (directory/(filename+'.csv.gz')).write_bytes(gzip.compress(csvtext(rows).encode(), mtime=0))
    return cards, rivals, delta


def dashboard(directory, ids, cards, rivals, paired, opponents=FIELD):
    from base64 import b64encode
    from pathlib import Path

    data = dict(scores={}, rivals={}, comparisons={}, history=catalogue(ids), field=opponents)
    for name, rows in [('scores', cards), ('rivals', rivals), ('comparisons', paired)]:
        for r in rows:
            group = data[name].setdefault(r['mode'], {}).setdefault(r['block'], {})
            if name == 'comparisons':
                metric = 'score' if r['mode'].startswith('escape') else 'winPct'
                group.setdefault(r['model'], []).append([r['control'], r[metric], r[metric+'Low'], r[metric+'High']])
            else:
                if name == 'rivals':
                    group = group.setdefault(r['opponent'], {})
                group[r['model']] = {k: r[k] for k in (*METRICS, 'freezes', 'wins', 'deaths', 'starts')}
    template = Path(__file__).with_name('leaderboard.html').read_text()
    raw = json.dumps(data, separators=(',', ':'), allow_nan=False).encode()
    page = template.replace('__PAYLOAD__', b64encode(gzip.compress(raw, mtime=0)).decode())
    (directory/'leaderboard.html').write_text(page)

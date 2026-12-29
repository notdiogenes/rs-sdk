"""Reconstruct round outcomes and legal re-freezes from the independent direct-clock referee."""
import csv
import gzip
import hashlib
import io
import json
from itertools import product

import numpy as np

from breakaway import ARMS, RUNNERS, BLOCKS


def gap(frame):
    return max(abs(frame[0]-frame[2]), abs(frame[1]-frame[3]))


def measure(data):
    arm, rival, side, seed, outcome, dead, damage, frames = data
    end = frames[-1]
    steps = len(frames)-1
    if outcome == 'ko' and any(dead):
        result = 'mutual' if all(dead) else 'death' if dead[side] else 'win'
    elif outcome == 'exit' and min(end[1], end[3]) < 3520:
        result = 'both' if max(end[1], end[3]) < 3520 else 'runner' if end[3] < 3520 else 'own'
    elif outcome == 'draw' and gap(end) >= 12:
        result = 'lost'
    else:
        raise ValueError('Unresolved round')
    walked = next((t for t, r in enumerate(frames) if r[6]), -1)
    south = next((t for t, r in enumerate(frames) if r[3] < frames[0][3]), -1)
    casts = []
    holds = {}
    for t, r in enumerate(frames[1:], 1):
        if r[9] != frames[t-1][9]:
            if r[9] != len(casts)+1:
                raise ValueError('Unexpected rune consumption')
            casts.append(t-1)
        if r[4] > 0 and r[4] != frames[t-1][4]-1:
            if (not casts or t-casts[-1] not in (1, 2) or r[4] not in (11, 23)
                    or not frames[casts[-1]+1][8] or casts[-1] in holds):
                raise ValueError('No matching Entangle impact')
            holds[casts[-1]] = t+r[4]
    chain = longest = pairs = 0
    for cast in casts:
        chain = chain+1 if cast in holds else 0
        longest = max(longest, chain)
        pairs += chain >= 2
    # Use only live frames. The actor receives no deadline or action clock.
    thaw = [t for t in holds.values() if t < steps]
    open_ticks = [t+5 for t in thaw if t+5 < steps]
    if any(frames[t][4] != 0 for t in thaw) or any(frames[t][4] != -5 for t in open_ticks):
        raise ValueError('Early re-freeze')
    hits = damage[side]
    first = next(((c, t) for c, t in holds.items() if 0 <= south <= c), None)
    cost = {}
    # Compare player coordinates, action categories, cooldowns, freeze history and
    # landed damage through initial impact. Absolute world clocks differ by batch.
    prefix = ''
    if first:
        cast, deadline = first
        track = [r[:4] + [max(-5, r[4]), max(0, r[5])] + r[6:] for r in frames[:cast+1]]
        landed = [[hit for hit in side_hits if hit[0] <= cast+1] for side_hits in damage]
        prefix = hashlib.sha256(json.dumps([track, landed]).encode()).hexdigest()[:24]
        cost = dict(first=cast, deadline=deadline,
                    heldDamage=sum(d for t, d in hits if cast < t <= deadline),
                    window=sum(d for t, d in hits if cast < t <= deadline+5))
    return dict(seed=seed, runner=rival, side=side, strategy=arm, result=result, ticks=steps,
                order=walked, south=south, casts=len(casts), holds=len(holds), best=longest, pairs=pairs,
                thaws=len(thaw), gap0=sum(gap(frames[t]) for t in thaw),
                lead=sum(frames[t][1] < frames[t][3] for t in thaw),
                open=len(open_ticks), gap5=sum(gap(frames[t]) for t in open_ticks),
                ready=sum(frames[t][5] <= 0 for t in open_ticks),
                timely=sum(t in casts for t in open_ticks),
                rebound=sum(t in holds for t in open_ticks),
                dealt=sum(d for _, d in hits), taken=sum(d for _, d in damage[1-side]),
                prefix=prefix, **({'first': -1, 'deadline': -1, 'heldDamage': 0, 'window': 0} | cost))


def compact(folder, start, n, arms=ARMS):
    """Archive sufficient per-start statistics, leaving bulky traces in scratch."""
    rows = []
    for offset in range(0, n, 32):
        with gzip.open(folder/f'{start+offset}.gz') as src:
            for line in src:
                rows.append(measure(json.loads(line)))
    check(rows, start, n, arms)
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    return gzip.compress(buf.getvalue().encode(), mtime=0)


def load(path):
    with gzip.open(path, 'rt') as f:
        return [{k: v if k in ('runner', 'strategy', 'result', 'prefix') else int(v) for k, v in row.items()}
                for row in csv.DictReader(f)]


def check(rows, start, n, arms=ARMS):
    expected = product(range(start, start+n), arms, RUNNERS, (0, 1))
    for r, key in zip(rows, expected, strict=True):
        if (r['seed'], r['strategy'], r['runner'], r['side']) != key:
            raise ValueError('Schedule mismatch')
        if r['order'] != {'immediate': 1, 'short': 12, 'reactive': 24}[r['runner']] or r['south'] <= r['order']:
            raise ValueError('Unverified active retreat')
        if not (0 <= r['rebound'] <= r['timely'] <= r['open'] <= r['thaws'] <= r['holds'] <= r['casts']
                and 0 <= r['lead'] <= r['thaws'] and 0 <= r['best'] <= r['holds']
                and r['pairs'] < max(1, r['holds']) and (r['best'] >= 2) == bool(r['pairs'])):
            raise ValueError('Inconsistent events')
        if r['result'] not in ('win', 'death', 'mutual', 'runner', 'own', 'both', 'lost'):
            raise ValueError('Unexpected terminal event')


def ratio(n, d, scale=1):
    return round(scale*n/d, 5) if d else ''


def score(rows):
    n = len(rows)

    def total(k):
        return sum(r[k] for r in rows)

    wins = sum(r['result'] == 'win' for r in rows)
    exits = sum(r['result'] in ('runner', 'both') for r in rows)
    lost = sum(r['result'] == 'lost' for r in rows)
    bound = [r for r in rows if r['holds']]
    converted = sum(r['result'] == 'win' for r in bound)
    early = sum(r['result'] in ('death', 'mutual') for r in rows)
    streaks = sum(r['best'] >= 2 for r in rows)
    return dict(starts=n, orders=sum(r['order'] >= 0 for r in rows),
                moved=sum(r['south'] >= 0 for r in rows),
                wins=wins, winPct=ratio(wins, n, 100), deaths=early,
                mutual=sum(r['result'] == 'mutual' for r in rows),
                survivalPct=ratio(n-early, n, 100),
                runnerExits=exits, exitPct=ratio(exits, n, 100),
                ownExits=sum(r['result'] in ('own', 'both') for r in rows),
                lost=lost, lostPct=ratio(lost, n, 100),
                casts=total('casts'), holds=total('holds'), bound=len(bound),
                converted=converted, conversionPct=ratio(converted, len(bound), 100),
                streaks=streaks, streakPct=ratio(streaks, n, 100),
                meanBest=ratio(total('best'), n), maxBest=max(r['best'] for r in rows),
                consecutivePairs=total('pairs'), thaws=total('thaws'),
                thawGap=ratio(total('gap0'), total('thaws')),
                southPct=ratio(total('lead'), total('thaws'), 100),
                eligible=total('open'), eligibleGap=ratio(total('gap5'), total('open')),
                ready=total('ready'), onTime=total('timely'), instantHolds=total('rebound'),
                onTimePct=ratio(total('timely'), total('open'), 100),
                damage=ratio(total('dealt'), n), received=ratio(total('taken'), n),
                dps=ratio(total('dealt'), total('ticks')*.4))


def paired(rows, ref, weights):
    # Resample seeds, preserving three runners and two seats. Empty windows are omitted.
    pairs = list(zip(rows, ref, strict=True))
    for a, b in pairs:
        if any(a[k] != b[k] for k in ('seed', 'runner', 'side')):
            raise ValueError('Unpaired comparison')
    window = np.array([a['first'] >= 0 and a['prefix'] == b['prefix'] and a['first'] == b['first'] and
                       a['deadline'] == b['deadline'] for a, b in pairs])
    data = dict(matched=int(window.sum()))

    def diff(key, value, mask=None):
        if mask is None:
            mask = np.ones(len(pairs))
        per = np.array([value(a)-value(b) for a, b in pairs])*mask
        xd = per.reshape(-1, 6).sum(axis=1)
        count = mask.reshape(-1, 6).sum(axis=1)
        nums = weights @ xd
        dens = weights @ count
        good = dens > 0
        ci = np.quantile(nums[good]/dens[good], [.025, .975]) if good.any() else [None, None]
        data[key] = ratio(xd.sum(), count.sum())
        data[key+'Low'], data[key+'High'] = [round(float(z), 5) if z is not None else '' for z in ci]

    diff('winPP', lambda r: 100*int(r['result'] == 'win'))
    diff('exitPP', lambda r: 100*int(r['result'] in ('runner', 'both')))
    diff('lostPP', lambda r: 100*int(r['result'] == 'lost'))
    diff('damageDelta', lambda r: r['dealt'])
    diff('heldCost', lambda r: -r['heldDamage'], window)
    diff('damageCost', lambda r: -r['window'], window)
    return data


def table(rows):
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue().encode()


def report(folder, verify=False, *, arms=ARMS, blocks_by_level=BLOCKS,
           controls=('repeat', 'frontier', 'adaptive')):
    scores, differences = [], []
    rng = np.random.default_rng(235)
    for level, blocks in blocks_by_level.items():
        pool = []
        for j, (start, n) in enumerate(blocks, 1):
            rows = load(folder/f'level{level}-{j}.csv.gz')
            check(rows, start, n, arms)
            pool.extend(rows)
            for arm in arms:
                scores.append(dict(level=level, block=j, rival='all', strategy=arm,
                                   **score([r for r in rows if r['strategy'] == arm])))
        # Independent draws within each block. One seed covers six starts per policy.
        weights = np.hstack([rng.multinomial(n, np.full(n, 1/n), size=5000)
                             for _, n in blocks]).astype(float)
        group = {a: [r for r in pool if r['strategy'] == a] for a in arms}
        for arm, rows in group.items():
            for rival in ('all', *RUNNERS):
                subset = rows if rival == 'all' else [r for r in rows if r['runner'] == rival]
                scores.append(dict(level=level, block='all', rival=rival, strategy=arm, **score(subset)))
            for control in controls:
                if arm != control:
                    differences.append(dict(level=level, strategy=arm, control=control,
                                            **paired(rows, group[control], weights)))
    for name, data in [('scores', scores), ('paired', differences)]:
        path = folder/f'{name}.csv'
        if verify:
            if table(data) != path.read_bytes():
                raise ValueError(f'Stale {name}')
        else:
            path.write_bytes(table(data))
    print(len(scores), 'scorecards and', len(differences), 'paired comparisons')

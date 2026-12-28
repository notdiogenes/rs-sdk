"""Fleet Desk opponent round robin. The tournament is offline and reuses the playable policies."""
import argparse
from collections import Counter
from itertools import combinations, product
import json
from pathlib import Path

import numpy as np

from arena import fleet_match, round_policy
from field_rl import episodes

GROUPS = ('frontier', 'feint', 'field', 'tri', 'mixed', 'bis')
PAIRS = list(combinations(GROUPS, 2))
SETTINGS = list(product((50, 0, 100), ('escape', 'deathmatch')))
FIRST, COUNT = 89000000, 64


def schedule(safety, mode, count=COUNT, start=FIRST):
    dm = mode == 'deathmatch'
    first = start + 2*COUNT*SETTINGS.index((safety, mode))
    networks, games = {}, []
    for deep in (False, True):
        kits, plans = {}, {}
        for group in GROUPS:
            gear, opponent = fleet_match(group, safety, deep, dm)
            kits[group] = dict(gear[1], deep=deep, deathmatch=dm)
            plan = dict(round_policy(opponent['policy'], dm))
            if 'network' in plan:
                networks[group] = plan.pop('network')
            plans[group] = plan
        for i in range(count):
            seed = first + deep*COUNT + i
            for a, b in PAIRS:
                for seat in (0, 1):
                    order = (a, b) if seat == 0 else (b, a)
                    games.append(dict(seed=seed, safety=safety, candidate=a, rival=b, side=seat,
                                      agents=[k if k in networks else None for k in order],
                                      gear=[kits[k] for k in order], mobile=[plans[k] for k in order]))
    return games, networks


def collect(root, safety, mode, jobs, count=COUNT, start=FIRST, previous=None):
    games, networks = schedule(safety, mode, count, start)
    # Preserve batch boundaries for the original ten pairs. A full rerun
    # and an extension from validated local records use the same order.
    def play(frontier):
        matches = [m for m in games if (m['candidate'] == 'frontier') == frontier]
        for m, r in episodes(root, matches, jobs, size=1280, networks=networks):
            if mode == 'deathmatch' and r['outcome'] != 'ko':
                raise ValueError('Deathmatch ended without a KO')
            yield [m['seed'], m['candidate'], m['rival'], m['side'], r['outcome'], *r['dead'], r['ticks']]

    filename = f'{mode}-{safety}.json'
    if previous is None:
        prior = list(play(False))
    else:
        prior = json.loads((previous/filename).read_text())
    rows = {}
    for row in prior + list(play(True)):
        key = tuple(row[:4])
        if key in rows:
            raise ValueError('Duplicate tournament row')
        rows[key] = row
    if len(rows) != len(games):
        raise ValueError('Incomplete tournament')
    ordered = [rows[(g['seed'], g['candidate'], g['rival'], g['side'])] for g in games]
    with (root/filename).open('x') as f:
        json.dump(ordered, f, separators=(',', ':'))
    print(mode, safety, len(ordered), Counter(r[4] for r in ordered), flush=True)


def elo(points, per_pair):
    """Fit equal-schedule Elo in a batch, adding one neutral result per pair."""
    # Rescale to log odds. The row totals suffice in a balanced league.
    n = len(GROUPS)
    targets = (np.atleast_2d(points) + (n-1)*.5) / (per_pair+1)
    strength = np.zeros_like(targets)
    for _ in range(32):
        chance = 1 / (1 + np.exp(strength[:, None, :] - strength[:, :, None]))
        residual = targets - (chance.sum(axis=2)-.5)
        if np.max(np.abs(residual)) < 1e-10:
            return 1500 + strength * (400/np.log(10))
        curvature = chance*(1-chance)
        # Adding the mean fixes the otherwise arbitrary origin at 1500.
        h = np.eye(n)*curvature.sum(axis=2)[:, :, None] - curvature + 1/n
        strength += np.linalg.solve(h, residual[:, :, None])[:, :, 0]
        strength -= strength.mean(axis=1, keepdims=True)
    raise ValueError('Elo fit did not converge')


def estimates(points):
    # Bootstrap entire seeds within each depth, retaining all pairs and both seats.
    rng = np.random.default_rng(235)
    draws = sum(block[rng.integers(COUNT, size=(4000, COUNT))].sum(axis=1)
                for block in (points[:COUNT], points[COUNT:]))
    rating = elo(points.sum(axis=0), COUNT*4)[0]
    interval = np.quantile(elo(draws, COUNT*4), [.025, .975], axis=0)
    return {k: dict(elo=int(round(rating[i])), interval95=interval[:, i].round().astype(int).tolist())
            for i, k in enumerate(GROUPS)}


def summarize(rows, safety, mode):
    games, _ = schedule(safety, mode)
    first = games[0]['seed']
    points = np.zeros((COUNT*2, len(GROUPS)))
    scores = {k: Counter(wins=0, draws=0, losses=0) for k in GROUPS}
    table = {a+'-'+b: {level: Counter(wins=0, losses=0, exit=0, draw=0, mutual=0)
                        for level in ('1', '30')} for a, b in PAIRS}
    for m, row in zip(games, rows, strict=True):
        seed, a, b, seat, result, left, right, ticks = row
        if ([seed, a, b, seat] != [m[k] for k in ('seed', 'candidate', 'rival', 'side')]
                or type(left) is not bool or type(right) is not bool or ticks <= 0
                or (result == 'ko') != (left or right) or result not in ('ko', 'exit', 'draw')
                or (mode == 'deathmatch' and result != 'ko')
                or (result == 'draw' and not m['gear'][0]['deep'])):
            raise ValueError(f'Invalid fight at {row}')
        a_dead, b_dead = (right, left) if seat else (left, right)
        win = int(b_dead)-int(a_dead)
        label = ('wins' if win == 1 else 'losses' if win == -1 else 'mutual' if left else result)
        table[a+'-'+b]['30' if m['gear'][0]['deep'] else '1'][label] += 1
        for k, outcome in ((a, win), (b, -win)):
            scores[k][{0: 'draws', 1: 'wins', -1: 'losses'}[outcome]] += 1
            points[seed-first, GROUPS.index(k)] += (1+outcome)/2
    if not np.all(points.sum(axis=1) == 2*len(PAIRS)):
        raise ValueError('Unbalanced points')
    for k, estimate in estimates(points).items():
        scores[k] = dict(scores[k], **estimate)
    return dict(firstSeed=first, seeds=COUNT*2, games=len(rows), scores=scores, pairs=table)


def report(root):
    detail, ratings = {}, {}
    for s, mode in SETTINGS:
        rows = json.loads((root/f'{mode}-{s}.json').read_text())
        result = summarize(rows, s, mode)
        detail.setdefault(mode, {})[str(s)] = result
        ratings.setdefault(mode, {})[str(s)] = {k: v['elo'] for k, v in result['scores'].items()}
    for name, obj in [('arena-tournament', detail), ('arena-ratings', ratings)]:
        (root/f'{name}.json').write_text(json.dumps(obj, indent=2)+'\n')
    print(ratings)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--previous', type=Path, help='Original five-way raw results from the same seed schedule')
    parser.add_argument('--report-only', action='store_true')
    args = parser.parse_args()
    target = args.root.resolve()
    if not args.report_only:
        target.mkdir(mode=0o700)
        for safety, mode in SETTINGS:
            collect(target, safety, mode, args.jobs, previous=args.previous)
    report(target)

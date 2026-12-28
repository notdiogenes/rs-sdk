"""One attack or defer, learned from matched safety-50 terminal outcomes."""
from collections import Counter, defaultdict
from functools import cache
import math

import numpy as np

TICKS = (8, 12, 16)
STYLES = ('whip', 'darts', 'flames')
ARMS = ('rush',) + tuple(f'{t}/{a}' for t in TICKS for a in STYLES)
WIDTH = 18
MARGIN = .02
PENALTIES = (4, 32, 256)


def _pick(weights, frame, margin):
    # Match the engine's left-to-right sum and strict tie handling.
    best = margin
    action = None
    for index, row in enumerate(weights):
        score = 0.
        for w, x in zip(row, frame, strict=True):
            score += w*x
        if score > best:
            best, action = score, index
    return action


def choose(policy, frames):
    """Only the visible prefix can affect the first accepted decision."""
    for i, frame in enumerate(frames):
        action = _pick(policy['weights'][i], frame, policy['margin'])
        if action is not None:
            return f'{TICKS[i]}/{STYLES[action]}'
    return 'rush'


def _matches(rows):
    groups = defaultdict(dict)
    for r in rows:
        key = r['seed'], r['rival'], r['side']
        name = r['candidate']
        if name not in ARMS or name in groups[key] or r['side'] not in (0, 1):
            raise ValueError(f'Bad or duplicate action in {key}')
        if len(r['dead']) != 2 or any(type(x) is not bool for x in r['dead']):
            raise ValueError(f'Invalid outcome in {key}')
        groups[key][name] = r

    samples = []
    for key, outcomes in sorted(groups.items()):
        if set(outcomes) != set(ARMS):
            raise ValueError(f'Missing action in {key}')
        ref = outcomes['rush']
        frames = ref['frames']
        if len(frames) > len(TICKS) or any(len(x) != WIDTH or x[0] != 1 or
                not all(math.isfinite(f) for f in x) for x in frames):
            raise ValueError(f'Bad decision features in {key}')
        returns = {}
        for j, name in enumerate(ARMS):
            row = outcomes[name]
            if j:
                turn = (j-1)//len(STYLES)
                if row['frames'] != frames[:turn+1]:
                    raise ValueError(f'Unmatched prefix in {key}, {name}')
                if turn >= len(frames) and row['dead'] != ref['dead']:
                    raise ValueError(f'Outcome changed without an opportunity in {key}, {name}')
            dead, foe = row['dead']
            returns[name] = 0 if dead else 4 + 5*int(foe)
        samples.append((key[0], frames, returns))
    return samples


def _ridge(features, gain, penalty):
    # Centering stops constant cues duplicating the bias term. Shrink the
    # mean toward deferral by six zero-gain samples, including in tiny folds.
    if not len(features):
        return [[0.]*WIDTH for _ in STYLES]
    x = np.asarray(features)[:, 1:]
    y = np.asarray(gain)/5.
    center = x.mean(axis=0)
    z = x - center
    slopes = np.linalg.solve(z.T@z + penalty*np.eye(WIDTH-1), z.T@y)
    bias = y.sum(axis=0)/(len(x)+6) - center@slopes
    return np.vstack((bias, slopes)).T.round(6).tolist()


def _train(samples, fold, penalty):
    """Hold out entire seeds for both timing targets and penalty comparison."""
    pool = frozenset(fold.values())

    @cache
    def stage(i, train):
        if i == len(TICKS):
            return ()
        features, gains = [], []
        for seed, frames, payoff in samples:
            group = fold[seed]
            if group not in train or len(frames) <= i:
                continue
            # Estimate the value of waiting on this opening by replaying
            # the later policy chosen without any outcomes from its fold.
            later = stage(i+1, train-{group})
            wait = payoff['rush']
            for j in range(i+1, len(frames)):
                action = _pick(later[j-i-1], frames[j], MARGIN)
                if action is not None:
                    wait = payoff[f'{TICKS[j]}/{STYLES[action]}']
                    break
            features.append(frames[i])
            gains.append([payoff[f'{TICKS[i]}/{a}']-wait for a in STYLES])
        return (_ridge(features, gains, penalty), *stage(i+1, train))

    def model(train):
        return dict(weights=list(stage(0, train)), margin=MARGIN)

    selected = Counter()
    score = wins = deaths = 0
    held = {k: model(pool-{k}) for k in pool}
    for seed, frames, payoff in samples:
        action = choose(held[fold[seed]], frames)
        selected[action] += 1
        score += payoff[action]
        wins += payoff[action] == 9
        deaths += payoff[action] == 0
    log = dict(penalty=penalty, score5=score, wins=wins, deaths=deaths, choices=dict(sorted(selected.items())))
    return model(pool), log


def fit(rows):
    """Select regularization on training seeds only. Each start has equal weight."""
    data = _matches(rows)
    seeds = sorted({seed for seed, _, _ in data})
    if len(seeds) < 4:
        raise ValueError('At least four independent seeds needed for nested continuation fits')
    count = min(8, len(seeds))
    fold = {seed: i % count for i, seed in enumerate(seeds)}
    trials = [_train(data, fold, p) for p in PENALTIES]
    policy, best = max(trials, key=lambda t: (t[1]['score5'], t[1]['penalty']))
    fixed = {a: sum(payoff[a] for _, _, payoff in data) for a in ARMS}
    reached = {str(t): sum(len(x) > i for _, x, _ in data) for i, t in enumerate(TICKS)}
    return dict(policy=policy, starts=len(data), seeds=len(seeds), folds=count, reached=reached,
                penalty=best['penalty'], validation=[v for _, v in trials], fixedScore5=fixed)

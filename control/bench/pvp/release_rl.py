"""Learn whether to release walk-under at the first real re-entry opportunity."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np

from matched_report import first_difference, groups, read_group, same_fight
from postfreeze import (COUNT, HERE, NETWORKS, PANEL as ORIGINAL, TEST as OLD_TEST,
                        episodes, load, save, schedule as parent, score, starts)

TRAIN, LEARN, TEST = 86800000, 3072, 86900000
PANEL = (*ORIGINAL[:-2], 'recovery', 'previous', 'latest')
OLD = load(HERE/'postfreeze-model.json')
BATCH = 1536


def schedule(m, arm, model=None):
    if arm in ORIGINAL[:-2]:
        return parent(m, arm)
    if arm == 'recovery':
        return parent(m, 'previous')
    if arm not in ('previous', 'latest', 'press') or (arm == 'latest' and model is None):
        raise ValueError(arm)
    match = parent(m, 'latest', OLD)
    actor = match['mobile'][m['side']]
    actor['walkUnder']['release'] = {'previous': 'return', 'press': 'press', 'latest': model}[arm]
    return match


def offer(row, side):
    return row['step'][side].get('release')


def check_pair(ref, row, s):
    d = offer(ref, s)
    if d is None:
        if offer(row, s) or not same_fight(ref, row):
            raise ValueError('Changed before an opportunity')
        return
    t = d['tick']
    if (d['press'] or offer(row, s) != dict(d, press=True)
            or 'walk' not in (ref['audit']['commands'][t][s] or {})
            or first_difference(ref, row, s) != t
            or ref['audit']['frames'][:t+1] != row['audit']['frames'][:t+1]
            or ref['freezeLog'].get('queue') != row['freezeLog'].get('queue')):
        raise ValueError('Mismatched release branch')


def smoke(root):
    matches = list(starts(OLD_TEST, 384))[:64]
    trials = [v for m in matches for v in (parent(m, 'latest', OLD), schedule(m, 'previous'), schedule(m, 'press'))]
    stream = episodes(root, trials, 1, size=len(trials), networks=NETWORKS)
    eligible = 0
    for m in matches:
        a, b, c = (next(stream)[1] for _ in range(3))
        if not same_fight(a, b):
            raise ValueError('Instrumented parent changed')
        check_pair(b, c, m['side'])
        eligible += int(bool(offer(b, m['side'])))
    print(len(matches), 'parents verified,', eligible, 'branches', flush=True)


def collect(root, stage, matches, indices, arms, jobs, model=None):
    work = [(i, arm) for i in indices for arm in arms]
    decisions = []
    for start in range(0, len(work), BATCH):
        chunk = work[start:start+BATCH]
        trials = [schedule(matches[i], arm, model) for i, arm in chunk]
        stream = episodes(root, trials, min(len(chunk), jobs), size=BATCH, networks=NETWORKS)
        with gzip.open(root/f'{stage}-{start:05}.jsonl.gz', 'xt', compresslevel=1) as f:
            for (i, arm), (m, row) in zip(chunk, stream, strict=True):
                if arm == 'previous' and offer(row, m['side']):
                    decisions.append(i)
                f.write(json.dumps([i, arm, row], separators=(',', ':'))+'\n')
        print(stage, start+len(chunk), 'of', len(work), 'completed,', len(decisions), 'choices', flush=True)
    return decisions


def gather(root, jobs, training):
    ms = list(starts(TRAIN, LEARN) if training else starts(TEST, COUNT))
    stage = 'train' if training else 'test'
    model = None if training else load(root/'release-model.json')
    ids = collect(root, stage, ms, range(len(ms)), ('previous',) if training else PANEL, jobs, model)
    collect(root, stage+'press', ms, ids, ('press',), jobs)


def exchange(row, side, tick):
    # Damage delivered after the decision, including any projectile already in flight.
    own, foe = row['landed'][::1-2*side]
    win = int(not row['dead'][side] and row['dead'][1-side])
    return dict(finish=int(win and row['ticks']-tick <= 30),
                dealt24=sum(d for t, d in own if tick < t <= tick+24),
                taken24=sum(d for t, d in foe if tick < t <= tick+24))


def value(row, side, t):
    result = exchange(row, side, t)
    live = int(not row['dead'][side])
    win = live * int(row['dead'][1-side])
    return win + .8*live + .25*result['finish'] + .01*(result['dealt24']-result['taken24'])


def weight(d):
    return 1 + int(d['low']) + int(d['retreat'])


def samples(root):
    base, press = groups(root, 'train'), groups(root, 'trainpress')
    for i, m in enumerate(starts(TRAIN, LEARN)):
        a = read_group(base, ('previous',), i, m)['previous']
        side = m['side']
        d = offer(a, side)
        if d:
            b = read_group(press, ('press',), i, m)['press']
            check_pair(a, b, side)
            yield m['seed'], d, value(b, side, d['tick']) - value(a, side, d['tick'])
    if next(base, None) or next(press, None):
        raise ValueError('Unexpected additional training fights')


def ridge(x, delta, importance, penalty):
    # Paired action advantage. The bias is not penalized.
    regularizer = penalty * np.eye(x.shape[1])
    regularizer[0, 0] = 0.
    xtw = x.T * importance
    return np.linalg.solve(xtw @ x + regularizer, xtw @ delta)


def fit(root):
    rows = list(samples(root))
    x = np.array([d['features'] for _, d, _ in rows])
    y = np.array([gain for _, _, gain in rows])
    w = np.array([weight(d) for _, d, _ in rows])
    fold = np.array([(seed-TRAIN) % 5 for seed, _, _ in rows])
    if x.shape != (len(rows), 30) or set(fold) != set(range(5)):
        raise ValueError('Incomplete training state')
    validation = []
    for alpha in (1, 4, 16, 64, 256, 1024):
        action = np.zeros(len(x), dtype=bool)
        for k in range(5):
            use = fold != k
            params = ridge(x[use], y[use], w[use], alpha)
            action[~use] = (x[~use] @ params) > 0
        validation.append(dict(penalty=alpha, presses=int(action.sum()),
                               gain=round(float(y[action].sum()), 6),
                               weightedGain=round(float(w[action] @ y[action]), 6)))
    penalty = max(validation, key=lambda v: (v['weightedGain'], v['penalty']))['penalty']
    params = ridge(x, y, w, penalty)
    model = dict(weights=params.tolist())
    training = dict(firstSeed=TRAIN, seeds=LEARN, decisions=len(x), features=x.shape[1],
                    low=sum(d['low'] for _, d, _ in rows),
                    retreat=sum(d['retreat'] for _, d, _ in rows),
                    both=sum(d['low'] and d['retreat'] for _, d, _ in rows),
                    south=sum(d['south'] for _, d, _ in rows),
                    alwaysPressWeightedGain=round(float(w @ y), 6),
                    penalty=penalty, validation=validation)
    save(root/'release-training.json', training)
    save(root/'release-model.json', model)
    print(training, flush=True)
    return model


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--mode', choices=('smoke', 'train', 'fit', 'test', 'all'), default='all')
    args = parser.parse_args()
    out = args.root.resolve()
    if args.mode in ('all', 'smoke', 'train'):
        out.mkdir(mode=0o700)
    if args.mode == 'smoke':
        smoke(out)
    if args.mode in ('all', 'train'):
        gather(out, args.jobs, True)
    if args.mode in ('all', 'train', 'fit'):
        fit(out)
    if args.mode in ('all', 'test'):
        gather(out, args.jobs, False)

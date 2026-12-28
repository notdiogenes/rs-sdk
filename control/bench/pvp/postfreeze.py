"""Learn footwork from paired post-Entangle returns in the safety 50 escape fixture."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np

from intercept import HERE, load, save, score
from matched import COUNT, MODELS, NETWORKS, episodes, starts, trial
from matched_report import first_difference, groups, read_group, same_fight
from queue_study import BATCH, schedule as timing

TRAIN, TEST = 86600000, 86700000
OPTIONS = ('pressure', 'tight', 'step2', 'previous')
PANEL = (*MODELS[:-1], 'signal', 'previous', 'latest')
CONTROLS = ('pressure', 'omit')


def option_name(arm):
    # 'early' in MODELS is the pre-freeze pursuit checkpoint.
    return {'step2': 'early', 'previous': 'adaptive'}.get(arm, arm)


def schedule(m, arm, model=None):
    if arm == 'signal':
        return trial(m, 'latest')
    if arm in MODELS[:-1]:
        return trial(m, arm)
    if arm not in (*OPTIONS, 'latest', 'omit') or (arm == 'latest' and model is None):
        raise ValueError(arm)
    match = timing(m, 'retry')
    actor = match['mobile'][m['side']]
    if arm == 'omit':
        actor['freeze']['withhold'] = True
    else:
        option = model if arm == 'latest' else option_name(arm)
        actor['walkUnder'] = dict(actor['walkUnder'], differential=option)
    return match


def choice(row, side):
    return row['step'][side].get('differential')


def smoke(root):
    from queue_study import FIRST
    matches = list(starts(FIRST, 384))[:48]
    trials = [t for m in matches for t in (timing(m, 'retry'), schedule(m, 'previous'), schedule(m, 'omit'))]
    stream = episodes(root, trials, 1, size=len(trials), networks=NETWORKS)
    offers = 0
    for m in matches:
        a, b, c = (next(stream)[1] for _ in range(3))
        if not same_fight(a, b):
            raise ValueError('Recovery changed')
        check_omit(b, c, m['side'])
        offers += int(bool(choice(b, m['side'])))
    print(len(matches), 'matched recovery fights,', offers, 'eligible impacts', flush=True)


def check_omit(ref, row, side):
    t = ref['freezeLog'].get('tick')
    if row['freezeLog'].get('tick') != t or row['stats'][side]['casts']:
        raise ValueError('Withheld decision changed')
    if t is None:
        if not same_fight(ref, row):
            raise ValueError('Changed when no cast')
    elif (first_difference(ref, row, side) != t or ref['audit']['prefix'] != row['audit']['prefix']
          or row['audit']['frames'][:t+1] != ref['audit']['frames'][:t+1]):
        raise ValueError('Wrong no-cast branch')


def collect(root, stage, matches, indices, arms, jobs, model=None):
    work = [(i, arm) for i in indices for arm in arms]
    offered = []
    for start in range(0, len(work), BATCH):
        chunk = work[start:start+BATCH]
        trials = [schedule(matches[i], a, model) for i, a in chunk]
        stream = episodes(root, trials, min(len(chunk), jobs), size=BATCH, networks=NETWORKS)
        with gzip.open(root/f'{stage}-{start:05}.jsonl.gz', 'xt', compresslevel=1) as f:
            for (i, arm), (m, row) in zip(chunk, stream, strict=True):
                if arm == 'previous' and row['stats'][m['side']]['impacts']:
                    offered.append(i)
                f.write(json.dumps([i, arm, row], separators=(',', ':'))+'\n')
        print(stage, start+len(chunk), 'of', len(work), 'completed,', len(offered), 'impacts', flush=True)
    return offered


def gather(root, jobs, training):
    matches = list(starts(TRAIN if training else TEST, COUNT))
    model = None if training else load(root/'postfreeze-model.json')
    if training:
        ids = collect(root, 'train', matches, range(len(matches)), ('previous',), jobs)
        collect(root, 'fork', matches, ids, OPTIONS[:-1], jobs)
    else:
        ids = collect(root, 'test', matches, range(len(matches)), PANEL, jobs, model)
        collect(root, 'control', matches, ids, CONTROLS, jobs)


def check_impact(ref, row, side):
    """Visible impact opens the gate. Nothing may diverge earlier."""
    a, b = ref['audit'], row['audit']
    x, y = choice(ref, side), choice(row, side)
    if not x:
        if y or not same_fight(ref, row):
            raise ValueError('Changed without eligible freeze')
        return
    t = x['tick']
    if (not y or y['features'] != x['features'] or y['tick'] != t or not a['window'] or not b['window']
            or a['window'][0][0] != t or a['window'][0] != b['window'][0]
            or a['frames'][:t+1] != b['frames'][:t+1] or a['commands'][:t] != b['commands'][:t]
            or ref['freezeLog'].get('queue') != row['freezeLog'].get('queue')):
        raise ValueError('Different state at impact')
    first_difference(ref, row, side)


def reward(m, row):
    r = score(m, row)
    return r['damage'] - r['taken']


def samples(root):
    base, forks = groups(root, 'train'), groups(root, 'fork')
    for i, m in enumerate(starts(TRAIN, COUNT)):
        ref = read_group(base, ('previous',), i, m)['previous']
        side = m['side']
        if ref['stats'][side]['impacts']:
            cases = read_group(forks, OPTIONS[:-1], i, m)
            cases['previous'] = ref
            for arm, row in cases.items():
                check_impact(ref, row, side)
                d = choice(row, side)
                if d and d['option'] != option_name(arm):
                    raise ValueError('Wrong training option')
            yield m['seed'], choice(ref, side), [reward(m, cases[a]) for a in OPTIONS]
    if next(base, None) or next(forks, None):
        raise ValueError('Extra training rows')


def weights(x, returns, alpha):
    """Ridge on paired gains over pressure. Intercept is unpenalized."""
    penalty = alpha * np.eye(x.shape[1])
    penalty[0, 0] = 0
    gains = returns[:, 1:] - returns[:, :1]
    return np.linalg.solve(x.T @ x + penalty, x.T @ gains).T


def choose(x, w):
    return np.argmax(np.column_stack((np.zeros(len(x)), x @ w.T)), axis=1)


def fit(root):
    train = list(samples(root))
    eligible = [(seed, d['features'], r) for seed, d, r in train if d]
    seed, x, y = map(np.asarray, zip(*eligible, strict=True))
    # Select regularization on held-out training seeds. Keep both seats
    # together. Every action has a directly simulated return for each row.
    folds = (seed - TRAIN) % 5
    cv = []
    for alpha in (4, 16, 64, 256, 1024):
        actions = np.empty(len(x), dtype=int)
        for k in range(5):
            use = folds != k
            actions[~use] = choose(x[~use], weights(x[use], y[use], alpha))
        cv.append(dict(alpha=alpha, net=int(y[np.arange(len(y)), actions].sum()),
                       actions=dict(Counter(OPTIONS[i] for i in actions))))
    alpha = max(cv, key=lambda v: (v['net'], v['alpha']))['alpha']
    w = weights(x, y, alpha)
    model = dict(weights=w.tolist())
    training = dict(firstSeed=TRAIN, seeds=COUNT, impacts=len(train), decisions=len(x),
                    policies=list(OPTIONS), net=dict(zip(OPTIONS, y.sum(axis=0).tolist(), strict=True)),
                    crossValidation=cv, alpha=alpha)
    save(root/'postfreeze-training.json', training)
    save(root/'postfreeze-model.json', model)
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

"""Train the step-out lead once per freeze using matched, one-attack excursions."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

from matched_report import first_difference, groups, read_group, same_fight
from release_rl import (HERE, NETWORKS, PANEL as OLD, collect as parent_runs, episodes, load, save,
                        schedule as inherited, starts, value)

PREVIOUS = load(HERE/'release-model.json')
PANEL = (*OLD[:-2], 'postfreeze', 'previous', 'latest')
LEADS = (1, 2, 0)
TIMINGS = tuple('lead'+str(i) for i in LEADS)
CASES = {'parent': (87100000, 2304), 'bound': (87200000, 768),
         'test': (87500000, 1536), 'retreat': (87600000, 768)}
BATCH = 1536


def matches(stage):
    for m in starts(*CASES[stage]):
        if stage in ('bound', 'retreat'):
            enemy = 1-m['side']
            plans = m['mobile'].copy()
            plans[enemy] = dict(plans[enemy], retreatOnBind=True)
            m = dict(m, mobile=plans)
        yield m


def schedule(m, arm, model=None):
    if arm == 'previous':
        return inherited(m, 'latest', PREVIOUS)
    if arm == 'postfreeze':
        return inherited(m, 'previous')
    if arm in (*OLD[:-2], 'press'):
        return inherited(m, arm)
    if arm not in TIMINGS and (arm != 'latest' or model is None):
        raise ValueError(arm)
    match = inherited(m, 'previous')
    walk = match['mobile'][m['side']]['walkUnder']
    del walk['release']
    walk['strike'] = model if arm == 'latest' else LEADS[TIMINGS.index(arm)]
    return match


def decision(r, side):
    return r['step'][side].get('strike')


def collect(root, stage, ms, ids, arms, jobs, model=None):
    cases = [(i, a) for i in ids for a in arms]
    for start in range(0, len(cases), BATCH):
        part = cases[start:start+BATCH]
        work = [schedule(ms[i], a, model) for i, a in part]
        stream = episodes(root, work, min(len(work), jobs), size=BATCH, networks=NETWORKS)
        with gzip.open(root/f'{stage}-{start:05}.jsonl.gz', 'xt', compresslevel=1) as f:
            for (i, a), (m, r) in zip(part, stream, strict=True):
                f.write(json.dumps([i, a, r], separators=(',', ':'))+'\n')
        print(stage, start+len(part), 'of', len(cases), flush=True)


def impact_ids(root, stage, ms):
    stream = groups(root, stage)
    ids = []
    for i, m in enumerate(ms):
        rows = read_group(stream, PANEL if stage == 'test' else ('latest',), i, m)
        if rows['latest']['audit']['window']:
            ids.append(i)
    if next(stream, None):
        raise ValueError('Unexpected starts')
    return ids


def check(ref, row, side):
    check_prefix(ref, row, side, decision(row, side))


def check_prefix(ref, row, side, d):
    if not d:
        if not same_fight(ref, row):
            raise ValueError('Changed without reaching cover')
        return
    t = d['tick']
    a, b = ref['audit'], row['audit']
    if (a['frames'][t][2] != 0 or a['frames'][:t+1] != b['frames'][:t+1]
            or a['commands'][:t] != b['commands'][:t] or not a['window']
            or ref['freezeLog'].get('queue') != row['freezeLog'].get('queue')):
        raise ValueError('Mismatched first cover')
    diff = first_difference(ref, row, side)
    if diff is not None and diff < t:
        raise ValueError('Early divergence')


def confirmed(r, side, t):
    other = 1-side
    order = r['step'][other].get('retreatTick')
    if order is None or order > t:
        return False
    if 'walk' not in (r['audit']['commands'][order][other] or {}):
        raise ValueError('Unconfirmed retreat')
    return True


def verify_arms(ref, rows, side):
    first = decision(rows[TIMINGS[0]], side)
    for a, lead in zip(TIMINGS, LEADS, strict=True):
        row = rows[a]
        check(ref, row, side)
        d = decision(row, side)
        if first is None and d is None:
            continue
        # The stop tick and trips occur after the choice and depend on the timing.
        if (not first or not d or d['lead'] != lead
                or any(d[k] != first[k] for k in ('tick', 'features', 'hp'))):
            raise ValueError('Inconsistent decision state')
        if confirmed(row, side, d['tick']) != confirmed(ref, side, d['tick']):
            raise ValueError('Order changed before step-out')
    return first


def samples(root, stage):
    stream = groups(root, stage)
    forced = groups(root, stage+'trips')
    for i, m in enumerate(matches(stage)):
        ref = read_group(stream, ('latest',), i, m)['latest']
        if not ref['audit']['window']:
            continue
        rows = read_group(forced, TIMINGS, i, m)
        s = m['side']
        d = verify_arms(ref, rows, s)
        if d:
            t = d['tick']
            actions = [value(rows[a], s, t)-value(ref, s, t) for a in TIMINGS]
            yield m['seed'], d, actions, confirmed(ref, s, t)
    if next(stream, None) or next(forced, None):
        raise ValueError('Extra training rows')


def fit(rows):
    from release_rl import ridge
    seed, d, reward, _ = zip(*rows, strict=True)
    x = np.asarray([r['features'] for r in d], dtype=float)
    if x.shape != (len(rows), 19) or not np.isfinite(x).all():
        raise ValueError('Invalid training features')
    fold = np.asarray(seed) % 5
    if set(fold) != set(range(5)):
        raise ValueError('Missing training folds')
    y = np.asarray(reward)
    delta = y-y[:, :1]
    importance = np.ones(len(rows))
    results = []
    for penalty in (1, 4, 16, 64, 256, 1024):
        assignment = np.zeros(len(rows), dtype=int)
        for k in range(5):
            use = fold != k
            w = ridge(x[use], delta[use], importance[use], penalty)
            assignment[~use] = (x[~use] @ w).argmax(axis=1)
        gain = y[np.arange(len(rows)), assignment]
        results.append(dict(penalty=penalty, gain=round(float(gain.sum()), 6),
                            choices=np.bincount(assignment, minlength=3).tolist()))
    penalty = max(results, key=lambda v: (v['gain'], v['penalty']))['penalty']
    weights = ridge(x, delta, importance, penalty).T
    model = dict(weights=weights.tolist())
    return model, dict(leads=list(LEADS), penalty=penalty, validation=results,
                       fixedGain=y.sum(axis=0).round(6).tolist())


def train(root):
    rows = []
    counts = {}
    for stage in ('parent', 'bound'):
        data = list(samples(root, stage))
        counts[stage] = dict(first=CASES[stage][0], seeds=CASES[stage][1], choices=len(data),
                             orders=sum(v[3] for v in data), low=sum(v[1]['features'][1] for v in data))
        print(stage, counts[stage], flush=True)
        rows.extend(data)
    model, report = fit(rows)
    report['training'] = counts
    save(root/'strike-model.json', model)
    save(root/'strike-training.json', report)
    print(report, flush=True)


def evaluate(root, stage, jobs):
    model = load(root/'strike-model.json')
    ms = list(matches(stage))
    main = stage == 'test'
    collect(root, stage, ms, range(len(ms)), PANEL if main else ('latest',), jobs, model)
    ids = impact_ids(root, stage, ms)
    controls = ('press', *TIMINGS) if main else ('previous', 'postfreeze', 'press', *TIMINGS)
    collect(root, stage+'trips', ms, ids, controls, jobs)


def gather(root, jobs):
    root.mkdir(mode=0o700)
    for stage in ('parent', 'bound'):
        ms = list(matches(stage))
        # The old runner calls press-or-return "latest". Keep that on-disk
        # label only for these two parent files.
        parent_runs(root, stage, ms, range(len(ms)), ('latest',), jobs, PREVIOUS)
        collect(root, stage+'trips', ms, impact_ids(root, stage, ms), TIMINGS, jobs)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--mode', choices=('all', 'train', 'fit', 'test'), default='all')
    args = parser.parse_args()
    root = args.root.resolve()
    if args.mode in ('all', 'train'):
        gather(root, args.jobs)
    if args.mode in ('all', 'train', 'fit'):
        train(root)
    if args.mode in ('all', 'test'):
        evaluate(root, 'retreat', args.jobs)
        evaluate(root, 'test', args.jobs)

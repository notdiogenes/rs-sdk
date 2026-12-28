"""Match weapon and movement choices at first cover, then train a win-focused policy."""
import argparse
import gzip
import json
from collections import Counter
from pathlib import Path

import numpy as np

from matched_report import groups, read_group, same_fight
from release_rl import ridge
from strike_rl import (HERE, NETWORKS, PANEL as PRIOR, check_prefix, collect as parents,
                       confirmed, decision, episodes, load, save, schedule as old, starts)

PREVIOUS = load(HERE/'strike-model.json')
OPTIONS = ('reserve', 'flames', 'whip', 'darts', 'flamesOpen', 'whipOpen', 'dartsOpen')
OFFENSE = ('whip', 'feint', 'darts', 'flames', 'switch', 'counter')
STAGES = dict(learn=(88000000, 1536), flight=(88100000, 384), screen=(88200000, 384),
              validation=(88300000, 768), test=(88400000, 768), retreat=(88500000, 768),
              patient=(88600000, 384), confirm=(88700000, 768))
PANEL = (*PRIOR[:-2], 'release', 'previous', 'latest')


def matches(stage):
    for m in starts(*STAGES[stage]):
        if stage in ('flight', 'retreat', 'patient'):
            s = 1-m['side']
            ms = m['mobile'].copy()
            flag = 'confirmProtection' if stage == 'patient' else 'retreatOnBind'
            ms[s] = dict(ms[s], **{flag: True})
            m = dict(m, mobile=ms)
        yield m


def schedule(m, arm, model=None):
    if arm in PRIOR[:-2]:
        return old(m, arm)
    if arm == 'release':
        return old(m, 'previous')
    r = old(m, 'latest', PREVIOUS)
    actor = r['mobile'][m['side']]
    if arm == 'previous':
        return r
    if arm.startswith('pressure:') and arm[9:] in OFFENSE:
        actor['offense'] = arm[9:]
    elif arm in OPTIONS:
        actor['walkUnder']['cover'] = arm
    elif arm in ('latest', 'attack', 'combined', 'bait', 'baitOpen', 'learned', 'foil', 'foilOpen') and model:
        if arm in ('learned', 'foil', 'foilOpen'):
            actor['walkUnder']['cover'] = {'learned': model['cover'], 'foil': 'bait', 'foilOpen': 'baitOpen'}[arm]
        else:
            plan = model if arm == 'latest' else choice(model, arm)
            if plan['cover'] is not None:
                actor['walkUnder']['cover'] = plan['cover']
            if plan.get('offense'):
                actor['offense'] = plan['offense']
    else:
        raise ValueError(arm)
    return r


BATCH = 1536


def collect(root, stage, ms, ids, arms, jobs, model=None):
    cases = [(i, a) for i in ids for a in arms]
    for start in range(0, len(cases), BATCH):
        part = cases[start:start+BATCH]
        work = [schedule(ms[i], 'pressure:'+a if stage == 'screen' and a in OFFENSE else a, model)
                for i, a in part]
        stream = episodes(root, work, min(len(work), jobs), size=BATCH, networks=NETWORKS)
        with gzip.open(root/f'{stage}-{start:05}.jsonl.gz', 'xt', compresslevel=1) as f:
            for (i, a), (m, r) in zip(part, stream, strict=True):
                f.write(json.dumps([i, a, r], separators=(',', ':'))+'\n')
        print(stage, start+len(part), 'of', len(cases), flush=True)

def training(root, jobs):
    for stage in ('learn', 'flight'):
        ms = list(matches(stage))
        parents(root, stage, ms, range(len(ms)), ('latest',), jobs, PREVIOUS)


def screen(root, jobs):
    ms = list(matches('screen'))
    collect(root, 'screen', ms, range(len(ms)), ('previous', *OFFENSE), jobs)


def branches(root, stage, jobs):
    ms = list(matches(stage))
    stream = groups(root, stage)
    cases = []
    for i, m in enumerate(ms):
        r = read_group(stream, ('latest',), i, m)['latest']
        if decision(r, m['side']):
            cases.append(i)
    if next(stream, None):
        raise ValueError('Extra rows')
    print(stage, len(cases), 'decisions', flush=True)
    collect(root, stage+'cover', ms, cases, OPTIONS[1:], jobs)


def fight(row, side):
    rolls = [q for q in row['audit']['rolls'] if q['side'] == side and q['style'] != 'bind']
    return Counter(fights=1, wins=int(not row['dead'][side] and row['dead'][1-side]),
                   survived=int(not row['dead'][side]), ticks=row['ticks'],
                   impacts=int(bool(row['audit']['window'])), attacks=len(rolls),
                   protected=sum(r['protected'] for r in rolls),
                   dealt=sum(d for _, d in row['landed'][side]),
                   taken=sum(d for _, d in row['landed'][1-side]))


def summary(root, stage, arms):
    counts = {a: Counter() for a in arms}
    stream = groups(root, stage)
    for i, m in enumerate(matches(stage)):
        for a, row in read_group(stream, arms, i, m).items():
            counts[a].update(fight(row, m['side']))
    if next(stream, None):
        raise ValueError('Extra screen rows')
    return counts


def score(c):
    return c['wins']+.8*c['survived']


def winner(counts):
    # Prefer more wins. Break ties by survival, then the order of registration.
    return max(counts, key=lambda a: (counts[a]['wins'], counts[a]['survived']))


def verify(parent, rows, s):
    d = decision(parent, s)
    f = None
    if not d:
        raise ValueError('Style assigned without cover')
    for a in OPTIONS[1:]:
        r = rows[a]
        k = decision(r, s)
        check_prefix(parent, r, s, k)
        if not k or any(k[x] != d[x] for x in ('tick', 'features', 'hp', 'lead')):
            raise ValueError('Timing drift')
        v = r['step'][s]['cover']
        if f is None:
            f = v['features']
        if v != dict(option=a, features=f) or f[:19] != d['features']:
            raise ValueError('Style feature drift')
        if confirmed(r, s, d['tick']) != confirmed(parent, s, d['tick']):
            raise ValueError('Order drift')
    return f


def training_rows(root):
    for stage in ('learn', 'flight'):
        base, forced = groups(root, stage), groups(root, stage+'cover')
        for i, m in enumerate(matches(stage)):
            ref = read_group(base, ('latest',), i, m)['latest']
            s = m['side']
            d = decision(ref, s)
            if d:
                rows = read_group(forced, OPTIONS[1:], i, m)
                x = verify(ref, rows, s)
                rows['reserve'] = ref
                yield m['seed'], stage, x, [fight(rows[a], s) for a in OPTIONS], confirmed(ref, s, d['tick'])
        if next(base, None) or next(forced, None):
            raise ValueError('Extra training trajectories')


def fit(data):
    seeds, stages, features, outcomes, orders = zip(*data, strict=True)
    x = np.asarray(features, dtype=float)
    if x.shape != (len(data), 26) or not np.isfinite(x).all():
        raise ValueError('Incomplete state')
    folds = np.asarray(seeds) % 5
    if set(folds) != set(range(5)):
        raise ValueError('Insufficient folds')
    y = np.array([[score(c) for c in group] for group in outcomes])
    wins = np.array([[c['wins'] for c in group] for group in outcomes])
    delta = y-y[:, :1]
    weights = np.ones(len(data))
    rows = np.arange(len(data))
    results = []
    for penalty in (4, 16, 64, 256, 1024):
        choices = np.zeros(len(data), dtype=int)
        for k in range(5):
            use = folds != k
            w = ridge(x[use], delta[use], weights[use], penalty)
            choices[~use] = (x[~use] @ w).argmax(axis=1)
        results.append(dict(penalty=penalty, wins=int(wins[rows, choices].sum()),
                            score=round(float(y[rows, choices].sum()), 4),
                            choices=np.bincount(choices, minlength=len(OPTIONS)).tolist()))
    best = max(results, key=lambda d: (d['wins'], d['score'], d['penalty']))
    weights = ridge(x, delta, weights, best['penalty']).T
    return dict(weights=weights.tolist()), dict(examples=len(data), orders=sum(orders),
                                                counts=Counter(stages), folds=results,
                                                penalty=best['penalty'], fixedWins=wins.sum(axis=0).tolist())


def train(root):
    counts = summary(root, 'screen', ('previous', *OFFENSE))
    offense = winner(counts)
    model, metrics = fit(list(training_rows(root)))
    choice = dict(offense=offense if offense != 'previous' else None, cover=model)
    save(root/'style-fit.json', dict(screen=counts, fit=metrics))
    save(root/'style-model.json', choice)
    print(offense, metrics, flush=True)
    return choice


CANDIDATES = ('attack', 'combined', 'bait', 'baitOpen')
FROZEN = ('reserve', 'flames', 'whip', 'darts', 'flamesOpen', 'whipOpen', 'dartsOpen',
          'foil', 'foilOpen', 'learned')


def choice(model, arm):
    return dict(offense=model['offense'], cover={'attack': None, 'combined': model['cover'],
                                                 'bait': 'bait', 'baitOpen': 'baitOpen'}[arm])


def validate(root, jobs):
    ms = list(matches('validation'))
    model = load(root/'style-model.json')
    collect(root, 'validation', ms, range(len(ms)), ('attack',), jobs, model)
    stream = groups(root, 'validation')
    ids = []
    for i, m in enumerate(ms):
        r = read_group(stream, ('attack',), i, m)['attack']
        if decision(r, m['side']):
            ids.append(i)
    collect(root, 'valcover', ms, ids, CANDIDATES[1:], jobs, model)
    tally = {a: Counter() for a in CANDIDATES}
    base, variants = groups(root, 'validation'), groups(root, 'valcover')
    for i, m in enumerate(ms):
        ref = read_group(base, ('attack',), i, m)['attack']
        d = decision(ref, m['side'])
        rows = read_group(variants, CANDIDATES[1:], i, m) if d else {}
        for a in CANDIDATES:
            row = rows.get(a, ref)
            if d:
                check_prefix(ref, row, m['side'], d)
            tally[a].update(fight(row, m['side']))
    if next(base, None) or next(variants, None):
        raise ValueError('Unexpected validation fights')
    picked = winner(tally)
    save(root/'style-selection.json', dict(scores=tally, decisions=len(ids), selected=picked))
    save(root/'style-champion.json', choice(model, picked))
    print('Selected', picked, tally, flush=True)


# Each phase uses independent seeds. Only the ten real whole-fight
# policies enter the ordinary ranking. The controls start from the parent.
def evaluate(root, stage, jobs):
    model = load(root/'style-champion.json')
    original = load(root/'style-model.json')
    ms = list(matches(stage))
    arms = PANEL if stage == 'test' else ('previous', 'latest')
    collect(root, stage, ms, range(len(ms)), arms, jobs, model)
    if stage in ('patient', 'confirm'):
        return
    stream = groups(root, stage)
    ids = []
    for i, m in enumerate(ms):
        rows = read_group(stream, arms, i, m)
        if decision(rows['previous'], m['side']):
            ids.append(i)
    collect(root, stage+'cover', ms, ids, FROZEN[1:], jobs, original)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--mode', choices=('all', 'train', 'fit', 'evaluate'), default='all')
    args = parser.parse_args()
    root = args.root.resolve()
    if args.mode in ('all', 'train'):
        root.mkdir(mode=0o700)
        training(root, args.jobs)
        screen(root, args.jobs)
        for stage in ('flight', 'learn'):
            branches(root, stage, args.jobs)
    if args.mode != 'evaluate':
        train(root)
        if args.mode != 'fit':
            validate(root, args.jobs)
    if args.mode in ('all', 'evaluate'):
        for stage in ('patient', 'retreat', 'confirm', 'test'):
            evaluate(root, stage, args.jobs)

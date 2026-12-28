"""Train and evaluate return-to-cover timing on matched level 30 fights."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np

from field_rl import episodes
from mobile import SAFETY, outcome, utility
from pursuit_rl import HERE, SEEDS, change, games, key, save
from runner_normal import GENERAL, OBSERVE

STAGES = {'opening': (81100000, 144), 'league': (81200000, 192), 'test': (81300000, 384)}
DELAYS = (0, 1, 2, 3)
ARMS = ('tight', 'early')


def schedule(stage, peer=None):
    start, count = STAGES[stage]
    phase = 'test' if stage == 'test' else 'league'
    for m in games(phase, count, GENERAL):
        i = m['side']
        m = change(m, 'original', OBSERVE)
        if peer and m['rival'] == 'self':
            rival = m['mobile'][1-i]
            m['mobile'][1-i] = dict(rival, pursuit=dict(OBSERVE, safety=int(m['agents'][1-i])),
                                    walkUnder=dict(peer, safety=int(m['agents'][1-i])))
        yield dict(m, seed=start + m['seed']-SEEDS[phase])


def score(m, row):
    i = m['side']
    win, alive, _ = outcome(row, i)
    log = row['freezeLog'].get('pursuit')
    hit = row['stats'][i]['impacts']
    tick = log['tick'] if log else row['ticks'] if hit else None
    own, foe = row['landed'][::1-2*i]
    def window(events):
        return [d for t, d in events if tick is not None and tick < t <= tick+24]
    a, b = window(own), window(foe)
    return dict(wins=win, survived=alive, ticks=row['ticks'], impact=tick, end=row['outcome'],
                hits=len(own), received=len(foe), post=len(a), returns=len(b),
                damage=sum(a), taken=sum(b), log=log, walk=row['step'][i] if 'step' in row else None,
                delayed=row['step'][1-i]['blocked'] if 'step' in row else 0)


def collect(root, matches, jobs):
    for m, r in episodes(root, matches, jobs, size=864):
        yield score(m, r)


def controls(root, stage, jobs, peer=None):
    matches = list(schedule(stage, peer))
    rows = list(collect(root, matches, jobs))
    save(root/f'{stage}-controls.json', rows)
    print(stage, len(rows), 'controls', sum(r['impact'] is not None for r in rows),
          'impacts', sum(r['hits'] for r in rows), 'hits', flush=True)
    return matches, rows


def variant(m, delay, option):
    i = m['side']
    mobile = m['mobile'].copy()
    if option:
        mobile[i] = dict(mobile[i], walkUnder=dict(option, safety=m['safety']))
    mobile[1-i] = dict(mobile[1-i], reacquire=delay)
    return dict(m, mobile=mobile)


def eligible(r):
    return r['log'] and r['log']['distance'] == 1


def check_impact(a, b):
    # attacks is a post-intervention counter, not an initial feature.
    if not b['log'] or any(a['log'][k] != b['log'][k] for k in ('tick', 'distance', 'features')):
        raise ValueError('Mismatched state at impact')


def train_trials(root, stage, jobs, matches, base):
    index = [i for i, r in enumerate(base) if eligible(r)]
    trials = [variant(matches[i], d, dict(probe=a)) for i in index for d in DELAYS for a in ARMS]
    samples = []
    for m, r in zip(trials, collect(root, trials, jobs), strict=True):
        i = index[len(samples)//(len(ARMS)*len(DELAYS))]
        check_impact(base[i], r)
        samples.append(dict(index=i, delay=m['mobile'][1-m['side']]['reacquire'],
                            arm=m['mobile'][m['side']]['walkUnder']['probe'], result=r))
    (root/f'{stage}-trials.json').write_text(json.dumps(samples))
    print(stage, len(samples), 'trials', flush=True)
    return samples


def quick(r):
    return int(r['wins'] and r['impact'] is not None and r['ticks']-r['impact'] <= 30)


def reward(r, safety):
    # Give most weight to match outcomes. A marginal trade of one hit is
    # worth 0.04 wins and a KO within 30 ticks earns another 0.10.
    return (utility((r['wins'], r['survived'], 0), safety) + .10*quick(r)
            + .04*(r['post']-r['returns']))


def examples(matches, base, samples):
    groups = defaultdict(dict)
    for s in samples:
        groups[s['index']][s['arm'], s['delay']] = s['result']
    for i, rows in groups.items():
        safety = matches[i]['safety']
        # Average over delays BEFORE fitting. Assigned delay is never an input.
        target = [np.mean([reward(rows[a, d], safety)-reward(base[i], safety) for d in DELAYS])
                  for a in ARMS]
        yield base[i]['log']['features'], target


def fit(data):
    x, y = map(np.asarray, zip(*data, strict=True))
    penalty = np.eye(x.shape[1])*12
    penalty[0, 0] = 0
    weights = np.linalg.solve(x.T@x + penalty, x.T@y)
    return dict(weights=weights.T.tolist(), margin=0.)


def train(root, stage, jobs, peer=None):
    matches, rows = controls(root, stage, jobs, peer)
    trials = train_trials(root, stage, jobs, matches, rows)
    return list(examples(matches, rows, trials))


def load(path):
    return json.loads(path.read_text())


def evaluate(root, jobs, model, matches, base):
    # On non-adjacent or terminal frames the candidate cannot change its play.
    # Replay all eligible states against the same four opponent settings,
    # including the matched no-footwork control and a fixed timing diagnostic.
    options = dict(original=None, learned=model, tight=dict(probe='tight'))
    cases = [(i, d, a) for i, r in enumerate(base) if eligible(r) for d in DELAYS for a in options]
    trials = [variant(matches[i], d, options[a]) for i, d, a in cases]
    results = {}
    with (root/'branches.jsonl').open('x') as out:
        for case, r in zip(cases, collect(root, trials, jobs), strict=True):
            check_impact(base[case[0]], r)
            results[case] = r
            out.write(json.dumps([*case, r])+'\n')
    return results


def metrics(r):
    return Counter(fights=1, wins=r['wins'], survived=r['survived'], draws=int(r['end']=='draw'),
                   hits=r['hits'], received=r['received'], impacts=int(r['impact'] is not None),
                   converted=int(r['impact'] is not None and r['wins']), quick=quick(r), post=r['post'],
                   returns=r['returns'], damage=r['damage'], taken=r['taken'],
                   shared=(r['walk'] or {}).get('shared', 0), peeks=(r['walk'] or {}).get('peeks', 0),
                   used=int(bool((r['walk'] or {}).get('shared'))), delayed=r['delayed'])


ACTORS = ('original', 'learned', 'tight')


def summarize(pairs):
    cells = {a: Counter() for a in ACTORS}
    by_delay = {d: {a: Counter() for a in ACTORS} for d in DELAYS}
    clusters = defaultdict(Counter)
    contrast = defaultdict(Counter)
    for seed, d, rows in pairs:
        for name in ACTORS:
            s = metrics(rows[name])
            cells[name].update(s)
            by_delay[d][name].update(s)
        a, b = rows['learned'], rows['original']
        if d in (0, 3):
            sign = 1 if d else -1
            contrast[seed].update(fights=int(d == 3), impacts=int(d == 3 and a['impact'] is not None),
                                  wins=sign*a['wins'], survived=sign*a['survived'],
                                  converted=sign*int(a['impact'] is not None)*a['wins'],
                                  net=sign*(a['post']-a['returns']))
        if a['impact'] != b['impact']:
            raise ValueError('Impact time changed')
        if not a['walk'] or a['walk'].get('choice') == 'base':
            if metrics(a) != metrics(b):
                raise ValueError('Diverged without intervention')
        clusters[seed].update(fights=1, impacts=int(a['impact'] is not None),
                              wins=a['wins']-b['wins'], survived=a['survived']-b['survived'],
                              converted=int(a['impact'] is not None)*(a['wins']-b['wins']),
                              net=a['post']-a['returns']-b['post']+b['returns'])
    # Paired intervals resample seeds, retaining both seats and all delays.
    return dict(scores=cells, byDelay=by_delay, learnedMinusOriginal95=intervals(clusters),
                learnedThreeMinusZero95=intervals(contrast))


def intervals(clusters):
    cols = ['fights', 'impacts', 'wins', 'survived', 'converted', 'net']
    arr = np.asarray([[v[k] for k in cols] for v in clusters.values()])
    weights = np.random.default_rng(235).multinomial(len(arr), np.full(len(arr), 1/len(arr)), 5000)
    draws = weights@arr
    intervals = {}
    for j, k in enumerate(cols[2:], 2):
        den = int(j >= 4)
        factor = 1 if k == 'net' else 100
        values = factor*draws[:, j]/draws[:, den]
        intervals[k] = np.quantile(values, [.025, .975]).round(3).tolist()
    return intervals


def report(matches, base, branches):
    rows = []
    for i, (m, r) in enumerate(zip(matches, base, strict=True)):
        for d in DELAYS:
            actors = {a: branches[i, d, a] if eligible(r) else r for a in ACTORS}
            rows.append((m['context'], m['seed'], d, actors))
    if len(branches) != sum(bool(eligible(b)) for b in base)*len(DELAYS)*len(ACTORS):
        raise ValueError('Incomplete branches')
    panels = {}
    for dm in (False, True):
        for s in SAFETY:
            ctx = key(s, True, dm)
            group = [(seed, d, a) for k, seed, d, a in rows if k == ctx]
            if len(group) != STAGES['test'][1]*2*len(DELAYS):
                raise ValueError('Missing seat')
            panels[ctx] = summarize(group)
    return dict(firstSeed=STAGES['test'][0], seeds=STAGES['test'][1], controls=len(base),
                branches=len(branches), panels=panels, pooled=summarize([t[1:] for t in rows]))


def test_run(root, jobs, model):
    matches, base = controls(root, 'test', jobs, model)
    other = [i for i, r in enumerate(base) if not eligible(r) and r['impact'] is not None]
    audit = [variant(matches[i], max(DELAYS), model) for i in other]
    for i, r in zip(other, collect(root, audit, jobs), strict=True):
        if metrics(r) != metrics(base[i]):
            raise ValueError('Unexpected intervention outside adjacent decisions')
    branches = evaluate(root, jobs, model, matches, base)
    save(root/'walk-results.json', report(matches, base, branches))


def training_report(root):
    stages = {}
    for stage, filename in [('opening', 'gen1.json'), ('league', 'walk-model.json')]:
        base = load(root/f'{stage}-controls.json')
        trials = load(root/f'{stage}-trials.json')
        model = load(root/filename)
        cells = {a: Counter() for a in ('original', 'learned', *ARMS)}
        by_delay = {d: {a: Counter() for a in cells} for d in DELAYS}
        groups = defaultdict(dict)
        for t in trials:
            groups[t['index'], t['delay']][t['arm']] = t['result']
        for (i, d), rows in groups.items():
            rows['original'] = base[i]
            features = base[i]['log']['features']
            gains = [sum(f*w for f, w in zip(features, arm, strict=True)) for arm in model['weights']]
            choice = ARMS[np.argmax(gains)] if max(gains) > model['margin'] else 'original'
            rows['learned'] = rows[choice]
            for a, row in rows.items():
                cells[a].update(metrics(row))
                by_delay[d][a].update(metrics(row))
        stages[stage] = dict(controls=len(base), impacts=sum(r['impact'] is not None for r in base),
                             adjacent=len(groups)//len(DELAYS), trials=len(trials), scores=cells, byDelay=by_delay)
    return dict(stages=stages, firstModel=load(root/'gen1.json'))


def replay(root):
    from pursuit_rl import verify_ko
    model = load(HERE/'walk-model.json')
    matches = list(schedule('test', model))
    for i, d, ticks in ((411, 0, 159), (490, 3, 187)):
        verify_ko(root, f'walk-{i}-{d}', variant(matches[i], d, model), ticks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--replay', action='store_true', help='verify two saved-policy KOs against Lite')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root)
        return
    first = train(root, 'opening', args.jobs)
    peer = fit(first)
    save(root/'gen1.json', peer)
    second = train(root, 'league', args.jobs, peer)
    model = fit(first + second)
    save(root/'walk-model.json', model)
    save(root/'walk-training.json', training_report(root))
    test_run(root, args.jobs, model)


if __name__ == '__main__':
    main()

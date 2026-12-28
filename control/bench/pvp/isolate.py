"""Paired action-level ablation of the frozen level 30 opponent forecasts."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np

from field_rl import NETS, episodes
from opponent import ADAPTIVE, PEER, games
from walk_rl import HERE, load, metrics, save, schedule, score, variant

FOCUS = '50/1/0'
ARMS = ('style', 'eat', 'protect', 'freeze', 'dagger')
WITHOUT = tuple('omit_'+a for a in ARMS)
START = 84100000
CORE, EXTENDED = 120, 384
MODEL = load(HERE/'opponent-history.json')
NETWORKS = {**NETS, **{'profile'+s: dict(n, opponent=MODEL) for s, n in NETS.items()}}


def panel(stage):
    if stage == 'original':
        yield from (m for m in games('test') if m['context'] == FOCUS)
        return
    for m in schedule('test', PEER):
        n = m['seed'] - 81300000
        if n >= EXTENDED:
            break
        if (stage == 'focus') != (m['context'] == FOCUS):
            continue
        if stage == 'other' and n >= CORE:
            break
        delay = (n//8 + n%8) % 4
        yield dict(variant(m, delay, ADAPTIVE), seed=START+n)


def enabled(arm):
    if arm == 'adaptive':
        return []
    if arm == 'full':
        return list(ARMS)
    if arm == 'both':
        return ['style', 'protect']
    if arm == 'neither':
        return ['eat', 'freeze', 'dagger']
    if arm in ARMS:
        return [arm]
    if arm in WITHOUT:
        return [a for a in ARMS if arm != 'omit_'+a]
    raise ValueError(arm)


def setup(m, arm, alternatives=()):
    side = m['side']
    agents, plans = m['agents'].copy(), m['mobile'].copy()
    agents[side] = 'profile'+agents[side]
    plans[side] = dict(plans[side], interventions=enabled(arm))
    return dict(m, agents=agents, mobile=plans, recordOpponent=False,
                alternatives=[enabled(a) for a in alternatives])


def controls(root, stage, jobs):
    ms = list(panel(stage))
    remove = WITHOUT if stage != 'other' else ()
    trials = [setup(m, a, opts) for m in ms for a, opts in [('adaptive', ARMS), ('full', remove)]]
    results = []
    for m, row in episodes(root, trials, jobs, size=864, networks=NETWORKS):
        assert len(m['alternatives']) == len(row['differentAt'])
        results.append(dict(stats=dict(metrics(score(m, row))), changes=row['differentAt']))
    assert len(results) == 2*len(ms)
    save(root/f'{stage}-controls.json', results)
    print(stage, len(results), 'controls', sum(t >= 0 for r in results for t in r['changes']),
          'different actions', flush=True)
    return results


def cases(ms, rows):
    if len(rows) != 2*len(ms):
        raise ValueError('Missing reference')
    audited = Counter()
    for i, m in enumerate(ms):
        for j, name in enumerate(('adaptive', 'full')):
            alternatives = ARMS if j == 0 else (WITHOUT if m['context'] == FOCUS else ())
            ref = rows[2*i+j]
            for a, t in zip(alternatives, ref['changes'], strict=True):
                # Independently re-run unchanged paths on both sides as a check.
                key = (a, m['side'])
                if t < 0 and audited[key] >= 2:
                    continue
                if t < 0:
                    audited[key] += 1
                yield i, a, t, setup(m, a, [name])


def probe(root, stage, jobs, rows):
    ms = list(panel(stage))
    work = list(cases(ms, rows))
    print(stage, len(work), 'replays', flush=True)
    trials = [item[3] for item in work]
    with (root/f'{stage}-trials.jsonl').open('x') as out:
        for (i, a, t, _), (m, r) in zip(work, episodes(root, trials, jobs, size=864,
                                                       networks=NETWORKS), strict=True):
            if r['differentAt'] != [t]:
                raise ValueError(f'First divergence mismatch {i} {a}')
            data = dict(metrics(score(m, r)))
            if t < 0 and data != rows[2*i+int(a in WITHOUT)]['stats']:
                raise ValueError('Silent path changed')
            out.write(json.dumps([i, a, t, data, r['ticks']])+'\n')
    print(stage, 'verified', flush=True)


def read_panel(root, stage):
    ms = list(panel(stage))
    refs = load(root/f'{stage}-controls.json')
    with (root/f'{stage}-trials.jsonl').open() as f:
        raw = list(map(json.loads, f))
    trials = {}
    for (i, a, t, _), (idx, arm, at, stats, ticks) in zip(cases(ms, refs), raw, strict=True):
        if (i, a, t) != (idx, arm, at) or (i, a) in trials:
            raise ValueError('Mismatched replay')
        trials[i, a] = stats
    result = []
    for i, m in enumerate(ms):
        scores = {}
        for j, name in enumerate(('adaptive', 'full')):
            ref = refs[2*i+j]
            scores[name] = ref['stats']
            arms = ARMS if j == 0 else (WITHOUT if stage != 'other' else ())
            for a, t in zip(arms, ref['changes'], strict=True):
                other = ref['stats'] if t == -1 else trials[i, a]
                scores[a] = dict(other, changed=int(t >= 0))
        result.append((m, scores))
    return result, dict(controls=len(refs), replays=len(raw), unchangedChecks=sum(r[2] == -1 for r in raw))


def paired_interval(scores, baseline, weights):
    # One seed includes both seats, all choices and (for the core) all settings.
    a, b = weights @ scores, weights @ baseline
    bounds = {}
    for i, name in enumerate(['wins', 'survived', 'converted', 'quick'], 2):
        den = int(i >= 4)
        valid = (a[:, den] > 0) & (b[:, den] > 0)
        delta = a[valid, i]/a[valid, den]-b[valid, i]/b[valid, den]
        bounds[name] = np.quantile(100*delta, [.025, .975]).round(3).tolist()
    return bounds


def summarize(rows, focus=False):
    actors = ['adaptive', *ARMS, 'full', *((*WITHOUT, 'both', 'neither') if focus else ())]
    seeds = sorted({m['seed'] for m, _ in rows})
    n = len(seeds)
    index = {s: j for j, s in enumerate(seeds)}
    totals = {a: Counter() for a in actors}
    arr = {a: np.zeros((n, 6)) for a in actors}
    cols = ['fights', 'impacts', 'wins', 'survived', 'converted', 'quick']
    starts = set()
    for m, stats in rows:
        key = m['seed'], m['context'], m['side']
        if key in starts:
            raise ValueError('Repeated start')
        starts.add(key)
        for a in actors:
            totals[a].update(stats[a])
            arr[a][index[m['seed']]] += [stats[a][k] for k in cols]
    if any((s, ctx, 1-i) not in starts for s, ctx, i in starts):
        raise ValueError('Unpaired seats')
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 5000).astype(float)
    comparisons = {}
    for a in actors[1:]:
        base = 'full' if a in (*WITHOUT, 'neither') else 'adaptive'
        comparisons[a] = paired_interval(arr[a], arr[base], weights)
    return dict(firstSeed=seeds[0], seeds=n, scores=totals, paired95=comparisons)


def interaction(root, jobs):
    # Exploratory follow-up on the same starts, not a new validation panel.
    work = [(stage, i, arm, setup(m, arm)) for stage in ('original', 'focus')
            for i, m in enumerate(panel(stage)) for arm in ('both', 'neither')]
    rows = episodes(root, [w[3] for w in work], jobs, size=864, networks=NETWORKS)
    data = [[stage, i, a, dict(metrics(score(m, r)))]
            for (stage, i, a, _), (m, r) in zip(work, rows, strict=True)]
    save(root/'interaction.json', data)


def report(root):
    panels, audit = {}, {}
    for stage in ('original', 'focus', 'other'):
        panels[stage], audit[stage] = read_panel(root, stage)
    extra = load(root/'interaction.json')
    for stage, i, a, data in extra:
        cell = panels[stage][i][1]
        if a in cell:
            raise ValueError('Repeated combination')
        cell[a] = data
    original = summarize(panels['original'], True)
    prior = load(HERE/'opponent-results.json')['combat'][FOCUS]['scores']
    for arm, key in [('adaptive', 'adaptive'), ('full', 'forecast')]:
        if original['scores'][arm] != prior[key]:
            raise ValueError('Original regression not reproduced')
    fresh = panels['focus'] + panels['other']
    contexts = defaultdict(list)
    for m, r in fresh:
        contexts[m['context']].append((m, r))
    core = [row for row in fresh if row[0]['seed'] < START+CORE]
    if len(core) != 12*CORE or len(contexts) != 6:
        raise ValueError('Missing context')
    return dict(audit=audit, interactionTrials=len(extra), original=original, balanced=summarize(core),
                panels={ctx: summarize(rows, ctx == FOCUS) for ctx, rows in sorted(contexts.items())})


def replay(root):
    from pursuit_rl import verify_ko
    for stage, i, arm, ticks in [('focus', 3, 'style', 149), ('focus', 22, 'protect', 153),
                                 ('other', 47, 'eat', 124)]:
        m = setup(list(panel(stage))[i], arm)
        side = m['side']
        m['mobile'][side]['network'] = NETWORKS[m['agents'][side]]
        m['agents'][side] = None
        verify_ko(root, f'isolate-{arm}', m, ticks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--replay', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root)
        return
    for stage in ('original', 'focus', 'other'):
        probe(root, stage, args.jobs, controls(root, stage, args.jobs))
    interaction(root, args.jobs)
    save(root/'isolation.json', report(root))


if __name__ == '__main__':
    main()

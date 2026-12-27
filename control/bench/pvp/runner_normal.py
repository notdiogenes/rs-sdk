"""Independent level 30 test of the distant-only Entangle follow-up."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np

from pursuit_rl import HERE, SAFETY, SEEDS, change, collect, games, key, save

START = 80100000
COUNT = 1152
GENERAL = json.loads((HERE/'pursuit-model.json').read_text())
RUNNER = json.loads((HERE/'runner-model.json').read_text())
# Zero scores tie the zero margin, logging the impact without intervening.
OBSERVE = dict(weights=[[0.]*len(w) for w in RUNNER['weights']], margin=0.)


def schedule():
    for m in games('test', COUNT, GENERAL):
        yield dict(m, seed=START + m['seed'] - SEEDS['test'])


def run_controls(root, jobs):
    with (root/'control.jsonl').open('x') as f:
        controls = [change(m, 'selective', OBSERVE) for m in schedule()]
        for r in collect(root, controls, jobs):
            if r['log'] and r['log']['arm'] != 'base':
                raise ValueError('Intervention in control')
            f.write(json.dumps(r)+'\n')


def read(path):
    return list(map(json.loads, path.read_text().splitlines()))


def distant(r):
    return bool(r['log'] and r['log']['distance'] > 1)


def compare(root, jobs):
    controls = read(root/'control.jsonl')
    trials, index = [], []
    for i, (m, r) in enumerate(zip(schedule(), controls, strict=True)):
        if not r['log']:
            continue
        # Reuse the shared trajectory wherever the policy has no decision.
        # Until first visible impact none of the three policies can act differently.
        for label, model in [('general', GENERAL), ('specialist', RUNNER)]:
            if label == 'specialist' and not distant(r):
                continue
            trials.append(change(m, label, model))
            index.append((i, label))
    results = [dict(original=r, general=r, specialist=r) for r in controls]
    for (i, label), row in zip(index, collect(root, trials, jobs), strict=True):
        base = controls[i]
        if not row['log'] or any(row['log'][k] != base['log'][k] for k in ('tick', 'features', 'distance')):
            raise ValueError('Unmatched impact')
        if row['log']['arm'] == 'base' and row != base:
            raise ValueError('Diverged without intervention')
        results[i][label] = row
    with (root/'pairs.jsonl').open('x') as out:
        for m, group in zip(schedule(), results, strict=True):
            out.write(json.dumps(dict(seed=m['seed'], seat=m['side'], context=m['context'],
                                      rival=m['rival'], results=group))+'\n')
    print('Replayed', len(trials), 'branches', flush=True)


def metrics(r):
    log = r['log']
    return Counter(fights=1, wins=r['win'], survived=r['alive'], draws=int(r['end']=='draw'),
                   exits=int(r['end']=='exit'), casts=r['casts'], impacts=r['impact'],
                   converted=int(r['impact'] and r['win']),
                   quick=int(r['impact'] and r['win'] and (not log or r['ticks']-log['tick'] <= 30)),
                   distant=int(distant(r)), distantWins=int(distant(r) and r['win']),
                   distantSurvived=int(distant(r) and r['alive']),
                   distantQuick=int(distant(r) and r['win'] and r['ticks']-log['tick'] <= 30),
                   distantDraws=int(distant(r) and r['end']=='draw'),
                   selected=int(bool(log) and log['arm'] != 'base'))


def summarize(rows):
    totals = {name: Counter() for name in ('original', 'general', 'specialist')}
    per_seed = {}
    for row in rows:
        scores = row['results']
        if not distant(scores['original']) and scores['original'] != scores['specialist']:
            raise ValueError('Specialist outside its window')
        for name, r in scores.items():
            totals[name].update(metrics(r))
        a, b = scores['original'], scores['specialist']
        if a['impact'] != b['impact'] or distant(a) != distant(b):
            raise ValueError('Changed impact')
        cluster = per_seed.setdefault(row['seed'], Counter())
        cluster.update(opportunities=int(distant(a)), gain=b['win']-a['win'])
    # Pairs retain both seats, modes and safety settings if pooled.
    data = np.asarray([[c['opportunities'], c['gain']] for c in per_seed.values()])
    if data[:, 0].sum() == 0:
        return dict(scores=totals, distantGainPP=None)
    random = np.random.default_rng(235)
    samples = []
    for _ in range(100):
        n, delta = data[random.integers(0, len(data), (100, len(data)))].sum(axis=1).T
        samples.extend(100*delta[n>0]/n[n>0])
    return dict(scores=totals, distantGainPP=dict(
        estimate=round(float(100*data[:, 1].sum()/data[:, 0].sum()), 3),
        interval=np.quantile(samples, [.025, .975]).round(3).tolist(), draws=len(samples)))


def report(rows):
    for m, row in zip(schedule(), rows, strict=True):
        if (m['seed'], m['side'], m['context'], m['rival']) != (
                row['seed'], row['seat'], row['context'], row['rival']):
            raise ValueError('Assignment mismatch')
    panels = {}
    for dm in (False, True):
        for s in SAFETY:
            ctx = key(s, True, dm)
            panels[ctx] = summarize([r for r in rows if r['context'] == ctx])
    return dict(firstSeed=START, seeds=COUNT, matched=len(rows), panels=panels, pooled=summarize(rows))


def replay(root):
    from pursuit_rl import verify_ko
    fixtures = {80100245: ('100/1/0', 1, 'escape', 85), 80100415: ('50/1/1', 0, 'deathmatch', 161)}
    for m in schedule():
        if m['seed'] not in fixtures:
            continue
        ctx, side, case, ticks = fixtures[m['seed']]
        if m['context'] == ctx and m['side'] == side:
            verify_ko(root, case, change(m, 'specialist', RUNNER), ticks)
            del fixtures[m['seed']]
    assert not fixtures


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=4)
    parser.add_argument('--replay', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root)
        raise SystemExit
    run_controls(root, args.jobs)
    compare(root, args.jobs)
    save(root/'runner-normal.json', report(read(root/'pairs.jsonl')))

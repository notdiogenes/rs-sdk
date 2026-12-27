"""Level 30 retreat curriculum. Independent of the standard panel."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np

from pursuit_rl import FREEZE, HERE, SEEDS, change, collect, fit, games, probes, save, verify_ko


def runners(start, count, model):
    # Cast on visible separation with reduced HP. Feature 16 is range > 1.
    for m in games('league', count, model):
        if m['gear'][0]['deathmatch']:
            continue
        i = m['side']
        policies = m['mobile'].copy()
        p = policies[i]
        weights = [float(j == 16) for j in range(len(FREEZE['50']['weights']))]
        policies[i] = dict(p, freeze=dict(weights=weights, margin=.5, ceiling=65, deathmatch=False))
        rival = policies[1-i]
        threshold = (38, 50, 62)[(m['seed']//8) % 3]
        rows = [[burst, meal, threshold, strength] for burst, meal, _, strength in rival['tickRows']]
        policies[1-i] = dict(rival, tickRows=rows)
        yield dict(m, seed=start + (m['seed'] - SEEDS['league']), mobile=policies)


def train(root, jobs, model):
    matches = list(runners(79500000, 288, model))
    baseline = list(collect(root, matches, jobs))
    save(root/'runner-base.json', baseline)
    print('impacts', sum(r['impact'] for r in baseline), flush=True)
    examples = probes(root, 'runner', jobs, matches, baseline)
    moving = [r for r in examples if r['options'][0]['log']['distance'] > 1]
    print('distant impacts', len(moving), flush=True)
    return fit(moving)


def evaluate_runners(root, jobs, model, specialist):
    matches = list(runners(79600000, 192, model))
    tests = [trial for m in matches for trial in
             (m, change(m, 'general', model), change(m, 'specialist', specialist))]
    rows = list(collect(root, tests, jobs))
    save(root/'runner-test.json', rows)
    return summarize(matches, rows)


def summarize(matches, rows):
    counts = defaultdict(lambda: defaultdict(Counter))
    paired = defaultdict(Counter)
    if len(rows) != 3*len(matches):
        raise ValueError('Incomplete retreat evaluation')
    for i, m in enumerate(matches):
        group = rows[i*3:i*3+3]
        base, general, specialist = group
        if len({r['impact'] for r in group}) != 1:
            raise ValueError('Impact mismatch')
        if general['log'] != specialist['log'] and (
                not general['log'] or not specialist['log'] or
                general['log']['features'] != specialist['log']['features']):
            raise ValueError('Different initial observations')
        log = general['log']
        distant = log and log['distance'] > 1
        if distant:
            paired[m['seed']].update(n=1, wins=specialist['win']-base['win'],
                                     quick=int(specialist['win'] and specialist['ticks']-log['tick'] <= 30)
                                     - int(base['win'] and base['ticks']-log['tick'] <= 30))
        for name, r in zip(('base', 'general', 'specialist'), group, strict=True):
            if not log and (base['ticks'], base['end']) != (r['ticks'], r['end']):
                raise ValueError('Diverged before decision')
            for label in (['all', 'distant'] if distant else ['all']):
                counts[str(m['safety'])][label+'_'+name].update(
                    fights=1, wins=r['win'], survived=r['alive'], draws=int(r['end']=='draw'),
                    impacts=r['impact'], quick=int(bool(log) and r['win'] and r['ticks']-log['tick'] <= 30))
    # Resample all six seat/safety assignments for a seed as one cluster.
    seeds = sorted({m['seed'] for m in matches})
    indices = np.random.default_rng(235).integers(0, len(seeds), size=(10000, len(seeds)))
    denominator = np.array([paired[s]['n'] for s in seeds])
    deltas = {}
    for metric in ('wins', 'quick'):
        values = np.array([paired[s][metric] for s in seeds])
        bootstrap = values[indices].sum(axis=1)*100/denominator[indices].sum(axis=1)
        deltas[metric] = dict(points=round(float(values.sum())*100/denominator.sum(), 2),
                              interval=np.quantile(bootstrap, [.025, .975]).round(2).tolist())
    return dict(bySafety=counts, distantSpecialistMinusBase=deltas)


def report_runners(root, scores):
    baseline = json.loads((root/'runner-base.json').read_text())
    samples = json.loads((root/'runner-samples.json').read_text())
    impacts = sum(r['impact'] for r in baseline)
    return dict(trainSeed=79500000, testSeed=79600000, controls=len(baseline),
                probes=3*impacts, impacts=impacts, actionable=len(samples),
                distant=sum(r['options'][0]['log']['distance'] > 1 for r in samples),
                testFights=192*6*3, scores=scores)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=4)
    parser.add_argument('--replay', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    model = json.loads((HERE/'pursuit-model.json').read_text())
    if args.replay:
        m, = [m for m in runners(79600000, 46, model)
              if m['seed'] == 79600045 and m['side'] == 1 and m['safety'] == 50]
        specialist = json.loads((HERE/'runner-model.json').read_text())
        verify_ko(root, 'escape', change(m, 'specialist', specialist), 168)
        raise SystemExit
    specialist = train(root, args.jobs, model)
    save(root/'runner-model.json', specialist)
    counts = evaluate_runners(root, args.jobs, model, specialist)
    save(root/'runner-results.json', report_runners(root, counts))

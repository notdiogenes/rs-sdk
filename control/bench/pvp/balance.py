"""Refine safety 50 offline against arena policies and first-round challengers."""
import json
from pathlib import Path

from guard import incumbent
from league import POOL, SETS, schedule, scores, shared
from learn import simulate
from mobile import fit, tactic
from tempo import RIVALS, choose, compare

GROUPS = ('bis', 'random')
TRAIN = range(1060001, 1060061)
VALID = range(1070001, 1070033)
TEST = range(1080001, 1080097)
STARTS = [(32, 0, [14, 11], False), (45, 0, [14, 11], False),
          (35, 0, [14, 10], False), (38, 0, [14], False),
          (50, 0, [14, 10], False), (40, 18, [14, 11], False)]
RISKS = {'bis': [(19, 10), (21, 14), (23, 17), (25, 19), (28, 21)],
         'random': [(29, 23), (31, 26), (33, 29), (36, 30), (38, 32)]}


def first():
    return json.loads(Path(__file__).with_name('tempo-model.json').read_text())


def opponents():
    old, new = incumbent(), first()
    return {g: {**POOL, **{f'{label}{s}': source[g][s]['policy']
                           for label, source in [('arena', old), ('first', new)]
                           for s in ('0', '50')}} for g in SETS}


def run(path, seeds, plans, rivals, jobs, rotate=False):
    matches = list(schedule(seeds, {g: plans.get(g, {}) for g in SETS}, rivals, rotate))
    simulate(path, matches, jobs)
    return scores(path, matches)


def train(root, jobs):
    options = {g: {str(i): dict(plan, attackFirst=True) for i, plan in enumerate(
        tactic(*start, *risk) for start in STARTS for risk in RISKS[g])} for g in GROUPS}
    samples = run(root/'train', TRAIN, options, opponents(), jobs, True)
    tables = {g: fit(samples[g], 50, STARTS, RISKS[g])['table'] for g in GROUPS}
    (root/'values.json').write_text(json.dumps(tables, indent=2)+'\n')
    return tables


def validate(root, tables, jobs):
    old, model = incumbent(), first()
    plans = {g: {'50-current': old[g]['50']['policy'], '50-first': model[g]['50']['policy'],
                 **{f'50-start{i}': dict(item['plan'], attackFirst=True)
                    for i, item in enumerate(tables[g])}} for g in GROUPS}
    plans['random']['50-cautious'] = dict(plans['random']['50-first'],
                                          flee=33, close=29, ahead=[33, 29])
    rivals = opponents()
    data = run(root/'validation', VALID, plans, rivals, jobs)
    for g in GROUPS:
        model[g]['50'] = choose(50, plans[g], data[g], VALID, rivals[g])
        print(g, model[g]['50'], flush=True)
    with (root/'balance-model.json').open('x') as stream:
        stream.write(json.dumps(model, indent=2)+'\n')
    return model


def evaluate(root, model, jobs):
    old, initial = incumbent(), first()
    plans = {g: {'50-current': old[g]['50']['policy'], '50-first': initial[g]['50']['policy'],
                 '50-new': model[g]['50']['policy']} for g in GROUPS}
    data = run(root/'test', TEST, plans, shared(RIVALS), jobs)
    results = {}
    for g in GROUPS:
        result = compare(data, [g], 50, RIVALS, TEST)
        previous = {g: {'50-current': data[g]['50-first'], '50-new': data[g]['50-new']}}
        result['against_first'] = compare(previous, [g], 50, RIVALS, TEST)
        results[g] = result
        print(g, result, flush=True)
    (root/'balance-report.json').write_text(json.dumps(results, indent=2)+'\n')
    return results


def regression(root, model):
    """Replay the original random-gear death in both seats, outside selection."""
    candidates = {'random': {label: source['random']['50']['policy'] for label, source in
                             [('arena', incumbent()), ('first', first()), ('second', model)]}}
    rows = run(root/'regression', [1030001], candidates, shared({'pressure': POOL['pressure']}), 1)
    results = {name: {side: dict(win=win, survived=alive)
                      for (_, _, side), (win, alive, _) in bucket.items()}
               for name, bucket in rows['random'].items()}
    (root/'balance-regression.json').write_text(json.dumps(results, indent=2)+'\n')
    return results


def verify(root, model):
    from league import kits
    from mobile_compare import compare_mobile
    from run import run as replay
    for g, seed, candidate, rival, index in (
        ('bis', 1070019, first(), 'duelist', 5),
        ('random', 1030001, model, 'pressure', 0),
    ):
        paths = []
        plans = [candidate[g]['50']['policy'], POOL[rival]]
        for mode in ('full', 'arena', 'direct'):
            path = root/f'{g}-{mode}'
            replay(path, mode, seed, 1, 2, [50, 50], mobile=plans, gear=kits(g, seed, index))
            paths.append(path)
        print(g, compare_mobile(*paths), flush=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=6)
    parser.add_argument('--model', type=Path)
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    if args.verify and not args.model:
        parser.error('Verification requires --model')
    root = args.out.resolve()
    root.mkdir(mode=0o700)
    model = (json.loads(args.model.read_text()) if args.model
             else validate(root, train(root, args.jobs), args.jobs))
    if args.verify:
        verify(root, model)
        raise SystemExit
    evaluate(root, model, args.jobs)
    print(regression(root, model))

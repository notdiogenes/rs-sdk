"""Offline safety-100 challenger. Leave the arena's league model untouched."""
import json
from pathlib import Path

from league import POOL, SETS, constrained, counts, schedule, scores, shared
from learn import paired_interval, simulate
from mobile import ALL, SAFETY, baseline, fit, tactic

GROUPS = ('low', 'random')
TRAIN = range(910001, 910055)
VALID = range(920001, 920033)
TEST = range(930001, 930065)
OPEN = [(34, 0, [14, 10, 11], True), (45, 0, ALL, True),
        (58, 0, ALL, True), (74, 30, ALL, True), (65, 0, ALL, False)]
RISKS = {
    'low': [(24, 18), (29, 24), (34, 29), (43, 43)],
    'random': [(38, 29), (43, 37), (49, 43), (57, 57)],
}


def incumbent():
    return json.loads(Path(__file__).with_name('league-model.json').read_text())


def batch(out, seeds, choices, jobs, train=False):
    rivals = shared(POOL)
    if train:
        frozen = incumbent()
        rivals = {g: {**POOL, **{'self'+str(s): frozen[g][str(s)]['policy']
                                 for s in SAFETY}} for g in SETS}
    matches = list(schedule(seeds, {g: choices.get(g, {}) for g in SETS}, rivals, train))
    simulate(out, matches, jobs)
    return scores(out, matches)


def train(root, jobs):
    options = {g: {str(i): plan for i, plan in enumerate(
        tactic(*start, *risk) for start in OPEN for risk in RISKS[g])} for g in GROUPS}
    data = batch(root/'train', TRAIN, options, jobs, True)
    tables = {g: fit(data[g], 100, OPEN, RISKS[g], constrained) for g in GROUPS}
    (root/'values.json').write_text(json.dumps(tables, indent=2)+'\n')
    return tables


def choose(candidates, rows):
    if rows.keys() != candidates.keys() or any(
            not bucket or bucket.keys() != rows['incumbent'].keys() for bucket in rows.values()):
        raise ValueError('Incomplete validation pairs')
    results = {name: counts(bucket) for name, bucket in rows.items()}
    eligible = [name for name, result in results.items() if result['survived'] == result['fights']]
    if not eligible:
        raise ValueError('No death-free validation policy')
    winner = max(eligible, key=lambda n: (results[n]['wins'], n == 'incumbent'))
    return dict(generation=winner, validation=results, policy=candidates[winner])


def validate(root, tables, jobs):
    model = incumbent()
    options = {g: {'incumbent': model[g]['100']['policy'],
                   **{f'opening{i}': row['plan'] for i, row in enumerate(tables[g]['table'])}}
               for g in GROUPS}
    data = batch(root/'validation', VALID, options, jobs)
    for g in GROUPS:
        model[g]['100'] = choose(options[g], data[g])
        print(g, model[g]['100'], flush=True)
    with (root/'guard-model.json').open('x') as stream:
        stream.write(json.dumps(model, indent=2)+'\n')
    return model


def test_panel(model):
    old = incumbent()
    return {g: dict(incumbent=old[g]['100']['policy'], script=baseline(100),
                    challenger=model[g]['100']['policy']) for g in SETS}


def summary(data, groups, seeds, opponents):
    keys = {(seed, rival, side) for seed in seeds for rival in opponents for side in (0, 1)}
    plans = ('incumbent', 'script', 'challenger')
    rows = {}
    for plan in plans:
        rows[plan] = {}
        for g in groups:
            bucket = data[g][plan]
            if bucket.keys() != keys:
                raise ValueError('Incomplete paired test panel')
            rows[plan].update({(g, *k): v for k, v in bucket.items()})
    result = {k: counts(bucket) for k, bucket in rows.items()}
    for name in ('incumbent', 'script'):
        a, b = rows[name], rows['challenger']
        paired = result['vs_'+name] = {}
        for index, label in enumerate(('wins', 'survived')):
            by_seed = [sum(b[k][index]-a[k][index] for k in a if k[1] == seed)
                       / (len(groups)*len(opponents)) for seed in seeds]
            paired[label] = dict(delta=sum(by_seed)/(2*len(seeds)),
                                 interval=paired_interval(by_seed))
    return result


# Additional matchups never seen during fitting or selection.
STRESS = range(940001, 940065)
UNSEEN = {
    'late': tactic(19, 0, ALL, False, 0),
    'early': tactic(69, 0, [14, 10, 11], True, 0),
    'switch': tactic(42, 25, ALL, True, 0),
    'counter': tactic(31, 15, [10, 11, 14], False, 15, 4),
}


def stress(root, model, jobs):
    matches = list(schedule(STRESS, test_panel(model), shared(UNSEEN), False))
    simulate(root/'unseen', matches, jobs)
    return scores(root/'unseen', matches)


def report(data, seeds, opponents):
    return {key: summary(data, SETS if key == 'all' else [key], seeds, opponents)
            for key in (*SETS, 'all')}


def write_report(root, heldout, unseen, regression):
    result = dict(heldout=report(heldout, TEST, POOL),
                  unseen=report(unseen, STRESS, UNSEEN), regression=regression)
    (root/'guard-report.json').write_text(json.dumps(result, indent=2)+'\n')
    for key in ('heldout', 'unseen'):
        print(key, result[key]['all'])
    print('regression', regression['results'])


def main():
    import argparse
    from league import regression
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=6)
    parser.add_argument('--model', type=Path, help='Skip fitting and evaluate a frozen model')
    args = parser.parse_args()
    root, jobs = args.out.resolve(), args.jobs
    root.mkdir(mode=0o700)
    model = (json.loads(args.model.read_text()) if args.model
             else validate(root, train(root, jobs), jobs))
    heldout = batch(root/'heldout', TEST, test_panel(model), jobs)
    unseen = stress(root, model, jobs)
    write_report(root, heldout, unseen, regression(root, model, jobs))


if __name__ == '__main__':
    main()

"""Fit a steel response to an observed whip, then test the frozen branch."""
import json
from pathlib import Path

from guard import UNSEEN, report, summary
from league import POOL, SETS, constrained, schedule, scores, shared
from learn import simulate
from loadouts import LOW, BIS, mixed
from mobile import ALL, fit, tactic

TRAIN = range(960001, 960073)
VALID = range(970001, 970033)
TEST = range(980001, 980065)
FINAL = range(990001, 990049)
STARTS = [(45, 0, ALL, True), (65, 0, ALL, False), (74, 30, ALL, True)]
RISKS = [(43, 38), (50, 45), (57, 57)]
WHIP = BIS['worn']['3']


def fixtures(seeds, options, pool, rotate=False):
    plans = {g: options if g == 'low' else {} for g in SETS}
    for match in schedule(seeds, plans, shared(pool), rotate):
        # The same weapon may come with different armour.
        for name in ('bis', 'mixed'):
            gear = match['gear'].copy()
            opponent = BIS
            if name == 'mixed':
                opponent = mixed(100*match['seed'] + list(pool).index(match['rival']))
                opponent['worn']['3'] = WHIP
            gear[1-match['side']] = opponent
            yield dict(match, gear=gear, rival=name+'-'+match['rival'])


def batch(path, matches, jobs):
    rows = list(matches)
    simulate(path, rows, jobs)
    return scores(path, rows)['low']


def train(root, jobs):
    options = {str(i): plan for i, plan in enumerate(
        tactic(*start, *risk) for start in STARTS for risk in RISKS)}
    rows = batch(root/'train', fixtures(TRAIN, options, POOL, True), jobs)
    table = fit(rows, 100, STARTS, RISKS, constrained)
    (root/'values.json').write_text(json.dumps(table, indent=2)+'\n')
    return table


def challenger():
    return json.loads(Path(__file__).with_name('guard-model.json').read_text())


def validate(root, table, jobs):
    from guard import choose
    model = challenger()
    entry = model['low']['100']
    plans = {'incumbent': entry['policy'],
             **{f'opening{i}': item['plan'] for i, item in enumerate(table['table'])}}
    rows = batch(root/'validation', fixtures(VALID, plans, POOL), jobs)
    selection = choose(plans, rows)
    print(selection, flush=True)
    if selection['generation'] != 'incumbent':
        entry['policy']['openingAgainst'] = dict(weapon=WHIP, plan=selection['policy'])
    entry['response'] = selection
    with (root/'cover-model.json').open('x') as stream:
        stream.write(json.dumps(model, indent=2)+'\n')
    return model


def evaluate(root, model, jobs):
    from guard import test_panel
    from mismatch import evaluate as mismatch
    plans = test_panel(model)['low']
    rows = batch(root/'heldout', fixtures(TEST, plans, UNSEEN), jobs)
    result = {}
    for name in ('bis', 'mixed'):
        rivals = [name+'-'+r for r in UNSEEN]
        data = {plan: {k: row for k, row in v.items() if k[1] in rivals}
                for plan, v in rows.items()}
        result[name] = summary({'low': data}, ['low'], TEST, rivals)
        print(name, result[name], flush=True)
    result['regression'] = mismatch(root/'regression', model, jobs)
    result['final'] = final_panel(root, model, jobs)
    (root/'cover-report.json').write_text(json.dumps(result, indent=2)+'\n')
    print('regression', result['regression']['low'], flush=True)


def final_panel(root, model, jobs):
    from guard import test_panel
    pool = {**POOL, **UNSEEN}
    rows = list(schedule(FINAL, test_panel(model), shared(pool), False))
    simulate(root/'final', rows, jobs)
    return report(scores(root/'final', rows), FINAL, pool)


def verify(root, model):
    from mobile_compare import compare_mobile
    from run import run
    for side in (0, 1):
        seed = 821+side
        plans = [model['low']['100']['policy'], UNSEEN['switch']][::1-2*side]
        gear = [LOW, BIS][::1-2*side]
        paths = []
        for mode in ('full', 'arena', 'direct'):
            path = root/f'{side}-{mode}'
            run(path, mode, seed, 1, 2, [50, 50], mobile=plans, gear=gear)
            paths.append(path)
        print(side, compare_mobile(*paths), flush=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=4)
    parser.add_argument('--model', type=Path)
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    if args.verify and not args.model:
        parser.error('--verify needs a frozen --model')
    root = args.out.resolve()
    root.mkdir(mode=0o700)
    model = (json.loads(args.model.read_text()) if args.model
             else validate(root, train(root, args.jobs), args.jobs))
    if args.verify:
        verify(root, model)
    else:
        evaluate(root, model, args.jobs)

"""Offline melee control at safety 0 and 50 with paired loadout evaluation."""
import json
from pathlib import Path

from guard import UNSEEN, batch, incumbent
from league import POOL, SETS, counts, schedule, scores, shared
from learn import paired_interval, simulate
from mobile import fit, tactic, utility

TRAIN = range(1010001, 1010037)
VALID = range(1020001, 1020025)
TEST = range(1030001, 1030065)
SAFETIES = (0, 50)
# Eating HP, switch HP, prayers, walk forward, attack before prayers.
COMMON = [
    (34, 0, [14, 10, 11], True, False),
    (32, 0, [14, 10, 11], False, True),
    (45, 0, [14, 10], False, True),
    (32, 0, [14, 11], False, True),
    (38, 0, [14], False, True),
    (38, 20, [14, 10, 11], False, True),
    (50, 36, [14, 10, 11], False, False),
]
BIS_EXTRA = [
    (44, 35, [14, 10], True, False),
    (30, 0, [14, 10], False, True),
    (65, 0, [14, 10, 11], False, True),
    (44, 12, [14, 10], False, True),
    (44, 0, [14, 10, 11, 9], False, True),
]
RISKS = [(0, 0), (12, 4), (17, 6), (23, 15), (29, 23)]


def openings(group):
    return COMMON + (BIS_EXTRA if group == 'bis' else [])


def exploration(group):
    return {str(i*len(RISKS)+j): dict(tactic(*start[:4], *risk), attackFirst=start[4])
            for i, start in enumerate(openings(group)) for j, risk in enumerate(RISKS)}


def explore(root, jobs):
    return batch(root/'train', TRAIN, {g: exploration(g) for g in SETS}, jobs, train=True)


def learn(samples, group, safety):
    starts = openings(group)
    indices = (0, 1, 2) if safety == 0 else (2, 3, 4)
    options = [samples[str(i*len(RISKS)+j)] for i in range(len(starts)) for j in indices]
    result = fit({str(i): rows for i, rows in enumerate(options)}, safety,
                 [start[:4] for start in starts], [RISKS[j] for j in indices])
    for entry, start in zip(result['table'], starts):
        entry['plan']['attackFirst'] = start[4]
    return result['table']


def shortlist(root, samples):
    old = incumbent()
    tables = {}
    options = {}
    for g in SETS:
        tables[g], options[g] = {}, {}
        for s in SAFETIES:
            table = learn(samples[g], g, s)
            tables[g][s] = table
            options[g][f'{s}-current'] = old[g][str(s)]['policy']
            ranked = sorted(range(len(table)), key=lambda i: -table[i]['q'])
            for i in ranked[:5 if g == 'bis' else 3]:
                options[g][f'{s}-start{i}'] = table[i]['plan']
    (root/'values.json').write_text(json.dumps(tables, indent=2)+'\n')
    return options


def choose(safety, options, data, seeds=VALID, rivals=POOL):
    names = [name for name in options if name.startswith(f'{safety}-')]
    current = f'{safety}-current'
    expected = {(seed, name, side) for seed in seeds for name in rivals for side in (0, 1)}
    if any(data[n].keys() != expected for n in names):
        raise ValueError('Missing validation pairs')
    stats = {name: counts(data[name]) for name in names}
    eligible = [name for name in names if all(stats[name][key] >= stats[current][key]
                for key in ('wins', 'survived'))]
    def rank(name):
        record = stats[name]
        return utility((record['wins'], record['survived'], ''), safety), name == current
    best = max(eligible, key=rank)
    return dict(generation=best, validation=stats, policy=options[best])


def validate(root, options, jobs):
    scores_by_kit = batch(root/'validation', VALID, options, jobs)
    model = incumbent()
    for g in SETS:
        for s in SAFETIES:
            new = choose(s, options[g], scores_by_kit[g])
            model[g][str(s)] = new
            print(g, s, new, flush=True)
    with (root/'tempo-model.json').open('x') as stream:
        stream.write(json.dumps(model, indent=2)+'\n')
    return model


RIVALS = {**POOL, **UNSEEN}


def panel(model):
    old = incumbent()
    return {g: {f'{s}-{label}': source[g][str(s)]['policy']
                for s in SAFETIES for label, source in [('current', old), ('new', model)]}
            for g in SETS}


def compare(data, groups, safety, rivals, seeds=TEST):
    keys = {(seed, name, side) for seed in seeds for name in RIVALS for side in (0, 1)}
    samples = {}
    for label in ('current', 'new'):
        samples[label] = {}
        for g in groups:
            bucket = data[g][f'{safety}-{label}']
            if bucket.keys() != keys:
                raise ValueError('Incomplete test set')
            samples[label].update({(g, *k): row for k, row in bucket.items() if k[1] in rivals})
    result = {label: counts(rows) for label, rows in samples.items()}
    for i, metric in enumerate(('wins', 'survived')):
        # paired_interval expects the sum across the two seats per seed.
        totals = dict.fromkeys(seeds, 0)
        for key, row in samples['new'].items():
            totals[key[1]] += row[i]-samples['current'][key][i]
        deltas = [t/(len(groups)*len(rivals)) for t in totals.values()]
        result[metric] = dict(delta=sum(deltas)/(2*len(deltas)), interval=paired_interval(deltas))
    return result


def evaluate(root, model, jobs):
    matches = list(schedule(TEST, panel(model), shared(RIVALS), False))
    simulate(root/'test', matches, jobs)
    data = scores(root/'test', matches)
    report = {}
    for s in SAFETIES:
        results = {g: compare(data, [g], s, RIVALS) for g in SETS}
        results['all'] = compare(data, SETS, s, RIVALS)
        results['bis_unseen'] = compare(data, ['bis'], s, UNSEEN)
        report[s] = results
        print(s, results, flush=True)
    (root/'tempo-report.json').write_text(json.dumps(report, indent=2)+'\n')
    return report


DUELS = range(1040001, 1040129)
CONFIRM = range(1050001, 1050193)
BIS_DUELS = range(1090001, 1092049)


def confirm_bis(root, model, jobs):
    choices = panel(model)
    choices['low'] = {}
    choices['random'] = {}
    rows = list(schedule(CONFIRM, choices, shared(RIVALS), False))
    simulate(root/'confirm', rows, jobs)
    data = scores(root/'confirm', rows)
    results = {s: compare(data, ['bis'], s, RIVALS, CONFIRM) for s in SAFETIES}
    (root/'tempo-bis.json').write_text(json.dumps(results, indent=2)+'\n')
    return results


def head_to_head(root, model, jobs, bis_only=False):
    from learn import load
    from mobile import check_row, outcome
    old = incumbent()
    matches = []
    levels = (50,) if bis_only else SAFETIES
    groups = ('bis',) if bis_only else SETS
    seeds = BIS_DUELS if bis_only else DUELS
    output = root/('bis-duels' if bis_only else 'duels')
    for s in levels:
        options = {g: {str(s): model[g][str(s)]['policy']} if g in groups else {} for g in SETS}
        rivals = {g: {'current': old[g][str(s)]['policy']} for g in SETS}
        matches.extend(schedule(seeds, options, rivals, False))
    simulate(output, matches, jobs)
    results = {str(s): {g: {'new': {}, 'current': {}} for g in groups} for s in levels}
    for m, row in zip(matches, load(output, matches, mobile=True)):
        check_row(row)
        if m['gear'] != row['gear']:
            raise ValueError('Incorrect duel loadouts')
        side = m['side']
        for label, seat in [('new', side), ('current', 1-side)]:
            results[m['candidate']][m['group']][label][m['seed'], side] = outcome(row, seat)
    return {s: {g: {k: counts(rows) for k, rows in sides.items()}
                for g, sides in groups.items()} for s, groups in results.items()}


def verify(root, model):
    from league import kits
    from mobile_compare import compare_mobile
    from run import run
    old = incumbent()
    for i, g in enumerate(('bis', 'low', 'random')):
        for side, s in enumerate(SAFETIES):
            seed = 831+2*i+side
            step = 1-2*side
            plans = [model[g][str(s)]['policy'], old[g][str(s)]['policy']][::step]
            paths = []
            for mode in ('full', 'arena', 'direct'):
                path = root/f'{g}-{s}-{mode}'
                run(path, mode, seed, 1, 2, [s, s], mobile=plans, gear=kits(g, seed, 0)[::step])
                paths.append(path)
            print(g, s, compare_mobile(*paths), flush=True)


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=6)
    parser.add_argument('--model', type=Path, help='Use an already frozen model')
    parser.add_argument('--verify', action='store_true', help='Check both Lite clients against direct mode')
    args = parser.parse_args()
    if args.verify and not args.model:
        parser.error('Verification requires --model')
    root = args.out.resolve()
    root.mkdir(mode=0o700)
    if args.model:
        model = json.loads(args.model.read_text())
    else:
        options = shortlist(root, explore(root, args.jobs))
        model = validate(root, options, args.jobs)
    if args.verify:
        return verify(root, model)
    evaluate(root, model, args.jobs)
    confirm_bis(root, model, args.jobs)
    duels = head_to_head(root, model, args.jobs)
    duels['bis_confirmation'] = head_to_head(root, model, args.jobs, True)['50']['bis']
    (root/'tempo-duels.json').write_text(json.dumps(duels, indent=2)+'\n')


if __name__ == '__main__':
    main()

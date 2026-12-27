"""Local loadout-specific Monte Carlo control with a survival constraint."""
import json
from pathlib import Path
from statistics import fmean

from learn import load, paired_interval, simulate
from loadouts import BIS, LOW, mixed
from mobile import (ALL, OPENINGS, PROBE, RIVALS, SAFETY, baseline, check_row,
                    outcome, tactic, utility)
from run import run

SETS = ('low', 'bis', 'random')
POOL = {
    **RIVALS,
    'rush': tactic(20, 0, [], False, 0),
    'tank': tactic(62, 28, [14, 9, 10], True, 32, 24),
    'duelist': tactic(34, 46, [14, 10, 11, 9], False, 0),
}
TRAIN = range(810001, 810019)
SELF = range(820001, 820013)
VALID = range(830001, 830013)
TEST = range(840001, 840033)
STARTS = OPENINGS + [(65, 0, ALL, True)]
RETREATS = [(0, 0), (17, 6), (29, 23), (43, 43), (57, 57)]


def kits(group, seed, opponent):
    if group == 'low':
        return [LOW, LOW]
    if group == 'bis':
        return [BIS, BIS]
    if group == 'random':
        key = 100*seed + 2*opponent
        return [mixed(key), mixed(key+1)]
    raise ValueError(group)


def schedule(seeds, candidates, rivals, rotate):
    for index, seed in enumerate(seeds):
        for group in SETS:
            for i, (name, opponent) in enumerate(rivals[group].items()):
                if rotate and i != index % len(rivals[group]):
                    continue
                gear = kits(group, seed, i)
                for key, plan in candidates[group].items():
                    for side in (0, 1):
                        step = 1 if not side else -1
                        yield dict(seed=seed, side=side, group=group, candidate=key, rival=name,
                                   mobile=[plan, opponent][::step], gear=gear[::step])


def shared(pool):
    return {g: pool for g in SETS}


def explore(out, seeds, rivals, jobs):
    matches = list(schedule(seeds, shared(actions()), rivals, True))
    simulate(out, matches, jobs)
    return matches


def scores(out, matches):
    result = {g: {} for g in SETS}
    for m, row in zip(matches, load(out, matches, mobile=True)):
        check_row(row)
        if row['gear'] != m['gear']:
            raise ValueError('Wrong equipment')
        bucket = result[m['group']].setdefault(m['candidate'], {})
        key = m['seed'], m['rival'], m['side']
        if key in bucket:
            raise ValueError('Duplicate matchup')
        bucket[key] = outcome(row, m['side'])
    return result


def constrained(row, safety):
    # More than the number of paired training/validation fights per kit.
    return row[1]*1000 + row[0] if safety == 100 else utility(row, safety)


def train(out, matches):
    from mobile import fit
    tables = {}
    for group, samples in scores(out, matches).items():
        tables[group] = {}
        for safety, choices in [(0, (0, 1)), (50, (1, 2)), (100, (3, 4))]:
            restricted = [samples[str(i*len(RETREATS)+j)] for i in range(len(STARTS)) for j in choices]
            tables[group][str(safety)] = fit(
                {str(i): v for i, v in enumerate(restricted)}, safety, STARTS,
                [RETREATS[j] for j in choices], constrained)
    (out/'values.json').write_text(json.dumps(tables, indent=2)+'\n')
    return {g: {k: v['policy'] for k, v in table.items()} for g, table in tables.items()}


def actions():
    return {str(i): a for i, a in enumerate(tactic(*start, *risk)
                                            for start in STARTS for risk in RETREATS)}


def evaluate(out, seeds, candidates, jobs):
    matches = list(schedule(seeds, candidates, shared(POOL), False))
    simulate(out, matches, jobs)
    return scores(out, matches)


def counts(data):
    return dict(fights=len(data), wins=sum(x[0] for x in data.values()),
                survived=sum(x[1] for x in data.values()))


def select(root, first, second, jobs):
    candidates = {}
    for g in SETS:
        candidates[g] = {name+s: p for name, gen in [('varied', first), ('self', second)]
                         for s, p in gen[g].items()}
        candidates[g]['guard100'] = tactic(65, 0, ALL, True, 57)
    validation = evaluate(root/'validation', VALID, candidates, jobs)
    model = {}
    for g in SETS:
        model[g] = {}
        for s in SAFETY:
            names = ['varied', 'self'] + (['guard'] if s == 100 else [])
            rows = {name: validation[g][name+str(s)] for name in names}
            allowed = [n for n in names if s != 100 or all(r[1] for r in rows[n].values())]
            if not allowed:
                raise ValueError('No death-free validation policy for '+g)
            best = max(allowed, key=lambda n: fmean(constrained(r, s) for r in rows[n].values()))
            model[g][str(s)] = dict(generation=best, validation={n: counts(v) for n, v in rows.items()},
                                    policy=candidates[g][best+str(s)])
    with (root/'league-model.json').open('x') as f:
        f.write(json.dumps(model, indent=2)+'\n')
    return model


def panel(model):
    return {g: {**{'script'+str(s): baseline(s) for s in SAFETY},
                **{'learned'+s: m['policy'] for s, m in model[g].items()}} for g in SETS}


def regression(root, model, jobs):
    from mobile import stage, TEST as old_panel
    old = json.loads(Path(__file__).with_name('mobile-model.json').read_text())
    policies = dict(previous=old['100']['policy'], script=baseline(100),
                    current=model['random']['100']['policy'])
    samples = stage(root/'regression', old_panel, policies, RIVALS, jobs)
    failures = [k for k, v in samples['previous'].items() if not v[1]]
    return dict(results={k: counts(v) for k, v in samples.items()},
                prior_deaths=failures, recovered=sum(samples['current'][k][1] for k in failures))


def report(data):
    expected = {(seed, rival, side) for seed in TEST for rival in POOL for side in (0, 1)}
    results = {}
    for s in SAFETY:
        def samples(label, groups):
            rows = {}
            for g in groups:
                bucket = data[g][label+str(s)]
                if bucket.keys() != expected:
                    raise ValueError('Incomplete paired test set')
                rows.update({(g, *k): v for k, v in bucket.items()})
            return rows

        result = {}
        for group in (*SETS, 'all'):
            groups = SETS if group == 'all' else [group]
            a, b = (samples(label, groups) for label in ('script', 'learned'))
            result[group] = dict(script=counts(a), learned=counts(b))
            if group == 'all':
                for i, field in enumerate(('win', 'survival')):
                    deltas = [sum(b[k][i]-a[k][i] for k in a if k[1] == seed)
                              / (len(groups)*len(POOL)) for seed in TEST]
                    result[group][field] = dict(delta=fmean(deltas)/2,
                                                interval=paired_interval(deltas))
                result['opponents'] = {
                    rival: {name: counts({k: v for k, v in rows.items() if k[2] == rival})
                            for name, rows in [('script', a), ('learned', b)]}
                    for rival in POOL}
        results[str(s)] = result
    return results


def verify(root, model=None):
    from mobile_compare import compare_mobile
    for i, group in enumerate(SETS):
        seed = (811 if model else 801)+i
        gear = [mixed(seed), mixed(seed+1)] if group == 'random' else kits(group, seed, 0)
        plans = [model[group]['100']['policy'], POOL['duelist']] if model else PROBE
        paths = []
        for mode in ('full', 'arena', 'direct'):
            path = root/(group+'-'+mode)
            run(path, mode, seed, 1, 2, [50, 50], mobile=plans, gear=gear)
            paths.append(path)
        print(group, compare_mobile(*paths), flush=True)


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=6)
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--model', type=Path, help='Replay or evaluate an already frozen model')
    args = parser.parse_args()
    root = args.out.resolve()
    root.mkdir(mode=0o700)
    jobs = args.jobs
    model = json.loads(args.model.read_text()) if args.model else None
    if args.verify:
        return verify(root, model)
    if model is None:
        first = train(root/'varied', explore(root/'varied', TRAIN, shared(POOL), jobs))
        second = train(root/'self', explore(root/'self', SELF, first, jobs))
        model = select(root, first, second, jobs)
    reg = regression(root, model, jobs)
    data = evaluate(root/'heldout', TEST, panel(model), jobs)
    write_report(root, data, reg)


def write_report(root, data, reg):
    summary = dict(regression=reg, heldout=report(data))
    (root/'league-report.json').write_text(json.dumps(summary, indent=2)+'\n')
    for s, row in summary['heldout'].items():
        print(s, row['all'])
    print('Regression', reg['results'])


if __name__ == '__main__':
    main()

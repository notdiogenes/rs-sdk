"""Mobile Wilderness replay and local policy evaluation."""
import json
from pathlib import Path
from run import run


def tactic(eat, finish, prayers, advance, flee, close=None):
    return dict(eat=eat, finish=finish, prayers=prayers, advance=advance,
                flee=flee, close=flee if close is None else close)


PROBE = [tactic(62, 90, [14, 10, 11, 9], True, 50), tactic(38, 30, [10, 11], True, 0)]
ESCAPE = [tactic(35, 32, [10, 11], False, 0), tactic(75, 88, [14, 10, 11, 9], True, 78)]
DUEL = [tactic(28, 22, [14, 10, 11, 9], False, 0), tactic(45, 40, [14, 10, 11], False, 0)]

# All three have the same stats and inventory. Styles are fixed before training.
ALL = [14, 10, 11, 9]
RIVALS = {
    'pressure': tactic(27, 22, [10, 11], True, 0),
    'guard': tactic(53, 0, ALL, False, 25, 9),
    'finisher': tactic(39, 38, [14, 10, 11], True, 12, 0),
}
RISK = [(0, 0), (17, 6), (38, 19)]
OPENINGS = [
    (27, 0, ALL, False),
    (39, 24, ALL, True),
    (50, 36, [14, 10, 11], False),
    (34, 0, [14, 10, 11], True),
    (30, 22, [10, 11], False),
    (44, 35, [14, 10], True),
]
OPTIONS = [tactic(*start, *risk) for start in OPENINGS for risk in RISK]
SAFETY = (0, 50, 100)
TRAIN = range(310001, 310017)
SELF = range(310101, 310117)
VALID = range(410001, 410025)
TEST = range(510001, 510129)


def replay(out, mode, seed, plans):
    return run(out.resolve(), mode, seed, 1, 2, [50, 50], mobile=plans)


def baseline(safety):
    return tactic(18 + round(0.56*safety), 30, ALL, True, *RISK[safety//50])


def paired(seeds, candidates, rivals):
    for seed in seeds:
        for name, opponent in rivals.items():
            for key, plan in candidates.items():
                for side in (0, 1):
                    players = [plan, opponent]
                    if side:
                        players.reverse()
                    yield dict(seed=seed, side=side, candidate=key, rival=name, mobile=players)


def outcome(row, side):
    dead = row['dead']
    alive = not dead[side]
    return int(alive and dead[1-side]), int(alive), row['records'][side].get('branch', 'terminal')


def check_row(row, *, allow_timeout=False):
    end = [record['events'][-1] for record in row['records']]
    ko = any(row['dead'])
    kit = (row.get('gear') or [{}])[0]
    outside = min(frame[2] for frame in end) < 3520
    apart = max(abs(end[0][i] - end[1][i]) for i in (1, 2)) >= 12
    draw = kit.get('deep') and not kit.get('deathmatch') and apart and not outside
    timeout = allow_timeout and row['outcome'] == 'timeout' and row['ticks'] == 3000 and not (ko or outside or draw)
    if not (ko or timeout) and (kit.get('deathmatch') or not (outside or draw)):
        raise ValueError('No death or confirmed boundary crossing')
    if not timeout and row['outcome'] != ('ko' if ko else 'draw' if draw else 'exit'):
        raise ValueError('Bad terminal outcome')
    if [e[3] for e in end] != row['hp'] or any(e[0] != row['ticks'] for e in end):
        raise ValueError('Missing terminal observation')


def stage(out, seeds, candidates, rivals, jobs):
    from learn import simulate, load
    matches = list(paired(seeds, candidates, rivals))
    simulate(out, matches, jobs)
    rows = load(out, matches, mobile=True)
    scores = {}
    for m, row in zip(matches, rows):
        check_row(row)
        key = m['seed'], m['rival'], m['side']
        scores.setdefault(m['candidate'], {})[key] = outcome(row, m['side'])
    return scores


def utility(item, safety):
    # The relative value of survival rises from 0.05 to 1.55 wins.
    win, survive, _ = item
    return win + (0.05 + 1.5*safety/100)*survive


def fit(scores, safety, starts=OPENINGS, risks=RISK, reward=utility):
    """Back up the best retreat option per visible health state to each opening."""
    from statistics import fmean
    table = []
    for i, start in enumerate(starts):
        options = [scores[str(i*len(risks)+j)] for j in range(len(risks))]
        if any(option.keys() != options[0].keys() for option in options):
            raise ValueError('Unequal action samples')
        groups = dict(ahead=[], other=[], terminal=[])
        for key, (_, _, branch) in options[0].items():
            if any(option[key][2] != branch for option in options):
                raise ValueError('Future action influenced an earlier state')
            groups[branch].append(key)
        returns = []
        states = {}
        for branch, keys in groups.items():
            if branch == 'terminal':
                returns.extend(reward(options[0][k], safety) for k in keys)
                continue
            q = [fmean(reward(o[k], safety) for k in keys) for o in options] if keys else []
            best = max(range(len(q)), key=q.__getitem__) if q else 1
            returns.extend(reward(options[best][k], safety) for k in keys)
            states[branch] = dict(n=len(keys), q=q, choice=best)
        plan = tactic(*start, *risks[states['other']['choice']])
        plan['ahead'] = list(risks[states['ahead']['choice']])
        table.append(dict(q=fmean(returns), states=states, plan=plan))
    best = max(table, key=lambda entry: entry['q'])
    return dict(policy=best['plan'], table=table)


def generation(out, seeds, rivals, jobs):
    candidates = {str(i): p for i, p in enumerate(OPTIONS)}
    scores = stage(out, seeds, candidates, rivals, jobs)
    learned = {str(s): fit(scores, s) for s in SAFETY}
    (out / 'values.json').write_text(json.dumps(learned, indent=2) + '\n')
    return {s: data['policy'] for s, data in learned.items()}


def select(out, first, second, jobs):
    from statistics import fmean
    candidates = {name + str(s): pool[str(s)] for name, pool in
                  [('varied', first), ('self', second)] for s in SAFETY}
    validation = stage(out / 'validation', VALID, candidates, RIVALS, jobs)
    model = {}
    for s in SAFETY:
        returns = {g: fmean(utility(row, s) for row in validation[g+str(s)].values())
                   for g in ('varied', 'self')}
        generation = max(returns, key=returns.get)
        model[str(s)] = dict(generation=generation, validation=returns,
                             policy=candidates[generation+str(s)])
    with (out / 'mobile-model.json').open('x') as stream:
        json.dump(model, stream, indent=2)
        stream.write('\n')
    return model


def test_stage(out, jobs):
    model = json.loads((out / 'mobile-model.json').read_text())
    candidates = {f'script{s}': baseline(s) for s in SAFETY}
    candidates.update({f'learned{s}': model[str(s)]['policy'] for s in SAFETY})
    return stage(out / 'heldout', TEST, candidates, RIVALS, jobs)


def summarize(scores):
    def counts(rows):
        wins = sum(x[0] for x in rows)
        survived = sum(x[1] for x in rows)
        return dict(fights=len(rows), wins=wins, survived=survived,
                    win_rate=wins/len(rows), survival_rate=survived/len(rows))

    return dict(**counts(list(scores.values())),
                by_rival={name: counts([v for (_, rival, _), v in scores.items() if rival == name])
                          for name in RIVALS},
                by_side=[counts([v for (_, _, i), v in scores.items() if i == side]) for side in (0, 1)])


def report(scores):
    from learn import paired_interval
    results = {}
    for s in SAFETY:
        script, learned = scores[f'script{s}'], scores[f'learned{s}']
        expected = {(seed, rival, i) for seed in TEST for rival in RIVALS for i in (0, 1)}
        if script.keys() != expected or learned.keys() != expected:
            raise ValueError('Incomplete side swaps, rivals or seeds')
        result = dict(script=summarize(script), learned=summarize(learned))
        for j, field in enumerate(('win', 'survival')):
            # Pair the two sides, averaging over rivals before resampling seeds.
            deltas = [sum(learned[k][j] - script[k][j] for k in expected if k[0] == seed)
                      / len(RIVALS) for seed in TEST]
            result[field] = dict(delta=sum(deltas)/(2*len(TEST)), interval=paired_interval(deltas))
        results[str(s)] = result
    return results


def verify(out):
    from mobile_compare import compare_mobile
    checks = []
    for seed, plans in [(701, PROBE), (702, ESCAPE), (703, DUEL)]:
        paths = [out / f'{seed}-{mode}' for mode in ('full', 'arena', 'direct')]
        for path, mode in zip(paths, ('full', 'arena', 'direct')):
            replay(path, mode, seed, plans)
        checks.append(compare_mobile(*paths))
    if [c['outcome'] for c in checks] != ['exit', 'exit', 'ko']:
        raise ValueError('Expected both directions of retreat and a knockout')
    if not all(c['counts'].get('equip', 0) >= 2 for c in checks):
        raise ValueError('Missing switches')
    (out / 'verification.json').write_text(json.dumps(checks, indent=2) + '\n')
    return checks


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    parser.add_argument('--verify-only', action='store_true')
    parser.add_argument('--replay-model', type=Path, help='Run a frozen policy through both Lite worlds and direct')
    parser.add_argument('--safety', type=int, choices=SAFETY, default=0)
    parser.add_argument('--side', type=int, choices=(0, 1), default=0)
    parser.add_argument('--rival', choices=RIVALS, default='guard')
    parser.add_argument('--seed', type=int, default=710001)
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(mode=0o700)
    if args.replay_model:
        from mobile_compare import compare_mobile
        model = json.loads(args.replay_model.read_text())
        plans = [model[str(args.safety)]['policy'], RIVALS[args.rival]]
        if args.side:
            plans.reverse()
        for mode in ('direct', 'arena', 'full'):
            replay(out / mode, mode, args.seed, plans)
        print(compare_mobile(out / 'full', out / 'arena', out / 'direct'))
        return
    print(verify(out), flush=True)
    if args.verify_only:
        return
    first = generation(out / 'varied', TRAIN, RIVALS, args.jobs)
    second = generation(out / 'self', SELF, first, args.jobs)
    select(out, first, second, args.jobs)
    results = report(test_stage(out, args.jobs))
    (out / 'mobile-report.json').write_text(json.dumps(results, indent=2) + '\n')


if __name__ == '__main__':
    main()

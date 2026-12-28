"""Paired policy learning for early pursuit in level 30 escape fights."""
import argparse
from collections import Counter
from pathlib import Path

from confirm_escape import BATCH, paired
from isolate import EXTENDED, FOCUS, HERE, NETWORKS, START, episodes, load, metrics, panel, save, score, setup
from mobile import utility
from walk_rl import fit

TRAIN, TEST, RETEST = 86100000, 86200000, 86300000
LEARN, COUNT = 768, 1536
CONTROLS = ('adaptive', 'neither', 'full')
POLICIES = (*CONTROLS, 'latest')
RETEST_CONTROLS = (*CONTROLS, 'early')


def starts(first, count):
    if count % EXTENDED:
        raise ValueError('Incomplete block')
    for block in range(count//EXTENDED):
        for m in panel('focus'):
            yield dict(m, seed=first + block*EXTENDED + m['seed']-START)


def play(root, name, trials, jobs):
    results = []
    for start in range(0, len(trials), BATCH):
        group = trials[start:start+BATCH]
        records = []
        for (arm, m), (_, row) in zip(group, episodes(root, [m for _, m in group], jobs,
                                                     size=BATCH, networks=NETWORKS), strict=True):
            stats = score(m, row)
            i = m['side']
            records.append(dict(seed=m['seed'], side=i, arm=arm, rival=m['rival'],
                                ticks=row['ticks'], end=row['outcome'], counts=metrics(stats),
                                decision=(stats['walk'] or {}).get('intercept'),
                                retreat=row['step'][1-i].get('retreatTick')))
        save(root/f'{name}-{start:05}.json', records)
        results.extend(records)
        print(name, len(results), 'of', len(trials), flush=True)
    return results


def controls(root, jobs, early=None):
    first, arms = (TEST, CONTROLS) if early is None else (RETEST, RETEST_CONTROLS)
    return play(root, 'controls', [(a, with_policy(m, early) if a == 'early' else setup(m, a))
                                   for m in starts(first, COUNT) for a in arms], jobs)


def with_policy(m, plan):
    prepared = setup(m, 'adaptive')
    i = m['side']
    prepared['mobile'][i]['intercept'] = plan
    return prepared


def reward(r):
    s = r['counts']
    return utility((s['wins'], s['survived'], None), 50)


def learn(rows):
    examples = []
    decisions = Counter()
    for m in starts(TRAIN, LEARN):
        cases = [next(rows) for _ in range(3)]
        first = cases[0]['decision']
        for arm, r in zip(('base', 'bind', 'chase'), cases, strict=True):
            if (r['seed'], r['side'], r['arm']) != (m['seed'], m['side'], arm):
                raise ValueError('Unpaired training start')
            if r['decision'] != (dict(first, choice=arm) if first else None):
                raise ValueError('Inconsistent pre-action state')
            if not first and r['counts'] != cases[0]['counts']:
                raise ValueError('Changed fight without a decision')
        if first:
            decisions[m['rival']] += 1
            examples.append((first['features'], [reward(r)-reward(cases[0]) for r in cases[1:]]))
    if next(rows, None) is not None:
        raise ValueError('Extra training fights')
    return fit(examples), decisions


def train(root, jobs, signal=False):
    trials = [(a, with_policy(m, dict(probe=a, signal=signal))) for m in starts(TRAIN, LEARN)
              for a in ('base', 'bind', 'chase')]
    model, offered = learn(iter(play(root, 'train', trials, jobs)))
    if signal:
        model['signal'] = True
    save(root/'intercept-model.json', model)
    save(root/'offered.json', offered)
    print('Training decisions', offered, flush=True)
    return model


def evaluate(root, model, jobs):
    first = RETEST if model.get('signal') else TEST
    return play(root, 'test', [('latest', with_policy(m, model)) for m in starts(first, COUNT)], jobs)


def read(root, name, count):
    for start in range(0, count, BATCH):
        yield from load(root/f'{name}-{start:05}.json')


def check_action(model, decision):
    if not decision:
        return
    features = decision['features']
    if model.get('signal') and not features[4] and features[6] < 0.15:
        raise ValueError('Intervention without a retreat signal')
    gains = {'base': model['margin']}
    for choice, weights in zip(('bind', 'chase'), model['weights'], strict=True):
        gains[choice] = sum(x*w for x, w in zip(features, weights, strict=True))
    if decision['choice'] != max(gains, key=gains.get):
        raise ValueError('Controller diverged from fitted model')


def report(root, signal=False):
    first, arms = (RETEST, RETEST_CONTROLS) if signal else (TEST, CONTROLS)
    policies = (*arms, 'latest')
    model = load(root/'intercept-model.json')
    if model.get('signal', False) != signal:
        raise ValueError('Incorrect checkpoint')
    baseline = read(root, 'controls', COUNT*2*len(arms))
    latest = read(root, 'test', COUNT*2)
    rows, decisions = [], Counter()
    scores, rivals, delays = {}, {}, {}
    retreat_scores, triggers = {}, Counter()
    timing = {a: Counter() for a in policies if a in ('latest', 'early')}
    effects = {}
    seen = set()
    for m in starts(first, COUNT):
        group = [next(baseline) for _ in arms] + [next(latest)]
        delay = str(m['mobile'][1-m['side']]['reacquire'])
        for a, r in zip(policies, group, strict=True):
            key = (r['seed'], r['side'], r['arm'])
            if (key != (m['seed'], m['side'], a) or key in seen or r['rival'] != m['rival']
                    or m['context'] != FOCUS):
                raise ValueError('Invalid test pairing')
            seen.add(key)
            s = r['counts']
            if not (s['fights'] == 1 and 0 <= s['quick'] <= s['converted'] <= s['wins'] <= s['survived'] <= 1
                    and s['converted'] == s['wins']*s['impacts']):
                raise ValueError('Inconsistent outcome')
            for cell in (scores, rivals.setdefault(m['rival'], {}), delays.setdefault(delay, {})):
                cell.setdefault(a, Counter()).update(s)
            rows.append(r)
        original, candidate = group[0], group[-1]
        d = candidate['decision']
        check_action(model, d)
        choice = d['choice'] if d else 'none'
        decisions[choice] += 1
        if d:
            triggers['south' if d['features'][4] else 'stationaryOrOther'] += 1
        # Anchor retreat diagnostics to the control. The challenger can
        # change whether this command ever happens in its own trajectory.
        if original['retreat'] is not None:
            for r in group:
                retreat_scores.setdefault(r['arm'], Counter()).update(r['counts'])
        for r in group:
            if r['arm'] not in timing:
                continue
            action = r['decision']
            if not action or action['choice'] == 'base':
                if original['counts'] != r['counts'] or original['ticks'] != r['ticks']:
                    raise ValueError('Changed adaptive fight without intervention')
                continue
            if original['retreat'] is None:
                window = 'noRetreat'
            else:
                gap = original['retreat']-action['tick']
                window = 'early' if gap > 6 else 'withinSix' if gap >= 0 else 'late'
            timing[r['arm']][window] += 1
            if r['arm'] == 'latest':
                for key in (window, action['choice']):
                    cell = effects.setdefault(key, {})
                    for trial in group:
                        cell.setdefault(trial['arm'], Counter()).update(trial['counts'])
    if next(baseline, None) or next(latest, None) or len(seen) != COUNT*2*len(policies):
        raise ValueError('Incorrect panel size')
    values = {a: utility((s['wins'], s['survived'], None), 50)/s['fights'] for a, s in scores.items()}
    contrasts = paired(rows, policies=policies, count=COUNT, first=first, include_utility=True,
                       pairs=[('latest', a) for a in arms]+[('neither', 'adaptive'), ('full', 'adaptive')])
    features = [r['decision']['features'] for r in read(root, 'train', LEARN*6)
                if r['arm'] == 'base' and r['decision']]
    signals = dict(south=sum(int(x[4]) for x in features), separated=sum(int(x[5]) for x in features),
                   risk=sum(x[6] >= (0.15 if signal else 0.06) for x in features))
    return dict(context=FOCUS, trainFirst=TRAIN, trainSeeds=LEARN, trainRounds=LEARN*6,
                trainSignals=signals, trainDecisions=load(root/'offered.json'), firstSeed=first, seeds=COUNT, rounds=len(rows),
                scores=scores, utility=values, best=max(values, key=values.get), previous='early' if signal else 'neither',
                choices=decisions, adaptiveRetreat=retreat_scores, timing=timing,
                effects=effects, triggers=triggers, paired=contrasts, rivals=rivals, delays=delays)


def comparison(data):
    names = dict(neither='Style and protection off', full='All five forecasts',
                 adaptive='Adaptive walking', early='Early pursuit',
                 latest='Retreat signals' if 'early' in data['scores'] else 'Early pursuit')
    header = ['| Model | KO / freezes | KO rate | Win | Survival | Score |',
              '|---|---:|---:|---:|---:|---:|']
    roles = [('latest', 'latest'), (data['previous'], 'previous'), (data['best'], 'best overall')]
    order = dict.fromkeys([k for k, _ in roles]+list(data['scores']))
    for arm in order:
        x = data['scores'][arm]
        tags = [label for key, label in roles if key == arm]
        name = names[arm] + (' (' + ', '.join(tags) + ')' if tags else '')
        ko = f"{x['converted']/x['impacts']:.2%}" if x['impacts'] else '—'
        header.append(f"| {name} | {x['converted']} / {x['impacts']} | {ko} | "
                      f"{x['wins']/x['fights']:.2%} | {x['survived']/x['fights']:.2%} | {data['utility'][arm]:.4f} |")
    return '\n'.join(header)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, default=4, choices=range(1, 5))
    parser.add_argument('--replay', action='store_true')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    if args.replay:
        replay(root)
        return
    controls(root, args.jobs)
    model = train(root, args.jobs)
    evaluate(root, model, args.jobs)
    save(root/'intercept-results.json', report(root))

    # Retest on disjoint starts after moving the decision to the first
    # visible retreat signal. Both rounds learn only from TRAIN.
    follow = root/'signal'
    follow.mkdir(mode=0o700)
    updated = train(follow, args.jobs, signal=True)
    evaluate(follow, updated, args.jobs)
    controls(follow, args.jobs, early=model)
    result = report(follow, signal=True)
    save(follow/'intercept-results.json', result)
    print(comparison(result))


def replay(root):
    from mobile_compare import compare_arena
    from run import run
    cases = [
        (TEST, 'intercept', 524, 'chase', 65, 112, 'ko'),
        (TEST, 'intercept', 233, 'bind', 74, 119, 'ko'),
        (RETEST, 'intercept-signal', 733, 'chase', 98, 150, 'ko'),
        (RETEST, 'intercept-signal', 306, 'bind', 218, 245, 'draw'),
    ]
    for first, source, index, action, tick, length, end in cases:
        m = with_policy(list(starts(first, COUNT))[index], load(HERE/f'{source}-model.json'))
        side = m['side']
        plans = [dict(p, network=NETWORKS[k]) if k else p for p, k in zip(m['mobile'], m['agents'], strict=True)]
        paths = []
        for kind in ('arena', 'direct'):
            path = root/f'{source}-{action}-{kind}'
            run(path, kind, m['seed'], 1, 2, [50, 50], mobile=plans, gear=m['gear'])
            paths.append(path)
        result = compare_arena(*paths)
        row, = load(paths[1]/'result.json')['results']
        decision = row['step'][side]['intercept']
        if (decision['choice'] != action or decision['tick'] != tick or not row['stats'][side]['impacts']
                or row['dead'][side] or row['dead'][1-side] != (end == 'ko')
                or result['frames'] != length+1 or result['outcome'] != end):
            raise ValueError('Interception replay changed')
        print(source, action, result, flush=True)


if __name__ == '__main__':
    main()

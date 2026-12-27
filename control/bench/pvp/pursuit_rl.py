"""Paired contextual bandit for level 30 post-Entangle combat."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np

from arena import round_policy
from field_rl import BASE, LIVE, NETS, episodes, key, panel
from freeze_rl import FIELD, RIVALS
from loadouts import TRIBRID
from mobile import SAFETY, outcome, utility
from run import HERE

FREEZE = json.loads((HERE/'freeze-selective-model.json').read_text())
SEEDS = dict(explore=79100000, league=79200000, validation=79300000, test=79400000)
ARMS = ('dagger', 'darts', 'flames')


def plan(s, dm, follow=None, explore=False):
    timing = dict(FREEZE[str(s)], deathmatch=dm)
    if explore:
        timing = dict(deathmatch=dm, probe=dict(hp=45, skip=0))
    result = dict(BASE[s], freeze=timing)
    if follow is not None:
        result['pursuit'] = dict(follow, safety=s)
    return result


def games(phase, count, peer_model=None):
    scripts = panel(phase == 'test')
    for n in range(count):
        name = RIVALS[n % len(RIVALS)]
        peer = SAFETY[(n//len(RIVALS) + n % len(RIVALS)) % 3]
        for dm in (False, True):
            kit = dict(TRIBRID, deep=True, deathmatch=dm, field=True)
            agent = None
            if name in ('self', 'tactical'):
                agent = str(peer)
                rival = (plan(peer, dm, peer_model) if name == 'self' else
                         dict(BASE[peer], field=FIELD[key(peer, True, dm)]))
            else:
                rival = LIVE[str(peer)] if name == 'release' else scripts[name]
            for s in SAFETY:
                for side in (0, 1):
                    order = slice(None, None, 1-2*side)
                    base = plan(s, dm, explore=phase == 'explore')
                    yield dict(seed=SEEDS[phase]+n, safety=s, side=side, rival=name,
                               context=key(s, True, dm), agents=[str(s), agent][order],
                               gear=[kit, kit], candidate='selective',
                               mobile=[round_policy(p, dm) for p in (base, rival)][order])

def collect(root, matches, jobs):
    for m, row in episodes(root, matches, jobs, size=1152):
        i = m['side']
        win, alive, _ = outcome(row, i)
        yield dict(win=win, alive=alive, end=row['outcome'], ticks=row['ticks'],
                   impact=row['stats'][i]['impacts'], casts=row['stats'][i]['casts'],
                   log=row.get('freezeLog', {}).get('pursuit'))


def controls(root, phase, count, jobs, peer_model=None):
    matches = list(games(phase, count, peer_model))
    results = list(collect(root, matches, jobs))
    (root/f'{phase}-controls.json').write_text(json.dumps(results))
    print(phase, len(results), 'impacts', sum(r['impact'] for r in results), flush=True)
    return matches, results

def change(m, label, model=None):
    i = m['side']
    mobile, agents = m['mobile'].copy(), m['agents'].copy()
    if model is not None:
        mobile[i] = dict(mobile[i], pursuit=dict(model, safety=m['safety']))
    else:
        policy = BASE[m['safety']]
        if label == 'arena':
            agents[i] = None
            policy = LIVE[str(m['safety'])]
        mobile[i] = round_policy(policy, m['gear'][0]['deathmatch'])
    return dict(m, candidate=label, mobile=mobile, agents=agents)


def probes(root, stage, jobs, matches, controls):
    subset = [(m, r) for m, r in zip(matches, controls, strict=True) if r['impact']]
    trials = [change(m, a, dict(probe=a)) for m, _ in subset for a in ARMS]
    rows = list(collect(root, trials, jobs))
    samples = []
    for n, (m, base) in enumerate(subset):
        group = rows[n*len(ARMS):(n+1)*len(ARMS)]
        if not any(r['log'] for r in group):
            continue  # terminal frame
        x = group[0]['log']['features']
        for a, r in zip(ARMS, group, strict=True):
            if not r['impact'] or r['log']['features'] != x or r['log']['arm'] != a:
                raise ValueError('Mismatched impact')
        samples.append(dict(safety=m['safety'], seed=m['seed'], x=x, base=base, options=group))
    (root/f'{stage}-samples.json').write_text(json.dumps(samples))
    print(stage, len(samples), 'paired opportunities', flush=True)
    return samples

def fit(samples):
    # Terminal advantage over the matched selective-cast trajectory.
    def reward(r, s):
        return utility((r['win'], r['alive'], 0), s)
    x = np.array([r['x'] for r in samples])
    y = np.array([[reward(a, r['safety']) - reward(r['base'], r['safety'])
                   for a in r['options']] for r in samples])
    penalty = np.eye(x.shape[1])*16
    penalty[0, 0] = 0
    w = np.linalg.solve(x.T @ x + penalty, x.T @ y)
    return dict(weights=w.T.tolist(), margin=0.)


def train_stage(root, stage, count, jobs, previous=None):
    matches, rows = controls(root, stage, count, jobs, fit(previous) if previous else None)
    return probes(root, stage, jobs, matches, rows)

def validate(root, jobs, samples, count):
    model = fit(samples)
    matches, baseline = controls(root, 'validation', count, jobs, model)
    active = [(m, r) for m, r in zip(matches, baseline, strict=True) if r['impact']]
    rows = list(collect(root, [change(m, 'pursuit', model) for m, _ in active], jobs))
    # The gate is the only change. Positive margins revert rejected decisions to
    # their matched baseline. Keep the opponent checkpoint fixed across margins.
    scores = []
    for margin in (0., .05, .10, .20):
        gain = 0.
        count_changed = 0
        for (m, b), r in zip(active, rows, strict=True):
            log = r['log']
            if not log or log['arm'] == 'base':
                continue
            w = model['weights'][ARMS.index(log['arm'])]
            if sum(a*b for a, b in zip(w, log['features'], strict=True)) > margin:
                gain += utility((r['win']-b['win'], r['alive']-b['alive'], 0), m['safety'])
                count_changed += 1
        scores.append(dict(margin=margin, changes=count_changed, gain=round(gain, 6)))
    best = max(scores, key=lambda v: (v['gain'], v['margin']))
    print('validation', scores, flush=True)
    return dict(model, margin=best['margin']), dict(impacts=len(active), scores=scores)


def evaluation(count, model):
    for m in games('test', count, model):
        yield change(m, 'pursuit', model)
        yield m
        yield change(m, 'pressure')
        yield change(m, 'arena')

def save(path, obj):
    path.write_text(json.dumps(obj, indent=2)+'\n')


def evaluate(root, model, jobs, count):
    matches = list(evaluation(count, model))
    records = []
    with (root/'matches.jsonl').open('x') as file:
        for m, row in zip(matches, collect(root, matches, jobs), strict=True):
            record = {k: m[k] for k in ('seed', 'side', 'context', 'candidate', 'rival')}
            record.update(row)
            file.write(json.dumps(record)+'\n')
            records.append(record)
    return records

def summary(rows, count):
    actors = ('pursuit', 'selective', 'pressure', 'arena')
    scores = {name: Counter(fights=0, wins=0, survived=0, exits=0, draws=0, impacts=0,
                            converted=0, winsWithin30=0, drawsAfterImpact=0) for name in actors}
    paired = defaultdict(list)
    distances = Counter()
    choices = Counter()
    by_arm = defaultdict(Counter)
    for i in range(0, len(rows), 4):
        group = rows[i:i+4]
        if tuple(r['candidate'] for r in group) != actors or len({
                (r['seed'], r['context'], r['side'], r['rival']) for r in group}) != 1:
            raise ValueError('Unpaired results')
        challenger, base = group[:2]
        log = challenger['log']
        if any(challenger[k] != base[k] for k in ('impact', 'casts')):
            raise ValueError('Diverged before impact')
        if log is None or log['arm'] == 'base':
            if any(challenger[k] != base[k] for k in ('win', 'alive', 'end', 'ticks')):
                raise ValueError('Changed result without pursuit')
        if log:
            distances[log['distance']] += 1
            choices[log['arm']] += 1
            by_arm[log['arm']].update(wins=challenger['win'], baseWins=base['win'],
                                      survived=challenger['alive'], baseSurvived=base['alive'],
                                      attacks=log['attacks'])
        for r in group:
            hit = bool(r['impact'])
            elapsed = r['ticks'] - log['tick'] if log else 0
            scores[r['candidate']].update(
                fights=1, wins=r['win'], survived=r['alive'], exits=int(r['end']=='exit'),
                draws=int(r['end']=='draw'), impacts=int(hit), converted=int(hit and r['win']),
                winsWithin30=int(hit and r['win'] and elapsed <= 30),
                drawsAfterImpact=int(hit and r['end']=='draw'))
        paired[challenger['seed']].append([[r['win'], r['alive']] for r in group])
    if len(paired) != count or any(len(p) != 2 for p in paired.values()):
        raise ValueError('Missing paired seeds')
    # Bootstrap complete seed pairs, keeping the two seats together.
    results = np.asarray(list(paired.values())).mean(axis=1)
    indices = np.random.default_rng(235).integers(0, count, size=(10000, count))
    deltas = {}
    for i, actor in enumerate(actors[1:], 1):
        diff = (results[:, 0] - results[:, i])*100.
        estimates = diff[indices].mean(axis=1)
        deltas[actor] = {k: dict(points=round(float(diff[:, j].mean()), 2),
                                 interval=np.quantile(estimates[:, j], [.025, .975]).round(2).tolist())
                         for j, k in enumerate(('wins', 'survived'))}
    return dict(scores=scores, impactDistance=distances, choices=choices, byArm=by_arm, pursuitMinus=deltas)


def report(records, count):
    if len(records) != count*48:
        raise ValueError('Wrong test size')
    panels = {}
    for dm in (False, True):
        for s in SAFETY:
            ctx = key(s, True, dm)
            rows = [r for r in records if r['context'] == ctx]
            if {(r['seed'], r['side']) for r in rows} != {
                    (SEEDS['test']+n, side) for n in range(count) for side in (0, 1)}:
                raise ValueError('Missing seat or seed')
            panels[ctx] = summary(rows, count)
    return dict(firstSeed=SEEDS['test'], seeds=count, fights=len(records), panels=panels)

def replay(root, case, model):
    n, context, side, ticks = {'chase': (35, '0/1/0', 1, 130),
                               'self': (17, '0/1/1', 1, 136)}[case]
    m, = [r for r in evaluation(n+1, model) if r['candidate'] == 'pursuit'
          and r['context'] == context and r['side'] == side and r['seed'] == SEEDS['test']+n]
    verify_ko(root, case, m, ticks)


def verify_ko(root, case, m, ticks):
    from mobile_compare import compare_arena
    from run import run
    side = m['side']
    plans = [dict(p, network=NETS[k]) if k else p for p, k in zip(m['mobile'], m['agents'], strict=True)]
    paths = []
    for kind in ('arena', 'direct'):
        path = root/f'{case}-{kind}'
        run(path, kind, m['seed'], 1, 2, [m['safety']]*2, mobile=plans, gear=m['gear'])
        paths.append(path)
    result = compare_arena(*paths)
    row, = json.loads((paths[1]/'result.json').read_text())['results']
    if result['frames'] != ticks+1 or row['dead'][side] or not row['dead'][1-side] or not row['stats'][side]['impacts']:
        raise ValueError('Expected a post-impact KO')
    print(case, result)

SIZES = dict(explore=144, league=192, validation=96, test=192)


def training_report(root, validation):
    stages = {}
    for stage in ('explore', 'league'):
        rows = json.loads((root/f'{stage}-controls.json').read_text())
        samples = json.loads((root/f'{stage}-samples.json').read_text())
        impacts = sum(r['impact'] for r in rows)
        stages[stage] = dict(controls=len(rows), probes=impacts*len(ARMS), impacts=impacts,
                             actionable=len(samples), results={})
        for i, label in enumerate(('base', *ARMS)):
            arm = [r['options'][i-1] if i else r['base'] for r in samples]
            stages[stage]['results'][label] = dict(wins=sum(r['win'] for r in arm),
                                                    survived=sum(r['alive'] for r in arm))
    return dict(firstSeeds=SEEDS, sizes=SIZES, stages=stages, validation=validation)


def main(root, jobs):
    samples = train_stage(root, 'explore', SIZES['explore'], jobs)
    samples += train_stage(root, 'league', SIZES['league'], jobs, samples)
    model, validation = validate(root, jobs, samples, SIZES['validation'])
    save(root/'pursuit-model.json', model)
    save(root/'pursuit-training.json', training_report(root, validation))
    rows = evaluate(root, model, jobs, SIZES['test'])
    save(root/'pursuit-results.json', report(rows, SIZES['test']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=4)
    parser.add_argument('--replay', choices=('chase', 'self'))
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700, exist_ok=bool(args.replay))
    if args.replay:
        replay(root, args.replay, json.loads((HERE/'pursuit-model.json').read_text()))
    else:
        main(root, args.jobs)

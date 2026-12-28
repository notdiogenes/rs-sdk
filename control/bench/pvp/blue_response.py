"""Safety 50 response. Fit the gain from Entangle over continuing pressure."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

import blue
from field_rl import episodes
from hybrid import record
from league_pool import roster

MODEL = Path(__file__).with_name('blue-response-model.json')
ROUTES = ('frontier', 'guard', 'rush')
CELLS = [(deep, dm) for dm in (False, True) for deep in (False, True)]
STAGES = {'screen': (95100000, 5, 5), 'validation': (95110000, 16, 8)}
THRESHOLDS = (24, 32, 40, 48, 56)
RED = 'red_open'


def actor(deep, dm, name, model=None, probe=None):
    """Resolve only the mode, depth and own decisions. No rival information."""
    if name == 'blue2':
        return blue.policy(deep, dm)
    kit, plan = blue.release('frontier', deep, dm)
    if name == 'frontier':
        return kit, plan
    route, action = name.split('/')
    if route == 'guard':
        plan['hybrid'] = dict(plan['hybrid'], opening='kite', signal='either', pressure='guard')
        plan['confirmProtection'] = False
        plan['interventions'] = ['protect', 'dagger']
        plan['walkUnder'] = dict(plan['walkUnder'], cover='whipOpen')
    elif route == 'rush':
        plan['hybrid'] = dict(plan['hybrid'], opening='catch', pressure='rush')
        plan['confirmProtection'] = False
    elif route != 'frontier':
        raise ValueError('Unknown Blue route')
    if action in ('hold', 'cast'):
        if probe not in THRESHOLDS:
            raise ValueError('Missing training probe')
        plan['freeze'] = dict(queue='retry', deathmatch=dm, probe=dict(hp=probe, skip=0),
                              withhold=action == 'hold')
    elif action == 'learned':
        # Preserve the existing early-bind exception for imminent escape in freeze.ts.
        weights = model['regression']['deathmatch' if dm else 'escape']['weights']
        plan['freeze'] = dict(queue='retry', deathmatch=dm, weights=weights, margin=.03, ceiling=56)
    elif action != 'inherited':
        raise ValueError('Unknown Blue bind policy')
    return kit, plan


def saved(deep, dm, label):
    data = json.loads(MODEL.read_text())
    if data['safety'] != 50:
        raise ValueError('Wrong safety')
    return actor(deep, dm, data[label][blue.context(deep, dm)], data)


def policy(deep, dm):
    return saved(deep, dm, 'choices')


def challenger(deep, dm):
    return saved(deep, dm, 'challengers')


def options(deep, dm, model):
    if model is None:
        return [f'{route}/{a}' for route in ROUTES for a in ('hold', 'cast')]
    route = model['routes'][blue.context(deep, dm)]
    unique = {}
    for name in ('frontier', 'blue2', route+'/learned', route+'/inherited'):
        pair = actor(deep, dm, name, model)
        if pair not in unique.values():
            unique[name] = pair
    return list(unique)


def schedule(stage, model=None):
    if (stage == 'screen') != (model is None):
        raise ValueError('Missing or unexpected fit')
    games, nets = [], {}
    first, esc_count, dm_count = STAGES[stage]
    for cell, (deep, dm) in enumerate(CELLS):
        ctx = blue.context(deep, dm)
        count = dm_count if dm else esc_count
        pool = roster(deep, dm)
        if (RED in pool) == dm:
            raise ValueError('Unexpected Red Open roster')
        names = options(deep, dm, model)

        def detach(key, pair):
            kit, config = pair
            plan = dict(config)
            agent = None
            if 'network' in plan:
                agent = key + '/' + ctx
                net = plan.pop('network')
                if nets.setdefault(agent, net) != net:
                    raise ValueError('Changed network')
            return kit, plan, agent

        foes = {name: detach(name, pair) for name, pair in pool.items()}
        candidates = {}
        for i in range(count):
            for j, (rival, other) in enumerate(foes.items()):
                # Rotate HP thresholds across opponents. Every match against a
                # given rival gets each threshold once in the five-seed screen.
                hp = THRESHOLDS[(i+j) % len(THRESHOLDS)] if stage == 'screen' else None
                for name in names:
                    if (name, hp) not in candidates:
                        candidates[name, hp] = detach('response', actor(deep, dm, name, model, hp))
                    for side in (0, 1):
                        pair = [candidates[name, hp], other][::1-2*side]
                        gear, mobile, agents = map(list, zip(*pair, strict=True))
                        games.append(dict(seed=first+cell*100+i, candidate=name, rival=rival, safety=50,
                                          side=side, gear=gear, agents=agents, mobile=mobile))
    return games, nets


def collect(root, stage, jobs, model=None):
    games, nets = schedule(stage, model)
    print(stage, len(games), flush=True)
    path = root / f'blue-response-{stage}.jsonl'
    with path.open('x') as out:
        for game, row in episodes(root, games, jobs, size=len(games), networks=nets):
            data = record(game, row)
            trace = row['freezeLog']
            data.update(features=trace.get('features'), tick=trace.get('tick'))
            out.write(json.dumps(data, separators=(',', ':'))+'\n')


def utility(r):
    return 5*r['wins'] + 4*r['survived']


def summary(rows):
    return dict(starts=len(rows), wins=sum(r['dead'] == [False, True] for r in rows),
                survived=sum(not r['dead'][0] for r in rows),
                damageMargin=sum(r['direct'][0]-r['direct'][1] for r in rows))


def score(rows):
    history = summary([r for r in rows if r['rival'] != RED])
    red = summary([r for r in rows if r['rival'] == RED])
    return dict(history=history, red=red, wins=history['wins']+red['wins'],
                weightedFifths=utility(history)+3*utility(red),
                margin=history['damageMargin']+3*red['damageMargin'])


def key(row):
    return tuple(row[k] for k in ('seed', 'rival', 'candidate', 'side'))


def load(root, stage, model=None):
    path = root / f'blue-response-{stage}.jsonl'
    raw = path.read_bytes() if path.exists() else gzip.decompress(path.with_suffix('.jsonl.gz').read_bytes())
    expected = {key(game) for game in schedule(stage, model)[0]}
    records = {}
    for line in raw.splitlines():
        row = json.loads(line)
        k = key(row)
        if k not in expected:
            raise ValueError(f'Unexpected or duplicate {stage} start {k}')
        expected.remove(k)
        records[k] = row
    if expected:
        raise ValueError(f'Missing {len(expected)} {stage} starts')
    return records


def fit(samples):
    # Each sample pairs acting with withholding on exactly the same visible state.
    x, y, importance = map(np.asarray, zip(*samples, strict=True))
    if x.shape[1] != 25 or not np.isfinite(x).all():
        raise ValueError('Unexpected Entangle features')
    penalty = 12*np.eye(25)
    penalty[0, 0] = 0
    xt = x.T * importance
    weights = np.linalg.solve(xt@x + penalty, xt@y)
    return dict(samples=len(samples), changedReturns=int(np.count_nonzero(y)),
                weights=weights.round(9).tolist())


def screen(records):
    choices, scores = {}, {}
    samples = {'escape': [], 'deathmatch': []}
    for i, (deep, dm) in enumerate(CELLS):
        ctx = blue.context(deep, dm)
        rows = [r for r in records.values() if (r['seed']-STAGES['screen'][0])//100 == i]
        scores[ctx] = {a: score([r for r in rows if r['candidate'].startswith(a+'/')]) for a in ROUTES}
        choices[ctx] = max(ROUTES, key=lambda a: (scores[ctx][a]['weightedFifths'], scores[ctx][a]['margin']))
        for a in rows:
            route, action = a['candidate'].split('/')
            if action != 'cast':
                continue
            b = records[a['seed'], a['rival'], route+'/hold', a['side']]
            if a['tick'] != b['tick'] or a['features'] != b['features']:
                raise ValueError(f'Unmatched intervention {key(a)}')
            if a['features'] is None:
                if a['dead'] != b['dead']:
                    raise ValueError(f'Outcome drift before intervention {key(a)}')
                continue
            gain = (utility(summary([a])) - utility(summary([b]))) / 5
            samples['deathmatch' if dm else 'escape'].append((a['features'], gain, 3 if a['rival'] == RED else 1))
    return dict(safety=50, routes=choices, screen=scores,
                regression={mode: fit(data) for mode, data in samples.items()})


def select(scores):
    baseline = scores['frontier']

    def eligible(s):
        return (s['weightedFifths'] > baseline['weightedFifths'] and s['wins'] >= baseline['wins']
                and utility(s['red']) >= utility(baseline['red'])
                and utility(s['history']) >= utility(baseline['history']))

    def rank(name):
        return scores[name]['weightedFifths'], name.endswith('/learned'), scores[name]['wins']

    experimental = [k for k in scores if k not in ('frontier', 'blue2')]
    qualified = [k for k in scores if eligible(scores[k])]
    return max(qualified, key=rank, default='frontier'), max(experimental, key=rank)


def validate(model, records):
    scores, choices, challengers = {}, {}, {}
    for i, (deep, dm) in enumerate(CELLS):
        ctx = blue.context(deep, dm)
        rows = [r for r in records.values() if (r['seed']-STAGES['validation'][0])//100 == i]
        table = {name: score([r for r in rows if r['candidate'] == name]) for name in options(deep, dm, model)}
        choices[ctx], challengers[ctx] = select(table)
        scores[ctx] = table
    return dict(model, choices=choices, challengers=challengers, validation=scores)


def run(root, jobs, verify=False):
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not verify:
        collect(root, 'screen', jobs)
    fitted = screen(load(root, 'screen'))
    print('Routes', fitted['routes'], flush=True)
    if not verify:
        collect(root, 'validation', jobs, fitted)
    result = validate(fitted, load(root, 'validation', fitted))
    if verify:
        if result != json.loads(MODEL.read_text()):
            raise ValueError('Blue response model mismatch')
    else:
        MODEL.write_text(json.dumps(result, indent=2, allow_nan=False)+'\n')
    print('Selected', result['choices'], 'Challengers', result['challengers'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, default=7, choices=range(1, 9))
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    run(args.out.resolve(), args.jobs, args.verify)

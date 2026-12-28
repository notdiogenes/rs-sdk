"""Train a delayed Red pivot and a visible Blue response at safety 50."""
import argparse
from collections import Counter
import gzip
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np

import blue
import red_open
import rush_gate as gate
from field_rl import episodes
from hybrid import GROUPS, record
from hybrid_report import key, totals
from referee import describe, paired
from response_eval import restore

HERE = Path(__file__).resolve().parent
BASE = json.loads(gate.MODEL.read_text())['rules']
ATTACKS = ('feint', 'whip', 'darts', 'flames', 'switch', 'counter', 'wave', 'weave', 'network')
ARMS = tuple(f'{t}/{a}' for t in (4, 8, 12) for a in ATTACKS)
CONTROLS = ('frontier', 'previous')
OPEN = 'red_open'


def rival(name):
    kit, plan = red_open.policy(True, False)
    if name == OPEN:
        return kit, plan
    if name not in ARMS:
        raise ValueError('Unknown Red tactic')
    tick, attack = name.split('/')
    return kit, dict(plan, hybrid=dict(plan['hybrid'], pivot=dict(tick=int(tick), attack=attack)))


def schedule(first, count, actors, opponents, deep=True, dm=False, direct=()):
    games, networks, lineup = [], {}, {}
    if actors.keys() & opponents.keys():
        raise ValueError('Ambiguous lineup')
    for name, (kit, raw) in {**actors, **opponents}.items():
        if kit['deep'] != deep or kit['deathmatch'] != dm:
            raise ValueError('Wrong fight context')
        plan = dict(raw)
        agent = None
        if 'network' in plan:
            agent = name
            networks[name] = plan.pop('network')
        lineup[name] = kit, plan, agent
    for i, (a, b), side in product(range(count), (*product(actors, opponents), *direct), (0, 1)):
        pair = [lineup[a], lineup[b]][::1-2*side]
        gear, mobile, agents = map(list, zip(*pair, strict=True))
        games.append(dict(seed=first+i, safety=50, candidate=a, rival=b, side=side,
                          gear=gear, mobile=mobile, agents=agents))
    return games, networks


def controls(deep=True, dm=False):
    return dict(frontier=blue.release('frontier', deep, dm), previous=gate.actor(deep, dm, 'selected', BASE))


def red_schedule(arms):
    first, count = (98200000, 8) if arms == ARMS else (98201000, 32)
    return schedule(first, count, controls(), {a: rival(a) for a in arms})


def collect(root, name, batch, jobs, observe=False, *, size=1200, detail=None):
    games, networks = batch
    if observe:
        for g in games:
            g['recordOpponent'] = True
    print(name, len(games), flush=True)
    path = root/f'pivot-{name}.jsonl'
    with path.open('x') as out:
        for g, r in episodes(root, games, jobs, size=size, networks=networks):
            i = g['side']
            step, foe = r['step'][i], r['step'][1-i]
            row = dict(record(g, r), rush=step.get('rushTick'), pivot=foe.get('pivotTick'),
                       back=step.get('backTick'))
            if 'replyTick' in step:
                row['reply'] = step['replyTick']
            if 'secondTick' in foe:
                row['second'] = foe['secondTick']
            if 'endSecond' in foe:
                row['endSecond'] = foe['endSecond']
            if 'tickStats' in step:
                row['tickStats'] = step['tickStats']
            if 'holdStats' in step:
                row['holdStats'] = step['holdStats']
            if detail:
                row.update(detail(g, r))
            if observe:
                row['frames'] = [[x[j] for j in gate.FEATURES] for x in r['observations'][:25]]
            out.write(json.dumps(row, separators=(',', ':'))+'\n')
    return path.read_bytes()


def checked(raw, batch):
    games, _ = batch
    rows = restore(map(json.loads, raw.splitlines()), games, {})
    for g in games:
        row = rows[key(g)]
        p = g['mobile'][1-g['side']].get('hybrid', {}).get('pivot')
        if row['pivot'] != (p and p['tick']):
            raise ValueError('Incorrect pivot time')
        read = g['mobile'][g['side']].get('rushRead')
        if row['rush'] is not None and (not read or row['rush'] != read['tick']+read['delay']):
            raise ValueError('Invalid Rush trigger')
        if read and g['candidate'] != 'wait' and (p or g['rival'] == OPEN) and row['rush'] != 3:
            raise ValueError('Imitation failed')
        check = read and read.get('recheck')
        if row['back'] is not None and (row['rush'] is None or not check or
                                       row['back'] != check['tick']+check['delay'] or row['back'] >= row['ticks']):
            raise ValueError('Invalid return')
    return rows


def fifths(rows):
    """Exact safety score numerator in units of one fifth of a win."""
    return sum(5*(r['dead'] == [False, True]) + 4*(not r['dead'][0]) for r in rows)


def rank(raw, arms):
    rows = checked(raw, red_schedule(arms))
    scores = {}
    for b in arms:
        f, p = (fifths([r for k, r in rows.items() if k[1:3] == (a, b)]) for a in CONTROLS)
        scores[b] = dict(frontier=f, previous=p, objective=f-2*p)
    return dict(sorted(scores.items(), key=lambda item: -item[1]['objective']))


def train_red(root, jobs):
    arms = ARMS
    for name in ('screen', 'validation'):
        data = collect(root, name, red_schedule(arms), jobs)
        table = rank(data, arms)
        print(table, flush=True)
        arms = tuple(table)[:4]
    return arms[0]


def trace_schedule(arm):
    return schedule(98202000, 48, {'previous': controls()['previous']}, {a: rival(a) for a in (OPEN, arm)})


def red_choice(screen, validation):
    first = rank(screen, ARMS)
    final = rank(validation, tuple(first)[:4])
    return dict(screen=first, validation=final, choice=next(iter(final)))


def fit(raw, arm):
    """Earliest tick with maximum coverage of well-supported, unambiguous cues."""
    rows = checked(raw, trace_schedule(arm))
    best = dict(tick=None, covered=0, cues=[])
    for tick in range(4, 25):
        counts = [Counter(tuple(r['frames'][tick]) for r in rows.values()
                          if r['rival'] == b and len(r['frames']) > tick) for b in (arm, OPEN)]
        positive, negative = counts
        cues = sorted(c for c, n in positive.items() if n >= 8 and not negative[c])
        covered = sum(positive[c] for c in cues)
        if covered > best['covered']:
            best = dict(tick=tick, covered=covered, cues=list(map(list, cues)))
    if not best['covered']:
        raise ValueError('No visible separation')
    return best


DELAYS = dict(now=0, short=2, long=6)


def response(rule, choice):
    kit, plan = gate.actor(True, False, 'selected', BASE)
    if choice == 'previous':
        return kit, plan
    read = dict(tick=rule['tick'], delay=DELAYS[choice], cues=rule['cues'])
    return kit, dict(plan, rushRead=dict(plan['rushRead'], recheck=read))


def blue_schedule(arm, rule):
    actors = {name: response(rule, name) for name in ('previous', *DELAYS)}
    return schedule(98203000, 48, actors, {a: rival(a) for a in (OPEN, arm)})


def select(raw, arm, rule):
    rows = checked(raw, blue_schedule(arm, rule))
    table = {}
    for a in ('previous', *DELAYS):
        table[a] = {b: fifths([r for k, r in rows.items() if k[1:3] == (a, b)]) for b in (arm, OPEN)}
    valid = [a for a in table if table[a][OPEN] >= table['previous'][OPEN]]
    chosen = max(valid, key=lambda a: table[a][arm])
    alternative = max(DELAYS, key=lambda a: table[a][arm])
    return dict(scores=table, choice=chosen, exploratory=alternative)


def freeze(raw):
    red = red_choice(raw('screen'), raw('validation'))
    arm = red['choice']
    rule = fit(raw('traces'), arm)
    selection = select(raw('blue'), arm, rule)
    return dict(safety=50, red=red, rule=rule, blue=selection)


MODEL = HERE/'pivot-model.json'
HISTORY = ('escape1', 'escape30', 'deathmatch1', 'deathmatch30')
TEST = ('primary', 'finalists', *HISTORY, 'waiting')
DUELS = (('previous', 'frontier'), ('current', 'frontier'))


def policy(deep, dm, model):
    """The new decision applies only to level 30 escape."""
    if not deep or dm:
        return blue.release('frontier', deep, dm)
    return response(model['rule'], model['blue']['choice'])


def delayed_entry():
    """Refit on Frontier's own trajectories. Blue sees different cues once it has switched."""
    positive, negative = Counter(), Counter()
    for seed, name, _, frames in map(json.loads, gate.archive('fit').splitlines()):
        if (seed-gate.FIT)//100 == 1:
            cue = tuple(x[j] for x in frames[:6] for j in gate.FEATURES)
            (positive if name == OPEN else negative)[cue] += 1
    cues = sorted(list(c) for c, n in positive.items() if n >= 8 and not negative[c])
    if not cues:
        raise ValueError('No qualifying delayed opening')
    kit, plan = controls()['previous']
    return kit, dict(plan, rushRead=dict(plan['rushRead'], tick=5, prefixes=cues))


def test_schedule(name, model):
    deep = name not in HISTORY or name.endswith('30')
    dm = name.startswith('deathmatch')
    actors = controls(deep, dm)
    if name == 'waiting':
        actors['wait'] = delayed_entry()
        return schedule(984100000, 64, actors, {b: rival(b) for b in (model['red']['choice'], OPEN)})
    actors['current'] = policy(deep, dm, model)
    if name in HISTORY:
        foes = {a: blue.release(a, deep, dm) for a in GROUPS}
        return schedule(981100000+32*HISTORY.index(name), 32, actors, foes, deep, dm, DUELS)
    if model['blue']['choice'] == 'previous':
        actors['exploratory'] = response(model['rule'], model['blue']['exploratory'])
    red = model['red']
    if name == 'primary':
        return schedule(980100000, 128, actors, {b: rival(b) for b in (red['choice'], OPEN)})
    if name == 'finalists':
        return schedule(983100000, 32, actors, {b: rival(b) for b in red['validation'] if b != red['choice']})
    raise ValueError(name)


def score_block(name, raw, model, rng):
    rows = checked(raw, test_schedule(name, model))
    seeds = sorted({k[0] for k in rows})
    players = list(dict.fromkeys(k[1] for k in rows))
    opponents = list(dict.fromkeys(k[2] for k in rows if k[2] != 'frontier'))
    n = len(seeds)
    weights = rng.multinomial(n, np.full(n, 1/n), 5000)

    def group(rivals, names, intervals=True):
        tensors, table = {}, {}
        for a in names:
            fights = [[rows[s, a, b, i] for b in rivals for i in (0, 1)] for s in seeds]
            tensor = tensors[a] = np.stack([totals(pair) for pair in fights])
            entry = table[a] = describe(tensor.sum(axis=0))
            for event in ('rush', 'pivot', 'back'):
                hits = Counter(str(r[event]) for pair in fights for r in pair if r[event] is not None)
                entry[event] = dict(sorted(hits.items()))
            if 'frontier' in names:
                entry['changedFromFrontier'] = sum(
                    not gate.same(r, rows[r['seed'], 'frontier', r['rival'], r['side']])
                    for pair in fights for r in pair)
                if name.startswith('deathmatch') and entry['changedFromFrontier']:
                    raise ValueError('Deathmatch mismatch')
        if not intervals:
            return dict(fighters=table)
        diffs = {a+'-'+b: paired(tensors[a], tensors[b], weights)
                 for a in names for b in CONTROLS if b in names and a != b and a != 'frontier'}
        return dict(fighters=table, differences=diffs)

    data = dict(starts=len(rows), first=seeds[0], last=seeds[-1],
                sha256=hashlib.sha256(raw).hexdigest(),
                opponents={b: group([b], players, name not in HISTORY) for b in opponents})
    if name in HISTORY:
        data.update(panel=group(opponents, players), direct=group(['frontier'], ['previous', 'current']))
    return data


def archive(stage):
    return gzip.decompress((HERE/'league'/f'pivot-{stage}.jsonl.gz').read_bytes())


def report(raw, model):
    rng = np.random.default_rng(235)
    data = {name: score_block(name, raw(name), model, rng) for name in TEST}
    # Sum damage and ticks across depths before deriving DPS.
    combined = {}
    for mode in ('escape', 'deathmatch'):
        rows = [json.loads(line) for stage in HISTORY if stage.startswith(mode)
                for line in raw(stage).splitlines()]
        combined[mode] = {
            kind: {a: describe(totals([r for r in rows if r['candidate'] == a and
                                       (r['rival'] == 'frontier') == (kind == 'direct')])) for a in actors}
            for kind, actors in (('panel', ('frontier', 'previous', 'current')), ('direct', ('previous', 'current')))
        }
    return dict(safety=50, starts=sum(block['starts'] for block in data.values()), combined=combined, **data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'test', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    results = HERE/'pivot-results.json'
    if args.action == 'verify':
        model = freeze(archive)
        if model != json.loads(MODEL.read_text()):
            raise ValueError('Different training result')
        data = report(archive, model)
        if data != json.loads(results.read_text()):
            raise ValueError('Different test result')
        print('Verified frozen choices and', data['starts'], 'test starts')
        return
    if not args.root:
        parser.error('Choose a fresh output directory')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(name):
        return (root/f'pivot-{name}.jsonl').read_bytes()

    if args.action == 'train':
        arm = train_red(root, args.jobs)
        traces = collect(root, 'traces', trace_schedule(arm), args.jobs, observe=True)
        collect(root, 'blue', blue_schedule(arm, fit(traces, arm)), args.jobs)
        gate.save(root/MODEL.name, freeze(raw))
    else:
        model = json.loads((root/MODEL.name).read_text())
        if model != json.loads(MODEL.read_text()):
            raise ValueError('Expected frozen choices')
        for stage in TEST:
            collect(root, stage, test_schedule(stage, model), args.jobs)
        gate.save(root/results.name, report(raw, model))


if __name__ == '__main__':
    main()

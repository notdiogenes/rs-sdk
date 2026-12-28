"""Learn a conservative, one-time transition from Frontier to Rush at safety 50."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np

import blue
import blue_response
import red_open
from field_rl import episodes
from hybrid import GROUPS, record
from hybrid_report import key
from league_pool import roster
from response_eval import evaluate, restore

HERE = Path(__file__).resolve().parent
MODEL = HERE/'rush-gate-model.json'
RED = 'red_open'
FIT, VALIDATION = 97100000, 97200000
DEPTHS = (False, True)
DELAY = {'early': 0, 'late': 2}
FEATURES = (2, 3, 5, 6, 9)


def fit(rows):
    """Maximize covered positive starts with no matched negatives, then minimize latency."""
    best = dict(covered=0, tick=None, prefixes=[])
    for tick in range(11):
        counts = defaultdict(Counter)
        for _, rival, _, frames in rows:
            prefix = tuple(x[i] for x in frames[:tick+1] for i in FEATURES)
            counts[prefix][rival] += 1
        pure = sorted(p for p, labels in counts.items() if len(labels) == 1 and labels[RED] >= 8)
        covered = sum(counts[p][RED] for p in pure)
        if covered > best['covered']:
            best = dict(covered=covered, tick=tick, prefixes=list(map(list, pure)))
    return best


def actor(deep, dm, name, model):
    base = blue.release('frontier', deep, dm)
    if dm or name == 'frontier':
        return base
    rule = model[blue.context(deep, dm)]
    if name == 'selected':
        name = rule['choice']
    if name == 'frontier' or (rule['tick'] is None and name in DELAY):
        return base
    kit, rush = blue_response.challenger(deep, dm)
    if name == 'rush':
        return kit, rush
    plan = base[1]
    expected = dict(plan, hybrid=dict(plan['hybrid'], opening='catch', pressure='rush'),
                    confirmProtection=False, freeze=rush['freeze'])
    if kit != base[0] or expected != rush:
        raise ValueError('Rush no longer shares the Frontier controller')
    gate = dict(tick=rule['tick'], prefixes=rule['prefixes'], delay=DELAY[name], freeze=rush['freeze'])
    return kit, dict(plan, rushRead=gate)


def training(first, count, players):
    return {deep: (first+100*deep, count, players, (*GROUPS, 'frontier', RED), ())
            for deep in DEPTHS}


def schedule(blocks, model):
    games, networks = [], {}
    for block, (first, count, players, rivals, direct) in blocks.items():
        dm = block == 'deathmatch'
        # Training blocks reserve 100 seeds per depth. Test blocks use contiguous ranges.
        depths = (block,) if isinstance(block, bool) else DEPTHS
        for offset, deep in enumerate(depths):
            ctx = blue.context(deep, dm)
            pool = roster(deep, dm)
            if block == 'variants':
                route = 'rush' if deep else 'finish'
                pool.update({t: red_open.actor(deep, dm, f'{route}/{t}') for t in rivals})
            pool.update({name: actor(deep, dm, name, model) for name in players})
            lineup = {}
            for name, (kit, raw) in pool.items():
                plan = dict(raw)
                agent = None
                if 'network' in plan:
                    agent = name+'/'+ctx
                    net = plan.pop('network')
                    if networks.setdefault(agent, net) != net:
                        raise ValueError('Changed network across blocks')
                lineup[name] = kit, plan, agent
            for n, (a, b), side in product(range(count), (*product(players, rivals), *direct), (0, 1)):
                pair = [lineup[a], lineup[b]][::1-2*side]
                gear, mobile, agents = map(list, zip(*pair, strict=True))
                games.append(dict(seed=first+count*offset+n, candidate=a, rival=b, safety=50, side=side,
                                  gear=gear, mobile=mobile, agents=agents))
    return games, networks


def collect(root, stage, blocks, model, jobs):
    games, networks = schedule(blocks, model)
    if stage == 'fit':
        for game in games:
            game['recordOpponent'] = True
    print(stage, len(games), flush=True)
    with (root/f'rush-gate-{stage}.jsonl').open('x') as out:
        for g, r in episodes(root, games, jobs, size=1200, networks=networks):
            if stage == 'fit':
                row = [g['seed'], g['rival'], g['side'], [x[:10] for x in r['observations'][:11]]]
            else:
                row = dict(record(g, r), rushTick=r['step'][g['side']].get('rushTick'))
            out.write(json.dumps(row, separators=(',', ':'))+'\n')


def train(raw):
    rows = list(map(json.loads, raw.splitlines()))
    blocks = training(FIT, 40, ('frontier',))
    expected = {(g['seed'], g['rival'], g['side']) for g in schedule(blocks, {})[0]}
    for seed, rival, side, frames in rows:
        if (seed, rival, side) not in expected:
            raise ValueError('Duplicate or unscheduled opening')
        expected.remove((seed, rival, side))
        if len(frames) != 11 or any(len(x) != 10 for x in frames):
            raise ValueError('Incomplete opening')
    if expected:
        raise ValueError('Missing opening')
    return {blue.context(d, False): fit([r for r in rows if (r[0]-FIT)//100 == d]) for d in DEPTHS}


def same(a, b):
    return all(a[k] == b[k] for k in ('result', 'ticks', 'dead', 'direct', 'poison', 'switch'))


def score(rows):
    """Use integer fifths for exact comparisons of wins + 0.8 times survivals."""
    wins = sum(r['dead'] == [False, True] for r in rows)
    alive = sum(not r['dead'][0] for r in rows)
    return dict(starts=len(rows), wins=wins, survived=alive, score5=5*wins+4*alive,
                switches=sum(r['rushTick'] is not None for r in rows))


VALID = training(VALIDATION, 24, ('frontier', *DELAY))


def check(raw, blocks, model):
    games, _ = schedule(blocks, model)
    records = restore(map(json.loads, raw.splitlines()), games, {})
    for g in games:
        row = records[key(g)]
        read = g['mobile'][g['side']].get('rushRead')
        t = row['rushTick']
        if t is not None and (not read or type(t) is not int or t != read['tick']+read['delay'] or t >= row['ticks']):
            raise ValueError('Unexpected switch')
    return records


def select(openings, validation):
    model = train(openings)
    rows = check(validation, VALID, model)
    for deep in DEPTHS:
        rule = model[blue.context(deep, False)]
        results = {}
        best = 'frontier'
        for name in ('frontier', *DELAY):
            fights = [r for (s, a, b, i), r in rows.items() if a == name and (s-VALIDATION)//100 == deep]
            red = score([r for r in fights if r['rival'] == RED])
            rest = [r for r in fights if r['rival'] != RED]
            different = sum(not same(r, rows[r['seed'], 'frontier', r['rival'], r['side']]) for r in rest)
            panel = score(rest)
            results[name] = dict(red=red, panel=panel, changed=different)
            if not different and not panel['switches'] and red['score5'] > results[best]['red']['score5']:
                best = name
        rule.update(choice=best, validation=results)
    return dict(safety=50, openingSha256=hashlib.sha256(openings).hexdigest(),
                validationSha256=hashlib.sha256(validation).hexdigest(), rules=model)


PLAYERS = ('frontier', 'selected', 'early', 'rush')
DUELS = tuple((a, 'frontier') for a in PLAYERS[1:])
TEST = {
    'redOpen': (976100000, 128, PLAYERS, (RED,), ()),
    'escape': (978100000, 32, PLAYERS, GROUPS, DUELS),
    'deathmatch': (978100064, 32, ('frontier', 'selected'), GROUPS, DUELS[:1]),
    'variants': (979100000, 32, ('frontier', 'selected'), ('base', 'early', 'commit'), ()),
}


def save(path, data):
    with path.open('x') as out:
        out.write(json.dumps(data, indent=2)+'\n')


def report(model, raw):
    rng = np.random.default_rng(235)
    results = dict(safety=50, simulated=0)
    for stage, block in TEST.items():
        rows = check(raw[stage], {stage: block}, model)
        data = evaluate(block, rows, {k: k for k in rows}, rng)
        data['sha256'] = hashlib.sha256(raw[stage]).hexdigest()
        results['simulated'] += len(rows)
        first, count, players, rivals, direct = block
        for name in players:
            for depth, sel in ((None, data), (0, data['shallow']), (1, data['deep'])):
                fights = [r for (s, a, b, i), r in rows.items() if a == name and b in rivals
                          and (depth is None or (s-first)//count == depth)]
                panel = sel['panel'][name]
                panel['rushTicks'] = dict(sorted(Counter(str(r['rushTick']) for r in fights
                                                        if r['rushTick'] is not None).items()))
                panel['changed'] = sum(not same(r, rows[r['seed'], 'frontier', r['rival'], r['side']])
                                       for r in fights)
                if stage == 'deathmatch' and (panel['rushTicks'] or panel['changed']):
                    raise ValueError('Deathmatch parity failed')
        for a, b in direct:
            data['direct'][a+'-'+b]['switches'] = sum(r['rushTick'] is not None for k, r in rows.items()
                                                      if k[1:3] == (a, b))
        results[stage] = data
    return results


def archive(stage):
    return gzip.decompress((HERE/'league'/f'rush-gate-{stage}.jsonl.gz').read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', choices=('train', 'test', 'verify'))
    parser.add_argument('root', nargs='?', type=Path)
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    if args.stage == 'verify':
        frozen = select(archive('fit'), archive('validation'))
        if frozen != json.loads(MODEL.read_text()):
            raise ValueError('Different trained model')
        result = report(frozen['rules'], {k: archive(k) for k in TEST})
        if result != json.loads((HERE/'rush-gate-results.json').read_text()):
            raise ValueError('Different test results')
        print('Verified model and', result['simulated'], 'held-out starts')
        return
    if not args.root:
        parser.error('Use a fresh output directory for simulation')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'rush-gate-{stage}.jsonl').read_bytes()

    if args.stage == 'train':
        collect(root, 'fit', training(FIT, 40, ('frontier',)), {}, args.jobs)
        collect(root, 'validation', VALID, train(raw('fit')), args.jobs)
        save(root/MODEL.name, select(raw('fit'), raw('validation')))
    else:
        model = json.loads((root/MODEL.name).read_text())
        if model != json.loads(MODEL.read_text()):
            raise ValueError('Unregistered model')
        for stage, block in TEST.items():
            collect(root, stage, {stage: block}, model['rules'], args.jobs)
        save(root/'rush-gate-results.json', report(model['rules'], {k: raw(k) for k in TEST}))


if __name__ == '__main__':
    main()

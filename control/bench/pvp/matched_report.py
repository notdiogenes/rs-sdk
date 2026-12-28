"""Validate paired trajectories and export aggregate evidence only."""
import argparse
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path

from combat_metrics import combat, horizon
from confirm_escape import paired
from intercept import comparison, save
from matched import COUNT, FIRST, MODELS, PROBES, SIGNAL, check_action, decision, starts
from mobile import utility

ARMS = (*MODELS, *PROBES)
PAIRS = ([('latest', a) for a in MODELS if a != 'latest'] +
         [(a, 'base') for a in PROBES if a != 'base'] +
         [('bind', 'chase'), ('pure', 'chase'), ('wait1', 'latest'), ('wait2', 'latest'),
          ('full', 'adaptive'), ('full', 'neither'), ('full', 'early'), ('early', 'adaptive')])
KEYS = ('fights', 'wins', 'survived', 'deaths', 'draws', 'exits', 'ownExit', 'foeExit',
        'impacts', 'converted', 'quick', 'hits', 'received', 'bindCommands', 'bindRolls')


def groups(root, stage):
    for path in sorted(root.glob(stage+'-*.jsonl.gz')):
        with gzip.open(path) as f:
            for line in f:
                yield json.loads(line)


def read_group(stream, arms, i, m):
    result = {}
    for key in arms:
        entry = next(stream, None)
        if not entry or entry[:2] != [i, key] or entry[2]['seed'] != m['seed'] or entry[2]['gear'] != m['gear']:
            raise ValueError(f'Incomplete or reordered panel at {i} {key}')
        result[key] = entry[2]
    return result


def timing(tick, retreat):
    if retreat is None:
        return 'noOrder'
    lead = retreat-tick
    if lead < 0:
        return 'after'
    if lead == 0:
        return 'same'
    return 'oneToSix' if lead <= 6 else 'earlier'


def same_fight(a, b):
    # An unchanged path must reproduce all actions and referee observations.
    return all(a[k] == b[k] for k in ('ticks', 'hp', 'outcome', 'dead', 'records', 'landed', 'stats')) and all(
        a['audit'][k] == b['audit'][k] for k in ('frames', 'commands', 'rolls', 'meals', 'rejected'))


def first_difference(ref, row, side):
    for t, (a, b) in enumerate(zip(ref['audit']['commands'], row['audit']['commands'])):
        if a[1-side] != b[1-side]:
            raise ValueError('Rival diverged before intervention')
        if a[side] != b[side]:
            return t
    if not same_fight(ref, row):
        raise ValueError('Changed without distinct commands')
    return None


def verify(rows, side):
    d = decision(rows['latest'], side)
    if not d:
        if not same_fight(rows['adaptive'], rows['latest']):
            raise ValueError('Changed fight without an offer')
        return
    check_action(SIGNAL, d)
    tick = d['tick']
    base = rows['base']
    if not same_fight(base, rows['adaptive']):
        raise ValueError('Forced continuation differs from adaptive')
    for arm in ('latest', *PROBES):
        r = rows[arm]
        offered = decision(r, side)
        if (not offered or offered['tick'] != tick or offered['features'] != d['features']
                or not r['audit'].get('prefix') or r['audit']['prefix'] != base['audit']['prefix']
                or r['audit']['commands'][:tick] != base['audit']['commands'][:tick]
                or r['audit']['frames'][:tick+1] != base['audit']['frames'][:tick+1]):
            raise ValueError(f'Mismatched prefix for {arm}')
        if arm == 'latest':
            if not same_fight(r, rows[d['choice']]):
                raise ValueError('Selector failed to reproduce chosen arm')
        elif arm.startswith('wait'):
            due = tick + int(arm[-1])
            second = offered.get('second')
            if offered.get('due') != due or offered['choice'] != 'base':
                raise ValueError('Bad delay')
            if second:
                check_action(SIGNAL, second)
                if second['tick'] != due:
                    raise ValueError('Late retry')
            elif not same_fight(r, base):
                raise ValueError('Expired retry changed trajectory')
            if r['audit']['commands'][:due] != base['audit']['commands'][:due]:
                raise ValueError('Early retry')
        elif offered['choice'] != ('chase' if arm == 'pure' else arm):
            raise ValueError('Incorrect assigned arm')
    if 'chaseBind' in rows['pure']['step'][side]:
        raise ValueError('Pure chase switched to a bind')
    if 'chaseBind' not in rows['chase']['step'][side] and not same_fight(rows['chase'], rows['pure']):
        raise ValueError('Chase changed before auto-bind')
    return d

def rate(c):
    return utility((c['wins'], c['survived'], None), 50) / c['fights']


def compact(c):
    return {k: c[k] for k in KEYS}


def rounded(table):
    return {a: {k: round(v, 6) for k, v in sorted(c.items())} for a, c in table.items()}


def summarize(root):
    models, probes = groups(root, 'models'), groups(root, 'probes')
    totals, eligible, paths = (defaultdict(Counter) for _ in range(3))
    strata = defaultdict(lambda: defaultdict(Counter))
    offers, retries, delays = Counter(), Counter(), Counter()
    early = Counter()
    paired_rows, offered_rows = [], []
    divergences = Counter()
    for i, m in enumerate(starts(FIRST, COUNT)):
        s = m['side']
        if (m['seed'], s, m['context']) != (FIRST+i//2, i % 2, '50/1/0'):
            raise ValueError('Changed focus panel')
        rows = read_group(models, MODELS, i, m)
        if decision(rows['latest'], s):
            rows.update(read_group(probes, PROBES, i, m))
        offer = verify(rows, s)
        ref = rows['adaptive']
        retreat = ref['step'][1-s].get('retreatTick')
        delay = m['mobile'][1-s]['reacquire']
        delays[delay] += 1
        old = decision(rows['early'], s)
        if old:
            early[old['choice']] += 1
        else:
            early['none'] += 1
        offers[offer['choice'] if offer else 'none'] += 1
        if offer:
            tick = offer['tick']
            phase = timing(tick, retreat)
            for name in ('wait1', 'wait2'):
                second = decision(rows[name], s).get('second')
                retries[name+'_'+(second['choice'] if second else 'expired')] += 1
            for a, b in [('bind', 'chase'), ('pure', 'chase'), ('wait1', 'wait2')]:
                divergences[a+'-'+b] += int(first_difference(rows[a], rows[b], s) is not None)
        # No trigger, hence no probe can act. verify() checked exact equivalence.
        measured = {arm: combat(m, r) for arm, r in rows.items()}
        for arm in ARMS:
            c = measured.get(arm, measured['adaptive'])
            brief = compact(c)
            totals[arm].update(c)
            strata['all/'+m['rival']][arm].update(brief)
            entry = dict(seed=m['seed'], side=s, arm=arm, counts=brief)
            paired_rows.append(entry)
            if offer:
                offered_rows.append(entry)
                eligible[arm].update(c)
                for name in ('timing/'+phase, 'choice/'+offer['choice'], 'opponent/'+m['rival'],
                             'cooldown/'+('ready' if ref['audit']['frames'][tick][0] else 'waiting'),
                             'delay/'+str(ref['audit']['frames'][tick][-1])):
                    strata[name][arm].update(brief)
                if arm in ('latest', *PROBES):
                    first = first_difference(ref, rows[arm], s)
                    if first is not None and first < tick:
                        raise ValueError('Changed before first offer')
                    paths[arm].update(horizon(rows[arm], s, tick, first))
        if (i+1) % 384 == 0:
            print(i+1, 'starts verified', flush=True)
    if next(models, None) or next(probes, None) or sum(delays.values()) != COUNT*2:
        raise ValueError('Unexpected extra fight or bad schedule')
    if set(delays) != set(range(4)) or len(set(delays.values())) != 1:
        raise ValueError('Unbalanced reaction delays')
    values = {k: rate(totals[k]) for k in MODELS}
    n = eligible['base']['fights']

    def intervals(data):
        return paired(data, policies=ARMS, count=COUNT, first=FIRST, pairs=PAIRS, include_utility=True)

    return dict(context='50/1/0', firstSeed=FIRST, seeds=COUNT, delays=dict(delays), modelRounds=COUNT*2*len(MODELS),
                probeRounds=n*len(PROBES), choices=dict(offers), previousChoices=dict(early),
                previous='early', best=max(values, key=values.get), utility=values,
                scores={k: compact(totals[k]) for k in MODELS},
                allStarts=rounded(totals), matched=rounded(eligible), execution=rounded(paths),
                retries=dict(retries), differentCommands=dict(divergences),
                paired=intervals(paired_rows), matchedPaired=intervals(offered_rows),
                strata={k: dict(v) for k, v in sorted(strata.items())})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    data = summarize(args.root)
    save(args.root/'matched-results.json', data)
    print(comparison(data))

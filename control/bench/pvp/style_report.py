"""Audit style choices, matched returns and all-start performance on held-out fights."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from confirm_escape import paired
from matched_report import groups, rate, read_group, same_fight
from postfreeze_report import compare_cycles, frozen_ticks, outcomes
from release_report import conditional
from strike_report import metrics
from style_rl import (FROZEN, OPTIONS, PANEL, STAGES, check_prefix, confirmed, decision, fight,
                      load, matches, save, verify)

DUEL = ('previous', 'latest')
RETURNS = [('flames', 'flamesOpen'), ('whip', 'whipOpen'), ('darts', 'dartsOpen'), ('foil', 'foilOpen')]
CONTRASTS = [*RETURNS, ('flames', 'reserve'), ('foil', 'whip'), ('learned', 'reserve'),
             ('whip', 'flames'), ('darts', 'flames'), ('foil', 'reserve')]


def totals(m, row):
    s = m['side']
    c = outcomes(m, row)
    whole = fight(row, s)
    for k in ('fights', 'wins', 'survived', 'impacts'):
        if c[k] != whole[k]:
            raise ValueError('Outcome disagreement')
    c.update(attackRolls=whole['attacks'], protected=whole['protected'], ticks=row['ticks'],
             allDealt=whole['dealt'], allTaken=whole['taken'])
    d = decision(row, s)
    if d:
        c.update(cover=1, coverWins=c['wins'], ordered=int(confirmed(row, s, d['tick'])))
    for q in row['audit']['rolls']:
        if q['side'] == s and q['style'] != 'bind':
            c[q['style']+'Rolls'] += 1
            c[q['style']+'Protected'] += int(q['protected'])
    return c


def verify_extra(rows, s, model):
    ref = rows['reserve']
    x = verify(ref, rows, s)
    expected = OPTIONS[int(np.argmax(np.asarray(model['cover']['weights']) @ np.array(x)))]
    d = decision(ref, s)
    for a, option in [('foil', 'bait'), ('foilOpen', 'baitOpen'), ('learned', expected)]:
        row = rows[a]
        k = decision(row, s)
        check_prefix(ref, row, s, k)
        if (not k or any(k[key] != d[key] for key in ('tick', 'features', 'hp', 'lead'))
                or row['step'][s]['cover'] != dict(option=option, features=x)
                or confirmed(ref, s, d['tick']) != confirmed(row, s, d['tick'])):
            raise ValueError('Intervention at a different decision')
    if not same_fight(rows['learned'], rows[expected]):
        raise ValueError('Trained selector did not match fixed action')
    return expected


def labels(ref, s, d):
    x = d['features']
    result = ['all', 'staff' if x[11] else 'darts' if x[12] else 'dagger' if x[13] else 'otherWeapon',
              'magicPrayer' if x[10] else 'noMagicPrayer']
    if confirmed(ref, s, d['tick']):
        result.append('ordered')
    if x[1]:
        result.append('low')
    return result


def measure(m, rows):
    s = m['side']
    t = decision(rows['reserve'], s)['tick']
    active = {a: {k: c for k, c in frozen_ticks(row, s).items() if k >= t} for a, row in rows.items()}
    ref = active['reserve']
    for tick, _, _, left, *_ in rows['reserve']['audit']['window']:
        if tick in ref:
            ref[tick]['left'] = left
    result = {}
    for a, row in rows.items():
        c = metrics(m, row, outcomes(m, row), t, ref, allowed=('melee', 'flames', 'ranged'))
        for roll in row['audit']['rolls']:
            if roll['side'] == s and roll['tick'] in active[a]:
                c[roll['style']+'Rolls'] += 1
                c['protected'] += roll['protected']
                c['rolls'] += 1
        for trip in decision(row, s)['trips']:
            if trip.get('final'):
                c['finalDepartures'] += 1
                c['finalAttacks'] += int(any(q['side'] == s and q['tick'] in active[a]
                                             and q['tick'] > trip['out'] for q in row['audit']['rolls']))
        result[a] = c
    for a, b in RETURNS:
        diff = compare_cycles(active[a], active[b])
        for k in ('commonTicks', 'ownSelected', 'ownPressure', 'enemySelected', 'enemyPressure'):
            result[a]['vsOpen'+k[0].upper()+k[1:]] = diff[k]
    return result


def compare(records, arms, first, count):
    return paired(records, policies=arms, pairs=[('latest', a) for a in arms if a != 'latest'],
                  first=first, count=count, include_utility=True)


def interactions(subset, count):
    # Difference of paired effects, in wins per 100 first-cover decisions.
    # Collapse both seats into one block before drawing any samples.
    pairs = [('foil', 'whip'), ('whip', 'flames'), ('darts', 'whip')]
    cells = np.zeros((count, 1+len(pairs)))
    for i, _, c in subset:
        def effect(a):
            return c[a]['wins']-c[a+'Open']['wins']
        cells[i] += [1]+[effect(a)-effect(b) for a, b in pairs]
    rng = np.random.default_rng(235)
    draws = []
    for _ in range(50):
        ids = rng.integers(count, size=(200, count))
        values = cells[ids].sum(axis=1)
        if np.any(values[:, 0] == 0):
            raise ValueError('Empty cover sample')
        draws.append(100*values[:, 1:]/values[:, :1])
    intervals = np.quantile(np.vstack(draws), [.025, .975], axis=0)
    return {a+'-'+b: dict(deltaPP=round(100*cells[:, j+1].sum()/len(subset), 4),
                          interval95=intervals[:, j].round(4).tolist()) for j, (a, b) in enumerate(pairs)}


def panel(root, stage):
    first, count = STAGES[stage]
    arms = PANEL if stage == 'test' else DUEL
    stream, forced = groups(root, stage), groups(root, stage+'cover')
    model = load(root/'style-model.json')
    scores = {a: Counter() for a in arms}
    by_rival = defaultdict(lambda: {a: Counter() for a in DUEL})
    strata = defaultdict(lambda: {a: Counter() for a in FROZEN})
    rivals, delays, options = Counter(), Counter(), Counter()
    subset, records = [], []
    for i, m in enumerate(matches(stage)):
        s = m['side']
        if (m['seed'], s, m['context']) != (first+i//2, i % 2, '50/1/0'):
            raise ValueError('Seed, seat or safety drift')
        rivals[m['rival']] += 1
        delays[m['mobile'][1-s]['reacquire']] += 1
        rows = read_group(stream, arms, i, m)
        for a, row in rows.items():
            c = totals(m, row)
            scores[a].update(c)
            if a in DUEL:
                by_rival[m['rival']][a].update(c)
            records.append(dict(seed=m['seed'], side=s, arm=a, counts=c))
        ref = rows['previous']
        d = decision(ref, s)
        if not d or stage not in ('test', 'retreat'):
            continue
        choices = dict(reserve=ref, **read_group(forced, FROZEN[1:], i, m))
        options[verify_extra(choices, s, model)] += 1
        flags = labels(ref, s, d)
        counts = measure(m, choices)
        for name in flags:
            for a in FROZEN:
                strata[name][a].update(counts[a])
        subset.append((i//2, flags, counts))
    if (next(stream, None) or next(forced, None) or sum(rivals.values()) != count*2
            or delays != {k: count//2 for k in range(4)}):
        raise ValueError('Incomplete evaluation')
    values = {a: rate(scores[a]) for a in arms}
    result = dict(firstSeed=first, seeds=count, starts=2*count, context='50/1/0',
                  rounds=2*count*len(arms)+len(subset)*(len(FROZEN)-1), delays=delays,
                  rivals=rivals, byRival=by_rival, scores=scores, utility=values, previous='previous',
                  best=max(values, key=values.get), paired=compare(records, arms, first, count))
    if stage in ('test', 'retreat'):
        if not subset:
            raise ValueError('Missing cover cases')
        result.update(choices=len(subset), options=options, strata=strata,
                      interactions=interactions([v for v in subset if stage == 'test' or 'ordered' in v[1]], count),
                      contrasts=conditional(subset, count, strata, arms=FROZEN, pairs=CONTRASTS))
    return result, [r for r in records if r['arm'] in DUEL]


def pooled(records):
    scores = {a: Counter() for a in DUEL}
    for r in records:
        scores[r['arm']].update(r['counts'])
    count = STAGES['test'][1]+STAGES['confirm'][1]
    return dict(seeds=count, scores=scores, utility={a: rate(scores[a]) for a in DUEL},
                paired=compare(records, DUEL, 0, count))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    root = args.root
    pool = []
    offset = 0
    for stage in ('patient', 'retreat', 'confirm', 'test'):
        part, records = panel(root, stage)
        if stage in ('confirm', 'test'):
            first, count = STAGES[stage]
            pool.extend(dict(r, seed=offset+r['seed']-first) for r in records)
            offset += count
        if stage == 'test':
            part.update(training=load(root/'style-fit.json'), validation=load(root/'style-selection.json'),
                        pooled=pooled(pool))
        path = 'results' if stage == 'test' else stage
        save(root/f'style-{path}.json', part)
        print(stage, part['utility'], flush=True)

"""Audit each departure and the paired whole-fight and first-cover results."""
import argparse
from collections import Counter
from pathlib import Path

import numpy as np

from confirm_escape import paired
from matched_report import groups, rate, read_group, same_fight
from postfreeze_report import compare_cycles, frozen_ticks, outcomes
from release_report import conditional
from release_rl import exchange, load, save
from strike_rl import (CASES, LEADS, PANEL, TIMINGS, check, check_prefix, confirmed, decision, matches, verify_arms)

ARMS = ('previous', 'latest', 'postfreeze', 'press', *TIMINGS)
LABELS = ('all', 'low', 'ordered', 'lowOrdered', 'south', 'forecast', 'noOrder')


def excursions(r, side, allowed=('flames', 'melee')):
    d = decision(r, side)
    counts = Counter()
    if not d:
        return counts
    audit = r['audit']
    frames = audit['frames']
    actions = [a[side] or {} for a in audit['commands']]
    rolls = {q['tick']: q['style'] for q in audit['rolls'] if q['side'] == side}
    cutoff = min(r['ticks'], d['tick']+round(24*d['features'][-2]))
    counts['lead'+str(d['lead'])] += 1
    counts['noDeparture'] += int(not d['trips'])
    cutoff = min(cutoff, d.get('stopped', cutoff))
    remaining = {t: left for t, _, _, left, *_ in audit['window']}
    last = d['tick']-1
    for trip in d['trips']:
        out = trip['out']
        if out <= last or frames[out][2] or 'walk' not in actions[out]:
            raise ValueError('Unmatched outward step')
        counts['departures'] += 1
        counts['separated'] += int(frames[out+1][2] > 0)
        fired, back = trip.get('fired'), trip.get('back')
        # Once our own escape takes over, later rolls belong to the retreat.
        flee = r['step'][side].get('retreatTick', r['ticks'])
        stop = min(cutoff, flee) if back is None else back+1
        if back is None and flee < cutoff:
            counts['escapeInterruptions'] += 1
            counts['rollsDuringEscape'] += sum(flee <= t < cutoff for t in rolls)
            if fired is not None and fired >= flee:
                fired = None
        attacks = [t for t in rolls if out <= t < stop]
        counts['noRoll'] += int(not attacks)
        counts['oneRoll'] += int(len(attacks) == 1)
        counts['multiple'] += int(len(attacks) > 1)
        if fired is None:
            counts['unobservedRolls'] += len(attacks)
            if back is not None:
                raise ValueError('Returned without observing a cast')
            continue
        if rolls.get(fired) not in allowed or not out < fired < stop:
            raise ValueError('Launch signal did not match a spell or swing')
        counts['launched'] += 1
        counts[rolls[fired]] += 1
        if back is None:
            counts['interrupted'] += 1
            continue
        if 'walk' not in actions[back] or attacks != [fired]:
            raise ValueError('Return must follow exactly one attack')
        last = back
        counts['returnOrders'] += 1
        counts['immediate'] += int(back == fired+1)
        delay = tuple(next(iter(cmd), 'idle') for cmd in actions[fired+1:back])
        if delay:
            counts['delay_'+'_'.join(delay)] += 1
        # Check the actual next frame even if terminal or the timer has expired.
        if frames[back+1][2] == 0:
            counts['covered'] += 1
            if remaining.get(back+1, 0) > 0:
                counts['coveredWhileFrozen'] += 1
        elif remaining.get(back+1, 0) > 0:
            counts['missedWhileFrozen'] += 1
        else:
            counts['missedAfterThaw'] += 1
        if trip.get('covered') is not None and frames[trip['covered']][2] != 0:
            raise ValueError('False recovery')
    return counts


def verify(rows, side, model):
    ref = rows['previous']
    first = verify_arms(ref, rows, side)
    latest = rows['latest']
    check(ref, latest, side)
    d = decision(latest, side)
    for arm in ('postfreeze', 'press'):
        check_prefix(ref, rows[arm], side, d)
    if not first:
        if d:
            raise ValueError('Unexpected learned choice')
        return
    if not d:
        raise ValueError('Unassigned decision')
    x = np.array(d['features'])
    choice = int(np.argmax(np.asarray(model['weights']) @ x))
    fixed = rows[TIMINGS[choice]]
    if (d != decision(fixed, side) or d['lead'] != LEADS[choice]
            or not same_fight(latest, fixed)):
        raise ValueError('Learned timing did not reproduce its fixed branch')
    if any(confirmed(rows[a], side, d['tick']) != confirmed(ref, side, d['tick']) for a in ARMS):
        raise ValueError('Order differs across branches')
    return d


def labels(row, side, d):
    t = d['tick']
    is_order = confirmed(row, side, t)
    hp = d['hp']
    low = hp is not None and 0 < hp <= 35
    if low != bool(d['features'][1]):
        raise ValueError('HP label disagreement')
    flags = (True, low, is_order, low and is_order, d['features'][2], d['features'][4], not is_order)
    return [k for k, ok in zip(LABELS, flags, strict=True) if ok]


def metrics(m, row, c, t, ref, *, allowed=('flames', 'melee')):
    s = m['side']
    active = {k: v for k, v in frozen_ticks(row, s).items() if k >= t}
    window = exchange(row, s, t)
    counts = Counter(window)
    counts.update(net24=window['dealt24']-window['taken24'])
    for key in ('fights', 'wins', 'survived', 'foeExit', 'ownExit', 'retreatDraw', 'draws'):
        counts[key] = c[key]
    counts.update(excursions(row, s, allowed))
    cycles = compare_cycles(active, ref)
    counts.update(commonTicks=cycles['commonTicks'],
                  ownDelta=cycles['ownSelected']-cycles['ownPressure'],
                  enemyDelta=cycles['enemySelected']-cycles['enemyPressure'])
    # Split by remaining freeze time. Use identical ticks on both sides.
    shared = set(active) & set(ref)
    last = {t for t in shared if ref[t]['left'] <= 4}
    counts['lastTicks'] = len(last)
    for key, label in [('attackCycles', 'own'), ('enemyCycles', 'enemy')]:
        counts[label+'Last'] = sum(active[t][key] for t in last)
        counts[label+'LastDelta'] = sum(active[t][key]-ref[t][key] for t in last)
    counts['readyLast'] = sum(active[t]['readyWithoutRoll'] for t in last)
    counts['stackedLast'] = sum(active[t]['occupied'] for t in last)
    return counts


def panel(root, stage):
    first, count = CASES[stage]
    model = load(root/'strike-model.json')
    main = stage == 'test'
    arms = PANEL if main else ('latest',)
    extra = ('press', *TIMINGS) if main else ('previous', 'postfreeze', 'press', *TIMINGS)
    stream, forced = groups(root, stage), groups(root, stage+'trips')
    scores = {a: Counter() for a in arms}
    strata = {k: {a: Counter() for a in ARMS} for k in LABELS}
    rivals, delays = Counter(), Counter()
    subset, records = [], []
    impacts = 0
    for i, m in enumerate(matches(stage)):
        s = m['side']
        if (m['seed'], s, m['context']) != (first+i//2, i % 2, '50/1/0'):
            raise ValueError('Seed, seat or safety drift')
        rivals[m['rival']] += 1
        delays[m['mobile'][1-s]['reacquire']] += 1
        rows = read_group(stream, arms, i, m)
        totals = {a: outcomes(m, r) for a, r in rows.items()}
        for a in arms:
            scores[a].update(totals[a])
            records.append(dict(seed=m['seed'], side=s, arm=a, counts=totals[a]))
        latest = rows['latest']
        if not latest['audit']['window']:
            if decision(latest, s) or (main and not same_fight(latest, rows['previous'])):
                raise ValueError('Changed without a freeze')
            continue
        impacts += 1
        rows.update(read_group(forced, extra, i, m))
        d = verify(rows, s, model)
        if not d:
            continue
        t = d['tick']
        flags = labels(latest, s, d)
        active = {k: v for k, v in frozen_ticks(rows['previous'], s).items() if k >= t}
        for tick, _, _, left, *_ in rows['previous']['audit']['window']:
            if tick in active:
                active[tick]['left'] = left
        totals.update({a: outcomes(m, rows[a]) for a in extra})
        counts = {a: metrics(m, rows[a], totals[a], t, active) for a in ARMS}
        for name in flags:
            for a in ARMS:
                strata[name][a].update(counts[a])
        subset.append((i//2, flags, counts))
    if (next(stream, None) or next(forced, None) or sum(rivals.values()) != count*2
            or delays != {k: count//2 for k in range(4)} or not subset):
        raise ValueError('Incomplete evaluation')
    result = dict(firstSeed=first, seeds=count, starts=2*count, context='50/1/0',
                  rounds=2*count*len(arms)+impacts*len(extra), delays=delays, rivals=rivals,
                  impacts=impacts, choices=len(subset), strata=strata,
                  contrasts=conditional(subset, count, LABELS))
    if not main:
        return result
    values = {a: rate(scores[a]) for a in PANEL}
    pairs = [(a, b) for a in ('latest', 'previous') for b in PANEL if a != b]
    return dict(training=load(root/'strike-training.json'), panel=result, scores=scores,
                utility=values, previous='previous', best=max(values, key=values.get),
                paired=paired(records, policies=PANEL, pairs=pairs, first=first,
                              count=count, include_utility=True))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--retreat', action='store_true')
    args = parser.parse_args()
    output = panel(args.root, 'retreat' if args.retreat else 'test')
    save(args.root/('strike-retreat.json' if args.retreat else 'strike-results.json'), output)
    print(output.get('utility', output.get('choices')))

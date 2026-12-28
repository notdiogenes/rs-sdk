"""Verify the paired first-return experiment and summarize policy and subset results."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from confirm_escape import paired
from matched_report import groups, rate, read_group, same_fight
from postfreeze_report import compare_cycles, frozen_ticks, outcomes, summarize_ticks
from release_rl import (COUNT, LEARN, PANEL, TEST, TRAIN, check_pair, exchange,
                        load, offer, save, starts)

ARMS = ('previous', 'latest', 'press')
STRATA = ('all', 'low', 'critical', 'retreat', 'both', 'either', 'neither',
          'lowOnly', 'retreatOnly', 'south', 'ordered', 'imminent', 'chosen')
FIELDS = ('wins', 'survived', 'finish', 'foeExit', 'retreatDraw', 'net24')
BASELINE = 'previous'


def strata(d, retreat, chosen):
    """Define groups from decision-time evidence and the reference trajectory only."""
    low, risk = d['low'], d['retreat']
    hp, tick = d['hp'], d['tick']
    if low != (hp is not None and 0 < hp <= 35) or risk != (d['south'] or d['features'][5] >= .15):
        raise ValueError('Cue disagreement')
    flags = (True, low, hp is not None and 0 < hp <= 20, risk, low and risk,
             low or risk, not low and not risk, low and not risk, risk and not low,
             d['south'], retreat is not None and retreat <= tick,
             retreat is not None and tick < retreat <= tick+8, chosen)
    return [k for k, yes in zip(STRATA, flags, strict=True) if yes]


def verify(ref, learner, force, side, model):
    d = offer(ref, side)
    if not d:
        if offer(learner, side) or not same_fight(ref, learner):
            raise ValueError('Unassigned start changed')
        return False
    check_pair(ref, force, side)
    expected = sum(x*w for x, w in zip(d['features'], model['weights'], strict=True)) > 0
    if (offer(learner, side) != dict(d, press=expected)
            or not same_fight(force if expected else ref, learner)):
        raise ValueError('Selector did not reproduce its assigned branch')
    return expected


def at_choice(row, side, d, c):
    result = exchange(row, side, d['tick'])
    result.update(net24=result['dealt24']-result['taken24'], presses=int(d['press']))
    for k in ('wins', 'survived', 'foeExit', 'retreatDraw', 'fights', 'quick', 'draws', 'ownExit'):
        result[k] = c[k]
    return Counter(result)


def counts_at_offer(m, rows, d):
    s = m['side']
    trials = {}
    active = {}
    for arm in ARMS:
        r = rows[arm]
        label = offer(r, s)
        if not label or label['tick'] != d['tick']:
            raise ValueError('Mismatched decision clock')
        trials[arm] = at_choice(r, s, label, outcomes(m, r))
        active[arm] = {t: frame for t, frame in frozen_ticks(r, s).items() if t >= d['tick']}
        trials[arm].update(summarize_ticks(active[arm]))
    for arm in ARMS[1:]:
        cycles = compare_cycles(active[arm], active[BASELINE])
        trials[arm].update(commonTicks=cycles['commonTicks'],
                           ownDelta=cycles['ownSelected']-cycles['ownPressure'],
                           enemyDelta=cycles['enemySelected']-cycles['enemyPressure'])
    return trials


def collect(root, model, stress=False):
    if stress:
        from release_stress import COUNT as count, FIRST as first, matches
        cases, arms, stage = matches(), (BASELINE,), 'stress'
    else:
        first, count = TEST, COUNT
        cases, arms, stage = starts(TEST, COUNT), PANEL, 'test'
    stream = groups(root, stage)
    forced = groups(root, 'stressfork' if stress else 'testpress')
    grouped = {k: {a: Counter() for a in ARMS} for k in STRATA}
    totals = defaultdict(Counter)
    subset, records = [], []
    counts, delays, rivals = Counter(), Counter(), Counter()
    for i, m in enumerate(cases):
        s = m['side']
        if (m['seed'], s, m['context']) != (first+i//2, i % 2, '50/1/0'):
            raise ValueError('Panel drift')
        delays[m['mobile'][1-s]['reacquire']] += 1
        rivals[m['rival']] += 1
        rows = read_group(stream, arms, i, m)
        ref = rows[BASELINE]
        d = offer(ref, s)
        if d:
            rows.update(read_group(forced, ('latest', 'press') if stress else ('press',), i, m))
        elif stress:
            # Stress replays are conditional. Never count duplicated paths as fresh fights.
            continue
        chosen = verify(ref, rows['latest'], rows.get('press'), s, model)
        if not stress:
            for arm in (*PANEL, 'press'):
                # For unconditional pressure diagnostics reuse the parent only
                # on starts where the decision is never reached.
                c = outcomes(m, rows.get(arm, ref))
                totals[arm].update(c)
                records.append(dict(arm=arm, seed=m['seed'], side=s, counts=c))
        if not d:
            continue
        retreat = ref['step'][1-s].get('retreatTick')
        if any((r['step'][1-s].get('retreatTick', d['tick']+1) <= d['tick'])
               != (retreat is not None and retreat <= d['tick']) for r in (rows[a] for a in ARMS)):
            raise ValueError('Retreat timing drift before intervention')
        labels = strata(d, retreat, chosen)
        counters = counts_at_offer(m, rows, d)
        # These labels are retrospective only. Record how often a cue covers
        # an order already sent and a first order still to come.
        for event in ('ordered', 'imminent'):
            if event in labels:
                counts[event+'WithCue'] += int(d['retreat'])
                counts[event+'WithLow'] += int(d['low'])
        counts['choices'] += 1
        counts['presses'] += chosen
        counts['changedOutcome'] += int(rows['latest']['dead'] != ref['dead']
                                        or rows['latest']['outcome'] != ref['outcome'])
        for label in labels:
            for arm, c in counters.items():
                grouped[label][arm].update(c)
        subset.append((i//2, labels, counters))
    if (next(stream, None) or next(forced, None) or sum(rivals.values()) != count*2
            or delays != {d: count//2 for d in range(4)} or not subset):
        raise ValueError('Missing opportunities or incomplete test')
    summary = dict(firstSeed=first, seeds=count, starts=2*count, counts=counts,
                   rounds=2*count*len(arms)+len(subset)*(2 if stress else 1),
                   delays=delays, opponents=rivals, strata=grouped,
                   contrasts=conditional(subset, count))
    return summary, totals, records


def conditional(subset, count, strata=STRATA, *, arms=ARMS,
                pairs=(('latest', BASELINE), ('press', BASELINE), ('latest', 'press'))):
    """Paired percentage-point changes on identical opportunities.

    Count parent seeds with opportunities once even if both seats qualify.
    A small stratum gets raw counts only. Never divide by zero in a draw.
    """
    result = {}
    rng = np.random.default_rng(235)
    for name in strata:
        group = [(i, c) for i, labels, c in subset if name in labels]
        seeds = sorted(set(i for i, _ in group))
        if not seeds:
            continue
        result[name] = dict(uniqueSeeds=len(seeds))
        # Resample full seed blocks. Keep both seats and all branches together.
        cells = np.zeros((count, 1+len(arms)*len(FIELDS)))
        for i, row in group:
            cells[i] += [1]+[row[a][k] for a in arms for k in FIELDS]
        draws = []
        if len(seeds) >= 20:
            for _ in range(50):
                ids = rng.integers(count, size=(200, count))
                weights = np.bincount((ids+count*np.arange(200)[:, None]).ravel(),
                                      minlength=count*200).reshape(200, count)
                draws.append(weights[:, seeds] @ cells[seeds])
        for a, b in pairs:
            pair = result[name][a+'-'+b] = {}
            for key in ('wins', 'survived', 'finish', 'foeExit'):
                diff = [c[a][key]-c[b][key] for _, c in group]
                pair[key] = dict(gained=diff.count(1), lost=diff.count(-1))
            if draws:
                totals = np.vstack(draws)
                if not totals[:, 0].min():
                    raise ValueError('Empty conditional sample')
                rates = (totals[:, 1:]/totals[:, :1]).reshape(len(totals), len(arms), len(FIELDS))
                delta = rates[:, arms.index(a)]-rates[:, arms.index(b)]
                values = {k if k == 'net24' else k+'PP': delta[:, j]*(1 if k == 'net24' else 100)
                          for j, k in enumerate(FIELDS)}
                values['score'] = delta[:, 0]+.8*delta[:, 1]
                pair['interval95'] = {k: np.quantile(v, [.025, .975]).round(6).tolist() for k, v in values.items()}
    return result


def report(root):
    training, model = load(root/'release-training.json'), load(root/'release-model.json')
    if training['firstSeed'] != TRAIN or training['seeds'] != LEARN or TRAIN+LEARN > TEST:
        raise ValueError('Training overlap')
    standard, counts, records = collect(root, model)
    pressure = counts.pop('press')
    values = {a: rate(c) for a, c in counts.items()}
    pairs = [(a, b) for a in ('latest', 'previous') for b in (*PANEL, 'press') if a != b]
    comparisons = paired(records, policies=(*PANEL, 'press'), pairs=pairs, first=TEST, count=COUNT, include_utility=True)
    return dict(training=training, panel=standard, scores=counts, utility=values, context='50/1/0',
                previous=BASELINE, best=max(values, key=values.get), alwaysPress=pressure, paired=comparisons)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--stress', action='store_true', help='Only aggregate the separate stress panel')
    args = parser.parse_args()
    if args.stress:
        result, _, _ = collect(args.root, load(args.root/'release-model.json'), True)
        save(args.root/'release-stress.json', result)
        print(result['counts'])
    else:
        result = report(args.root)
        save(args.root/'release-results.json', result)
        print(result['utility'], result['panel']['counts'])

"""Reconcile each cast intent with visible actions, rune spend, rolls and outcomes."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path

from combat_metrics import Frame, roll_stats
from confirm_escape import paired
from intercept import comparison, metrics, save, score
from matched_report import first_difference, groups, rate, read_group, rounded
from queue_study import COUNT, FIRST, MODELS, PANEL, STRATEGIES, decision, starts

IMPACT = Frame._fields.index('impact')
CONTRASTS = [('retry', 'latest'), ('delay', 'latest'), ('retry', 'delay')]
# Keep the original models in the ranking. Timing variants are separate experiments.
PAIRS = CONTRASTS + [(a, b) for a in ('latest', 'early', 'full', 'retry', 'delay')
                     for b in MODELS if a != b and (a, b) not in CONTRASTS and (b, a) not in CONTRASTS]
SUMMARY = ('fights', 'wins', 'survived', 'impacts', 'converted', 'quick', 'hits', 'received',
           'intents', 'commands', 'bindRolls', 'retry', 'dealt', 'receivedDamage')


def commands(row, side):
    return [c[side] or {} for c in row['audit']['commands']]


def check_execution(row, side, strategy):
    log = row['freezeLog']
    q = log.get('queue', {})
    start = log.get('tick')
    a = row['audit']
    cmd = commands(row, side)
    casts = [t for t, c in enumerate(cmd) if c.get('component') == 1592]
    rolls = [r for r in a['rolls'] if r['side'] == side and r['style'] == 'bind']
    stats = row['stats'][side]
    if (len(rolls) > 1 or stats['casts'] != len(rolls) or len(rolls) > len(casts)
            or stats['impacts'] > sum(r['accurate'] for r in rolls)
            or stats['impacts'] != sum(f[IMPACT] for f in a['frames'])):
        raise ValueError('Inconsistent Entangle rolls, rune spend or impacts')
    if strategy in STRATEGIES:
        if bool(q) != (start is not None) or casts != [q[k] for k in ('first', 'retry') if k in q]:
            raise ValueError('Intent / dispatch mismatch')
        if start is not None:
            if strategy != 'delay' and q.get('first') != start:
                raise ValueError('Missing initial cast')
            if strategy == 'delay' and q['estimate'] == 0 and q.get('first') != start:
                raise ValueError('Unexpected deferral')
    elif casts != ([] if start is None else [start]):
        raise ValueError('Frozen policy changed its cast count')
    if any(not (start <= t < start+6) or not Frame(*a['frames'][t]).bind for t in casts):
        raise ValueError('Outside the one eligible cast window')
    if 'retry' in q:
        t = q['retry']
        p = q.get('prayer')
        if (strategy != 'retry' or p is None or not start < p < t or cmd[p].get('pray') not in (12, 13, 14)
                or any(f[IMPACT] for f in a['frames'][:t+1])):
            raise ValueError('Retry without a prior protection switch')
    if rolls and rolls[0]['tick'] < casts[-1]:
        raise ValueError('Cast after rune consumption')
    return casts, rolls


def verify_strategies(rows, side):
    ref = rows['latest']
    intent = ref['freezeLog']
    tick = intent.get('tick')
    for arm in STRATEGIES:
        row = rows[arm]
        log = row['freezeLog']
        if log.get('tick') != tick:
            raise ValueError('Changed intent tick')
        changed = first_difference(ref, row, side)
        if tick is None:
            if changed is not None:
                raise ValueError('Diverged without a cast intent')
            continue
        q = log['queue']
        if (q['estimate'] != intent['queue']['estimate'] or log['features'] != intent['features']
                or not row['audit'].get('prefix') or row['audit']['prefix'] != ref['audit']['prefix']
                or row['audit']['frames'][:tick+1] != ref['audit']['frames'][:tick+1]):
            raise ValueError('Different visible history or pre-cast state')
        expected = q.get('retry') if arm == 'retry' else tick if arm == 'delay' and q['estimate'] else None
        if changed != expected:
            raise ValueError('First difference was not the assigned timing intervention')
        if changed is not None:
            a = ref['audit']['commands'][changed][side]
            b = row['audit']['commands'][changed][side]
            if (arm == 'delay' and b is not None) or (arm == 'retry' and a is not None):
                raise ValueError('Overwrote a higher-priority input')


def reference_group(row, side):
    """Define strata once, before examining alternate trajectories."""
    t = row['freezeLog'].get('tick')
    if t is None:
        return 'noIntent'
    delay = Frame(*row['audit']['frames'][t]).delay
    if not delay:
        return 'ready'
    next_action = next((p[side] for p in row['audit']['commands'][t+1:t+delay+1] if p[side]), {})
    if 'pray' in next_action:
        return 'prayer'
    return 'otherInput' if next_action else 'quiet'


def measure(m, row, arm):
    side = m['side']
    a = row['audit']
    casts, binds = check_execution(row, side, arm)
    c = metrics(score(m, row))
    log = row['freezeLog']
    q = log.get('queue', {})
    t = log.get('tick')
    own, foe = row['landed'][::1-2*side]
    protection = roll_stats(a['rolls'], side)
    c.update(ticks=row['ticks'], deaths=int(row['dead'][side]), exits=int(row['outcome'] == 'exit'),
             dealt=sum(v for _, v in own), receivedDamage=sum(v for _, v in foe),
             incoming=protection['in_rolls'], protected=protection['in_protected'],
             exposure=protection['unprotectedExposure'], meals=len(a['meals']),
             prayerSpent=a['frames'][0][5]-a['frames'][-1][5],
             intents=int(t is not None), commands=len(casts), sent=int(bool(casts)),
             expired=int(t is not None and not casts), retry=int(len(casts) == 2),
             bindRolls=len(binds), natureRunes=4*len(binds), noRoll=int(t is not None and not binds),
             splash=sum(not r['accurate'] for r in binds), rejected=int(bool(a['rejected'])),
             accurateNoImpact=sum(r['accurate'] for r in binds)-c['impacts'])
    if t is None:
        return c
    initial = Frame(*a['frames'][t])
    c['cooling'] += 1-initial.ready
    if q:
        delta = q['estimate'] - initial.delay
        c['exact' if not delta else 'earlyEstimate' if delta < 0 else 'lateEstimate'] += 1
        c['absError'] += abs(delta)
        c['missedCooldown'] += int(q['estimate'] == 0 and initial.delay > 0)
        c['falseCooldown'] += int(q['estimate'] > 0 and initial.delay == 0)
        c['switchSeen'] += int('prayer' in q)
        c['deferred'] += int(arm == 'delay' and q['estimate'] > 0)
    if casts:
        c['inputDelay'] += casts[0]-t
        c['lastReady'] += Frame(*a['frames'][casts[-1]]).ready
    if binds:
        c['rollDelay'] += binds[0]['tick']-t
        c['retryRolled'] += int(len(casts) == 2)
        c['retryImpact'] += int(len(casts) == 2 and c['impacts'])
    c['dealt8'] += sum(v for u, v in own if t < u <= t+8)
    c['taken8'] += sum(v for u, v in foe if t < u <= t+8)
    return c


def collect_counts(root):
    panel, forced = groups(root, 'panel'), groups(root, 'forced')
    totals = defaultdict(lambda: defaultdict(Counter))
    records = defaultdict(list)
    delays = Counter()
    choices = Counter()
    overlap = defaultdict(Counter)
    for i, m in enumerate(starts(FIRST, COUNT)):
        side = m['side']
        if (m['seed'], side, m['context']) != (FIRST+i//2, i % 2, '50/1/0'):
            raise ValueError('Panel drift')
        delays[m['mobile'][1-side]['reacquire']] += 1
        ordinary = read_group(panel, PANEL, i, m)
        offer = decision(ordinary['latest'], side)
        choices[offer['choice'] if offer else 'none'] += 1
        cases = {'panel': ordinary}
        if offer:
            probe = read_group(forced, STRATEGIES, i, m)
            for arm, row in probe.items():
                if decision(row, side) != dict(offer, choice='bind') or row['freezeLog']['tick'] != offer['tick']:
                    raise ValueError('Different forced interception')
                if (row['audit']['commands'][:offer['tick']] != ordinary[arm]['audit']['commands'][:offer['tick']]
                        or row['audit']['frames'][:offer['tick']+1] != ordinary[arm]['audit']['frames'][:offer['tick']+1]):
                    raise ValueError('Changed path before forced bind')
            cases['forced'] = probe
        for stage, rows in cases.items():
            verify_strategies(rows, side)
            group = reference_group(rows['latest'], side)
            a, b = rows['retry'], rows['delay']
            joint = overlap[stage]
            if a['audit']['commands'] != b['audit']['commands']:
                joint['differentCommands'] += 1
            if (a['hp'], a['dead'], a['ticks'], a['outcome']) != (b['hp'], b['dead'], b['ticks'], b['outcome']):
                joint['differentEnd'] += 1
            if group != 'noIntent':
                statuses = [bool(rows[x]['stats'][side]['casts']) for x in STRATEGIES]
                joint['rolls_' + ''.join(str(int(v)) for v in statuses)] += 1
                for arm in ('retry', 'delay'):
                    if statuses[0] != bool(rows[arm]['stats'][side]['casts']):
                        joint[arm+('Lost' if statuses[0] else 'Recovered')] += 1
            for arm, row in rows.items():
                c = measure(m, row, arm)
                if arm in STRATEGIES:
                    c['changed'] += int(row['audit']['commands'] != rows['latest']['audit']['commands'])
                    totals[stage+'/'+group][arm].update(c)
                totals[stage][arm].update(c)
                brief = {k: c[k] for k in SUMMARY}
                totals[stage+'/opponent/'+m['rival']][arm].update(brief)
                records[stage].append(dict(arm=arm, seed=m['seed'], side=side, counts=brief, group=group))
        if (i+1) % 384 == 0:
            print(i+1, 'starts reconciled', flush=True)
    if next(panel, None) or next(forced, None) or delays != {d: COUNT//2 for d in range(4)}:
        raise ValueError('Unexpected extra row or unbalanced panel')
    return totals, records, delays, choices, overlap


def operational(rows):
    """Clustered differences for execution and the reference prayer subset.

    Include every parent seed. The subset can have no current impacts, so
    only use intents or starts as denominators here.
    """
    import numpy as np
    cells = {a: np.zeros((COUNT, 8)) for a in STRATEGIES}
    for r in rows:
        if r['arm'] not in STRATEGIES:
            continue
        c = r['counts']
        p = r['group'] == 'prayer'
        cells[r['arm']][r['seed']-FIRST] += [1, c['intents'], c['bindRolls'], c['receivedDamage'],
                                            p, p*c['bindRolls'], p*c['wins'], p*c['survived']]
    rng = np.random.default_rng(235)
    pieces = {a: [] for a in STRATEGIES}
    for _ in range(50):
        ids = rng.integers(COUNT, size=(200, COUNT))
        # Multiplicities avoid expanding a second axis of paired observations.
        weights = np.bincount((ids+COUNT*np.arange(200)[:, None]).ravel(),
                              minlength=200*COUNT).reshape(200, COUNT).astype(float)
        for a, table in cells.items():
            pieces[a].append(weights @ table)
    estimates = {}
    for a, chunks in pieces.items():
        n, intents, rolls, harm, prayers, hits, wins, lived = np.vstack(chunks).T
        if min(n.min(), intents.min(), prayers.min()) <= 0:
            raise ValueError('Empty bootstrap denominator')
        estimates[a] = dict(rollPP=100*rolls/intents, harm=harm/n,
                            prayerRollPP=100*hits/prayers, prayerWinPP=100*wins/prayers,
                            prayerSurvivalPP=100*lived/prayers, prayerUtility=(wins+.8*lived)/prayers)
    return {f'{a}-{b}': {k: np.quantile(v-estimates[b][k], [.025, .975]).round(6).tolist()
                         for k, v in estimates[a].items()} for a, b in CONTRASTS}

def compare_offers(rows):
    """Same starts, but preserve the unforced model's choice and current timing."""
    selected = {(r['seed'], r['side']) for r in rows['forced']}
    natural = [dict(r, arm='natural') for r in rows['panel']
               if r['arm'] == 'latest' and (r['seed'], r['side']) in selected]
    if not natural or len(natural) != len(selected):
        raise ValueError('Unmatched first signal')
    counts = Counter()
    for r in natural:
        counts.update(r['counts'])
    intervals = paired(natural + rows['forced'], policies=('natural', *STRATEGIES),
                       count=COUNT, first=FIRST, pairs=[(a, 'natural') for a in STRATEGIES],
                       include_utility=True)
    return dict(counts=counts, utility=rate(counts), paired=intervals)


def summarize(root):
    totals, rows, delays, choices, overlap = collect_counts(root)
    models = {a: totals['panel'][a] for a in MODELS}
    values = {a: rate(c) for a, c in models.items()}
    result = dict(context='50/1/0', firstSeed=FIRST, seeds=COUNT, delays=dict(delays), choices=dict(choices),
                  scores=rounded(models), previous='early', best=max(values, key=values.get), utility=values)
    for stage, arms, pairs in [('panel', PANEL, PAIRS), ('forced', STRATEGIES, CONTRASTS)]:
        counts = totals[stage]
        values = {a: rate(counts[a]) for a in STRATEGIES}
        result[stage] = dict(rounds=len(rows[stage]), counts=rounded(counts), strategyUtility=values,
                             overlap=dict(overlap[stage]),
                             bestStrategy=max(values, key=values.get),
                             groups={k[len(stage)+1:]: rounded(v) for k, v in sorted(totals.items())
                                     if k.startswith(stage+'/')},
                             paired=paired(rows[stage], policies=arms, count=COUNT, first=FIRST,
                                           pairs=pairs, include_utility=True),
                             execution95=operational(rows[stage]))
    result['unforcedAtSignal'] = compare_offers(rows)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    report = summarize(args.root)
    save(args.root/'queue-results.json', report)
    print(comparison(report))

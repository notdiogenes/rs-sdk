"""Referee-only measurements for safety-50 post-freeze experiments."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from combat_metrics import Frame
from confirm_escape import paired
from intercept import metrics
from matched_report import groups, rate, read_group, same_fight
from postfreeze import (CONTROLS, COUNT, OPTIONS, PANEL, TEST, TRAIN, check_impact, check_omit,
                        choice, load, save, score, starts)
from queue_report import check_execution

# Disjoint accounting by executed attack, observed motion, then input.
# Occupancy (e.g. standing under the opponent) is an independent axis.
CATEGORIES = ('attacking', 'moving', 'requesting', 'defending', 'preparing', 'idle')


def category(attacked, moved, command):
    if attacked:
        return 'attacking'
    if moved:
        return 'moving'
    if not command:
        return 'idle'
    if 'attack' in command or 'cast' in command:
        return 'requesting'
    if 'pray' in command or 'eat' in command:
        return 'defending'
    return 'preparing'


def cycles(row, side):
    """Each attack tick counts once, including dual dagger accuracy rolls."""
    return {r['tick'] for r in row['audit']['rolls'] if r['side'] == side}


def frozen_ticks(row, side):
    audit = row['audit']
    window = audit['window']
    if not window:
        return {}
    impact = window[0][0]
    if ([v[0] for v in window] != list(range(impact, min(impact+24, row['ticks'])+1))
            or not Frame(*audit['frames'][impact]).impact):
        raise ValueError('Bad impact boundary')
    active = {}
    attacks, enemy = cycles(row, side), cycles(row, 1-side)
    for now, nxt in zip(window, window[1:]):
        t, ready, other, left, x, _ = now
        frame = Frame(*audit['frames'][t])
        if ready != frame.ready:
            raise ValueError('Wrong seat or readiness')
        if left <= 0 or frame.gap > 10:
            continue
        cmd = audit['commands'][t][side] or {}
        stacked = frame.gap == 0
        moved = (x, frame.z) != (nxt[4], Frame(*audit['frames'][t+1]).z)
        hit, reply = t in attacks, t in enemy
        kind = category(hit, moved, cmd)
        active[t] = Counter(activeTicks=1, occupied=int(stacked), stepped=int(moved),
                            walkOrders=int('walk' in cmd), stationary=int(not moved),
                            attackCycles=int(hit), enemyCycles=int(reply),
                            readyTicks=ready, readyRoll=ready*hit, enemyReady=other, enemyReadyRoll=other*reply,
                            readyStacked=ready*stacked, enemyReadyStacked=other*stacked,
                            idleStacked=int(stacked and kind == 'idle'))
        active[t][kind] = 1
        if ready and not hit:
            active[t]['readyWithoutRoll'] = 1
            active[t]['ready_'+kind] = 1
        if other and not reply:
            active[t]['enemyReadyWithoutRoll'] = 1
            active[t]['enemyIdleStacked'] = int(stacked)
    return active


def summarize_ticks(ticks):
    c = Counter()
    for counts in ticks.values():
        c.update(counts)
    if (sum(c[key] for key in CATEGORIES) != c['activeTicks']
            or c['readyRoll'] + c['readyWithoutRoll'] != c['readyTicks']
            or c['enemyReadyRoll'] + c['enemyReadyWithoutRoll'] != c['enemyReady']):
        raise ValueError('Unbalanced cycle accounting')
    return c


def outcomes(m, row):
    side = m['side']
    enemy = 1-side
    a = row['audit']
    r = score(m, row)
    c = metrics(r)
    terminal = Frame(*a['frames'][-1])
    exit_ = row['outcome'] == 'exit'
    fled = row['step'][enemy].get('retreatTick') is not None
    c.update(net=c['damage']-c['taken'], foeExit=int(exit_ and terminal.foe_z < 3520),
             ownExit=int(exit_ and terminal.z < 3520), exits=int(exit_), retreatOrder=int(fled),
             retreatDraw=int(fled and row['outcome'] == 'draw'), deaths=int(row['dead'][side]))
    if c['impacts'] != bool(a['window']):
        raise ValueError('Missing window')
    if r['impact'] is not None and r['impact'] != a['window'][0][0]:
        raise ValueError('Unmatched visible impact')
    if c['impacts'] and not c['survived'] and c['wins']:
        raise ValueError('Death counted as win')
    if row['freezeLog'].get('queue'):
        casts, rolls = check_execution(row, side, 'retry')
        c.update(commands=len(casts), retries=int(len(casts) == 2), bindRolls=len(rolls),
                 retryImpacts=int(len(casts) == 2 and c['impacts']))
    return c


def compare_cycles(selected, pressure):
    """Same-clock comparison. Trim both arms to the intersection of live frozen ticks."""
    common = set(selected) & set(pressure)
    c = Counter(commonTicks=len(common))
    for key, name in [('attackCycles', 'own'), ('enemyCycles', 'enemy')]:
        observed = sum(selected[t][key] for t in common)
        baseline = sum(pressure[t][key] for t in common)
        c[name+'Selected'] = observed
        c[name+'Pressure'] = baseline
        # Pair totals within one fight first so shifted attacks cancel.
        c[name+'Fewer'] = max(0, baseline-observed)
        c[name+'More'] = max(0, observed-baseline)
    return c


def retreat_pair(current, omit):
    """Boundary crossings are distinct from retreat commands and separation draws."""
    c = Counter(fights=1)
    for key in ('foeExit', 'retreatDraw', 'retreatOrder', 'wins', 'survived'):
        a, b = current[key], omit[key]
        c[key+'OnlyOmit'] = int(b and not a)
        c[key+'OnlyBind'] = int(a and not b)
        c[key+'Both'] = int(a and b)
        c[key+'Neither'] = int(not a and not b)
    if omit['foeExit'] and not current['foeExit']:
        for key in ('wins', 'deaths', 'draws', 'ownExit'):
            c['prevented_'+key] = current[key]
    return c


def chosen(d, model):
    values = [0.] + [sum(a*b for a, b in zip(w, d['features'], strict=True)) for w in model['weights']]
    return ('pressure', 'tight', 'early', 'adaptive')[values.index(max(values))]


def recovery_group(previous, signal, side):
    """Compare retry and ordinary casting on the same original starts."""
    q = previous['freezeLog'].get('queue', {})
    t = q.get('retry')
    if t is None:
        if not same_fight(previous, signal):
            raise ValueError('Recovery changed play without a retry')
        return 'unchanged', None
    if (previous['audit']['commands'][:t] != signal['audit']['commands'][:t]
            or previous['audit']['frames'][:t+1] != signal['audit']['frames'][:t+1]
            or signal['audit']['commands'][t][side] is not None):
        raise ValueError('Not a matched retry')
    if previous['stats'][side]['impacts']:
        return 'caught', t
    r = next((r for r in previous['audit']['rolls'] if r['side'] == side and r['style'] == 'bind'), None)
    if not r:
        return 'noRoll', t
    return ('accurate' if r['accurate'] else 'splash'), t


def after_retry(row, side, t):
    own, foe = row['landed'][::1-2*side]
    return dict(retryDealt=sum(v for u, v in own if t < u <= t+24),
                retryTaken=sum(v for u, v in foe if t < u <= t+24))


def collect(root, model):
    panel, controls = groups(root, 'test'), groups(root, 'control')
    counts = defaultdict(Counter)
    windows = defaultdict(Counter)
    common = defaultdict(Counter)
    retreats = defaultdict(Counter)
    probes = defaultdict(Counter)
    recovery = defaultdict(lambda: defaultdict(Counter))
    records = []
    delays, options, changes = Counter(), Counter(), Counter()
    by_foe = defaultdict(lambda: defaultdict(Counter))
    for i, m in enumerate(starts(TEST, COUNT)):
        s = m['side']
        if (m['seed'], s, m['context']) != (TEST+i//2, i % 2, '50/1/0'):
            raise ValueError('Held-out panel changed')
        delays[m['mobile'][1-s]['reacquire']] += 1
        rows = read_group(panel, PANEL, i, m)
        ref, learner = rows['previous'], rows['latest']
        check_impact(ref, learner, s)
        decision = choice(learner, s)
        if decision and decision['option'] != chosen(decision, model):
            raise ValueError('Actor and saved weights disagree')
        cases = {}
        for arm, row in rows.items():
            c = cases[arm] = outcomes(m, row)
            counts[arm].update(c)
            by_foe[m['rival']][arm].update(c)
            records.append(dict(arm=arm, seed=m['seed'], side=s, counts=c))
            windows[arm].update(summarize_ticks(frozen_ticks(row, s)))
        group, retry = recovery_group(ref, rows['signal'], s)
        if retry is not None:
            for arm in ('previous', 'latest', 'signal'):
                c = cases[arm]
                for label in ('all', group):
                    recovery[label][arm].update(c)
                    recovery[label][arm].update(after_retry(rows[arm], s, retry))
        if not cases['previous']['impacts']:
            continue
        extra = read_group(controls, CONTROLS, i, m)
        pressure, omit = extra['pressure'], extra['omit']
        check_impact(ref, pressure, s)
        check_omit(ref, omit, s)
        option = decision['option'] if decision else 'ineligible'
        options[option] += 1
        if option == 'adaptive' and not same_fight(ref, learner):
            raise ValueError('Adaptive timing did not reproduce recovery')
        if option == 'pressure' and not same_fight(pressure, learner):
            raise ValueError('Pressure did not reproduce the control')
        changed = learner['audit']['commands'] != ref['audit']['commands']
        changes['commands'] += changed
        changes['damage'] += cases['previous']['net'] != cases['latest']['net']
        changes['end'] += learner['outcome'] != ref['outcome'] or learner['dead'] != ref['dead']
        for arm, row in extra.items():
            cases[arm] = outcomes(m, row)
        plain = frozen_ticks(pressure, s)
        windows['pressure'].update(summarize_ticks(plain))
        for arm in ('latest', 'previous'):
            comparison = compare_cycles(frozen_ticks(rows[arm], s), plain)
            common[arm].update(comparison)
            cases[arm]['ownLost'] = comparison['ownPressure']-comparison['ownSelected']
            cases[arm]['enemyDenied'] = comparison['enemyPressure']-comparison['enemySelected']
            retreats[arm].update(retreat_pair(cases[arm], cases['omit']))
        for arm in ('previous', 'latest', *CONTROLS):
            c = cases[arm]
            probes[arm].update(c)
            probes[arm+'/'+option].update(c)
            if arm in CONTROLS:
                records.append(dict(arm=arm, seed=m['seed'], side=s, counts=c))
        if cases['latest']['retryImpacts']:
            for arm in ('latest', 'previous', 'omit'):
                probes[arm+'/recovered'].update(cases[arm])
    if (next(panel, None) or next(controls, None) or delays != {d: COUNT//2 for d in range(4)}
            or not sum(options.values()) or counts['latest']['impacts'] != sum(options.values())):
        raise ValueError('Panel alignment')
    return dict(scores=counts, frozen=windows, vsPressure=common, vsOmit=retreats, atImpact=probes,
                byOpponent=by_foe, recovery=recovery, decisions=options, changed=changes, delays=delays), records


def bootstrap_weights():
    """Multiplicities of seeds, never individual fighters, in each clustered draw."""
    rng = np.random.default_rng(235)
    for _ in range(50):
        ids = rng.integers(COUNT, size=(200, COUNT))
        yield np.bincount((ids+COUNT*np.arange(200)[:, None]).ravel(),
                          minlength=200*COUNT).reshape(200, COUNT).astype(float)


def damage_intervals(records):
    """Paired bootstrap on seed, with a new denominator on every draw."""
    keys = (*PANEL, 'pressure')
    fields = ['impacts', 'damage', 'taken']
    cells = {a: np.zeros((COUNT, len(fields))) for a in keys}
    for r in records:
        if r['arm'] in cells:
            cells[r['arm']][r['seed']-TEST] += [r['counts'][k] for k in fields]
    draws = {a: [] for a in keys}
    for w in bootstrap_weights():
        for arm, a in cells.items():
            n, dealt, taken = (w @ a).T
            if not n.min():
                raise ValueError('Empty impact sample')
            draws[arm].append((dealt-taken)/n)
    values = {arm: np.concatenate(pieces) for arm, pieces in draws.items()}
    return {f'latest-{k}': np.quantile(values['latest']-v, [.025, .975]).round(6).tolist()
            for k, v in values.items() if k != 'latest'}


def control_intervals(records):
    """Differences on reference impacts only. The no-bind branch has no impacts."""
    columns = ('fights', 'wins', 'survived', 'foeExit', 'retreatDraw',
               'ownLost', 'enemyDenied')
    tables = {arm: np.zeros((COUNT, len(columns))) for arm in ('latest', 'previous', *CONTROLS)}
    for r in records:
        arm, c = r['arm'], r['counts']
        if arm in tables and (arm in CONTROLS or c['impacts']):
            tables[arm][r['seed']-TEST] += [c.get(k, 0) for k in columns]
    if any(not np.array_equal(t[:, 0], tables['latest'][:, 0]) for t in tables.values()):
        raise ValueError('Unmatched control starts')
    deltas = defaultdict(list)
    for w in bootstrap_weights():
        for arm in ('latest', 'previous'):
            n = w @ tables[arm][:, :1]
            if not n.min():
                raise ValueError('Empty paired sample')
            for base in CONTROLS:
                d = w @ (tables[arm]-tables[base])/n
                deltas[arm+'-'+base].append(d)
    return {key: {name: np.quantile(np.vstack(blocks)[:, j], [.025, .975]).round(6).tolist()
                  for j, name in enumerate(columns)
                  if j and (j < 5 or key.endswith('-pressure'))}
            for key, blocks in deltas.items()}


def report(root):
    training, model = load(root/'postfreeze-training.json'), load(root/'postfreeze-model.json')
    if training['firstSeed'] != TRAIN or training['seeds'] != COUNT or TRAIN+COUNT > TEST:
        raise ValueError('Overlapping seeds')
    result, records = collect(root, model)
    pairs = [(a, b) for a in ('latest', 'previous') for b in PANEL if a != b]
    values = {a: rate(c) for a, c in result['scores'].items()}
    rows = [r for r in records if r['arm'] in PANEL]
    result.update(training=training, firstSeed=TEST, seeds=COUNT, context='50/1/0',
                  previous='previous', best=max(values, key=values.get), utility=values,
                  rounds=len(records), netPerImpact95=damage_intervals(records), control95=control_intervals(records),
                  paired=paired(rows, policies=PANEL, count=COUNT, first=TEST,
                                pairs=pairs, include_utility=True))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    result = report(args.root)
    save(args.root/'postfreeze-results.json', result)
    print(result['utility'], result['changed'], result['decisions'])

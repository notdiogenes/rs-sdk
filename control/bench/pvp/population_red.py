"""Red population search. Only matched terminal duel returns drive selection."""
from collections import Counter

import numpy as np

ACTIONS = ('whip', 'darts', 'flames', 'switch', 'feint', 'wave')
FEATURES = ('bias', 'foeWhip', 'foeDarts', 'foeStaff', 'melee', 'ranged', 'magic',
            'whip', 'darts', 'staff', 'near', 'far', 'hurt', 'finish', 'weaponChange',
            'prayerChange', 'cast', 'swing', 'hit', 'blocked')


def _policy(matrix):
    return {'weights': np.asarray(matrix, dtype=float).round(5).tolist()}


def baseline():
    return _policy(np.zeros((6, 20)))


def _start(**rules):
    # Inactive rows start below the zero-logit inherited offense. They are
    # still trainable, including biases, in every subsequent generation.
    weights = np.zeros((6, 20))
    weights[:, 0] = -1
    for action, terms in rules.items():
        for feature, value in terms.items():
            weights[ACTIONS.index(action), FEATURES.index(feature)] = value
    return _policy(weights)


def _founders():
    # Priors cover short displays, commitment, mixed casting and different
    # ways to respond to a recent change. Every founder evaluates the live view.
    return {
        'show': _start(feint=dict(swing=1.6, near=.5), whip=dict(darts=.8, near=.8, ranged=.5)),
        'follow': _start(feint=dict(swing=1.7), wave=dict(whip=.8, melee=.8, magic=-2),
                         whip=dict(prayerChange=.7, ranged=.8, magic=.9, near=.5)),
        'react': _start(switch=dict(blocked=.8, prayerChange=.9, weaponChange=.5),
                        whip=dict(near=.7, magic=.7, cast=.45)),
        'range': _start(darts=dict(melee=1.4, darts=.6, ranged=-2, far=-2),
                        flames=dict(far=1.8, staff=.5), whip=dict(near=.9, ranged=.8)),
        'close': _start(whip=dict(near=.7, magic=1, whip=.5, melee=-.8),
                        flames=dict(far=1.6, staff=.5, magic=-1)),
        'end': _start(switch=dict(finish=1.4, prayerChange=.55),
                      wave=dict(melee=.8, finish=1.2, whip=.6, magic=-2)),
        'answer': _start(whip=dict(foeStaff=.65, cast=.6, magic=.8),
                         feint=dict(swing=1.8), flames=dict(foeWhip=.6, melee=.7, near=-.5)),
        'dart': _start(darts=dict(weaponChange=.9, foeStaff=.6, foeDarts=.4, ranged=-2, far=-2),
                       switch=dict(prayerChange=.9, blocked=.7)),
        'cast': _start(wave=dict(whip=.65, blocked=.7, prayerChange=.5, magic=-1.5, swing=-1),
                       whip=dict(near=.55, magic=1.2)),
        'hold': _start(whip=dict(whip=.7, near=.7, blocked=-1), flames=dict(staff=1.2, magic=-1.4),
                       darts=dict(darts=1.3, ranged=-1.3, near=-.4)),
        'counter': _start(switch=dict(hurt=.7, hit=.7, weaponChange=.4),
                          feint=dict(swing=1.5), wave=dict(hit=.6, whip=.65, melee=.55, magic=-2)),
    }


def population(history):
    """Re-test two elites, a crossover, and four mirrored mutation pairs."""
    pool = {'baseline': baseline()}
    if not history:
        return {**pool, **_founders()}

    parents = []
    for generation in reversed(history):
        for elite in generation['elites']:
            if elite not in parents:
                parents.append(elite)
    # Re-enter an earlier champion if distinct, otherwise use a current elite.
    lead = parents[0]
    alternate = next((h['policy'] for h in reversed(history[:-1]) if h['policy'] != lead),
                     parents[1] if len(parents) > 1 else next(p for p in _founders().values() if p != lead))
    pool['incumbent'] = _policy(lead['weights'])
    a = np.asarray(lead['weights'])
    b = np.asarray(alternate['weights'])
    pool['alternate'] = _policy(b)
    pool['cross'] = _policy((a+b)/2)
    rng = np.random.default_rng(235700 + len(history))
    for i, (center, scale) in enumerate(((a, .075), (b, .16), ((a+b)/2, .22), (a, .42))):
        noise = rng.normal(0, scale, (6, 20))
        # Explore a few attack rows at a time as well as whole-policy changes.
        if i in (0, 3):
            noise[rng.choice(6, 3, replace=False)] = 0
        for sign in (1, -1):
            pool[f'm{i}{sign:+}'] = _policy(center + sign*noise)
    return pool


def _trace(row):
    return (tuple(row['dead']), row.get('ticks'), tuple(row.get('direct', ())),
            tuple(row.get('poison', ())), row.get('result'))


def _tally(pairs, control):
    actions = [0]*7
    seats = [0, 0]
    cells, rivals = Counter(), Counter()
    wins = deaths = changed = turns = changes = 0
    signature = []
    for k in sorted(pairs):
        row = pairs[k]
        dead, enemy = row['dead']
        if type(dead) is not bool or type(enemy) is not bool:
            raise ValueError('Bad Red death flags')
        log = row['population']
        hist = log['actions']
        if (len(hist) != 7 or any(type(v) is not int or v < 0 for v in (*hist, log['turns'], log['changes']))
                or sum(hist) != log['turns'] or log['changes'] > max(0, log['turns']-1)):
            raise ValueError('Bad Red action totals')
        turns += log['turns']
        changes += log['changes']
        for j, n in enumerate(hist):
            actions[j] += n
        win = int(not dead and enemy)
        wins += win
        deaths += int(dead)
        gain = 5*win + 4*int(not dead)
        seats[row['side']] += gain
        cells[row['cell']] += gain
        rivals[row['rival']] += gain
        signature.append(_trace(row))
        changed += int(signature[-1] != _trace(control[k]))
    stats = dict(starts=len(pairs), wins=wins, survived=len(pairs)-deaths, deaths=deaths,
                 score5=sum(seats), seats5=seats, cells5=dict(cells), rivals5=dict(rivals),
                 turns=turns, changes=changes, actions=actions, attacks=sum(actions[1:]),
                 changedStarts=changed)
    return stats, tuple(signature)


def select(candidates, rows):
    """Use matched safety-50 returns. Archive challengers separately from the raw winner."""
    controls = [name for name, policy in candidates.items() if policy == baseline()]
    if len(controls) != 1 or len(candidates) < 2:
        raise ValueError('Expected one Red baseline and at least one challenger')
    base, = controls
    groups = {name: {} for name in candidates}
    for r in rows:
        k = (r['cell'], r['rival'], r['seed'], r['side'])
        name = r['candidate']
        if name not in groups or r['side'] not in (0, 1) or k in groups[name]:
            raise ValueError('Unexpected or duplicate Red start')
        groups[name][k] = r
    control = groups[base]
    if not control or any((*k[:3], 1-k[3]) not in control for k in control):
        raise ValueError('Unpaired Red seats')
    scores, traces = {}, {}
    for name, pairs in groups.items():
        if pairs.keys() != control.keys():
            raise ValueError('Unmatched Red starts')
        scores[name], traces[name] = _tally(pairs, control)

    def rank(name):
        stats = scores[name]
        return stats['score5'], min(stats['seats5']), -stats['deaths'], name == base

    ranked = sorted(candidates, key=rank, reverse=True)
    other = [n for n in ranked if n != base]
    active = [n for n in other if scores[n]['attacks']]
    # A selected action can match inherited play. Prefer contenders with
    # observed changes in terminal records, and retain distinct traces only.
    changed = [n for n in active if scores[n]['changedStarts']]
    distinct = {}
    for n in changed or active or other:
        distinct.setdefault(traces[n], n)
    elite_names = list(distinct.values())[:3]
    champ = elite_names[0]
    return dict(champion=champ, winner=ranked[0], baseline=base, policy=candidates[champ],
                scores=scores, eliteNames=elite_names, elites=[candidates[n] for n in elite_names])

"""Population search over one-attack replies to visible changes at safety 50."""
from collections import Counter

import numpy as np

WIDTH = 20
SIZE = 6
# The last three actions are reserved for Red. A negative intercept and
# zero feature weights keep them below the zero score of ordinary play.
MASK = [[-1.] + [0.]*(WIDTH-1) for _ in range(3)]


def baseline():
    return dict(weights=[[0.]*WIDTH for _ in range(6)])


def _policy(active):
    return dict(weights=np.round(active, 5).tolist() + [row.copy() for row in MASK])


def _prior():
    # Start with conservative replies to visible protection and distance.
    # Each row can defer (all scores <= 0), including after a weapon change.
    w = np.zeros((3, WIDTH))
    w[:, 0] = [-1., -.9, -1.]
    w[:, 4:7] = [[-1., .25, .35], [.20, -1., .25], [.35, .20, -1.]]
    w[:, 10:12] = [[.60, -.65], [-.30, -.55], [-.35, .35]]
    w[:, 15] = .15
    w[:, 19] = .65
    return w


def population(history):
    """Replayable elite search. No random draw is made during a fight."""
    rng = np.random.default_rng(23508 + len(history))
    members = {'base': baseline()}
    # Keep prior champions on the new schedule, newest first. Repeated
    # champions cost only one slot. Leave room for two new search directions.
    for i in reversed(range(len(history))):
        champ = history[i]['policy']
        if champ not in members.values() and len(members) < 3:
            members[f'keep{i}'] = champ

    if not history:
        center = _prior()
        members['prior'] = _policy(center)
        spread = np.full_like(center, .23)
    else:
        elite = np.array([p['weights'][:3] for p in history[-1]['elites']])
        # Weight the best new member twice and keep a variance floor even
        # when every elite has identical coefficients on a feature.
        center = (elite.sum(axis=0) + elite[0]) / (len(elite)+1)
        spread = np.clip(elite.std(axis=0), .11, .30)
    # Try both directions about the updated center. With two distinct
    # champions already retained, the last slot is an independent mutation.
    for j in range(SIZE-len(members)):
        if j % 2 == 0:
            change = rng.normal(size=center.shape)*spread
        members[f'try{j}'] = _policy(center + (1 if j % 2 == 0 else -1)*change)
    return members


def _tally(rows):
    counts = Counter()
    seats = [0, 0]
    by_cell, by_rival = Counter(), Counter()
    actions = [0]*7
    signature = []
    for row in rows:
        dead, other = row['dead']
        if type(dead) is not bool or type(other) is not bool:
            raise ValueError('Invalid Blue death flags')
        won = int(other and not dead)
        gain = 5*won + 4*int(not dead)
        seats[row['side']] += gain
        by_cell[row['cell']] += gain
        by_rival[row['rival']] += gain
        log = row['population']
        hist = log['actions']
        if (len(hist) != 7 or any(type(v) is not int or v < 0 for v in hist)
                or sum(hist) != log['turns'] or any(hist[4:])):
            raise ValueError('Wrong action totals or unmasked Blue action')
        counts.update(starts=1, score5=gain, wins=won, deaths=int(dead), turns=log['turns'],
                      changes=log['changes'], attacks=sum(hist[1:]))
        for j, n in enumerate(hist):
            actions[j] += n
        signature.append((dead, other, tuple(hist), row.get('ticks')))
    return dict(counts, seats5=seats, actions=actions, cells5=dict(by_cell),
                rivals5=dict(by_rival)), tuple(signature)


def select(candidates, rows):
    """Compare every entrant on exactly the same opponents, seeds and seats."""
    matches = {name: {} for name in candidates}
    for r in rows:
        name = r['candidate']
        key = r['cell'], r['rival'], r['seed'], r['side']
        if name not in matches or r['side'] not in (0, 1) or key in matches[name]:
            raise ValueError('Duplicate or unexpected Blue start')
        matches[name][key] = r
    controls = [k for k, p in candidates.items() if p == baseline()]
    if len(controls) != 1:
        raise ValueError('Expected exactly one zero baseline')
    base, = controls
    keys = sorted(matches[base])
    if not keys or any((*k[:3], 1-k[3]) not in matches[base] for k in keys):
        raise ValueError('Missing Blue seat')
    scores, signatures = {}, {}
    for name, batch in matches.items():
        if sorted(batch) != keys:
            raise ValueError('Unmatched Blue starts')
        scores[name], signatures[name] = _tally(batch[k] for k in keys)

    def rank(name):
        s = scores[name]
        return s['score5'], min(s['seats5']), -s['deaths'], -s['attacks']

    order = sorted(candidates, key=rank, reverse=True)
    # Only active challengers compete for reproduction when at least one
    # has acted. Keep the best conditional policy even on a silent screen.
    nonzero = [n for n in order if n != base]
    pool = [n for n in nonzero if scores[n]['attacks']] or nonzero
    if not pool:
        raise ValueError('Missing Blue challenger')
    distinct = {}
    for name in pool:
        distinct.setdefault(signatures[name], name)
    elite_names = list(distinct.values())[:3]
    champion = elite_names[0]
    return dict(policy=candidates[champion], champion=champion, winner=order[0],
                baseline=base, scores=scores, eliteNames=elite_names,
                elites=[candidates[n] for n in elite_names])

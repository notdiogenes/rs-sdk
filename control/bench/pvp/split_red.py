"""Independent searches above Red Open for deathmatch and escape at safety 50."""
import json
from pathlib import Path

import numpy as np

import population_red as red

MODEL = Path(__file__).with_name('population-model.json')
SEEDS = {'redDM': 235810, 'redEscape': 235910}


def baseline():
    """The zero action logits defer to the inherited fighter in every state."""
    return red.baseline()


def prior():
    return json.loads(MODEL.read_text())['final']['red']['policy']


def _anchors(role):
    if role == 'redDM':
        # The previous generation-two matrix dropped darts. Explore that
        # branch alongside spell pressure and changes after a visible swing.
        return [
            json.loads(MODEL.read_text())['history']['red'][2]['policy'],
            red._start(feint=dict(swing=2.2), wave=dict(whip=.7, melee=.7, magic=-2),
                       whip=dict(near=.6, ranged=.8, magic=.8)),
            red._start(flames=dict(blocked=.8, melee=.9, staff=.6, magic=-2),
                       whip=dict(near=.7, magic=1.1), feint=dict(swing=1.8)),
            red._founders()['answer'],
        ]
    # Keep inherited pressure while pursuing. Explore local exceptions
    # when the opponent is hurt, recently changed style or protected.
    return [
        red._start(whip=dict(near=.3, magic=.9, ranged=.9), feint=dict(swing=1.7),
                   switch=dict(finish=.8, blocked=.7, far=-1.5)),
        red._start(wave=dict(whip=.5, finish=.6, melee=.7, magic=-2, far=-1),
                   whip=dict(near=.45, prayerChange=.6, magic=.6)),
        red._start(darts=dict(finish=.65, melee=.6, foeStaff=.4, ranged=-2, far=-2),
                   whip=dict(near=.5, ranged=1.1, magic=.7)),
        red._start(switch=dict(blocked=.65, weaponChange=.55, prayerChange=.65, far=-2),
                   feint=dict(swing=1.8), whip=dict(near=.65, magic=.6)),
    ]


def population(role, history):
    """The caller ranks whole duels in this mode at both depths before breeding."""
    if role not in SEEDS:
        raise ValueError('Unknown Red specialist')
    pool = {'neutral': baseline(), 'prior': prior()}
    anchors = _anchors(role)
    if not history:
        pool.update({f'start{i}': p for i, p in enumerate(anchors)})
        centers = (pool['prior'], anchors[0]) if role == 'redDM' else (anchors[0], anchors[1])
    else:
        # Retain the two highest ranked distinct active parents. A previous
        # winner equal to the fixed prior consumes only one population slot.
        last = history[-1]
        options = [last['policy'], last['runner'], *(h['policy'] for h in reversed(history[:-1])), *anchors]
        for policy in options:
            if policy not in pool.values():
                pool[f'keep{len(pool)-2}'] = red._policy(policy['weights'])
            if len(pool) == 4:
                break
        first, second = (np.asarray(last[k]['weights']) for k in ('policy', 'runner'))
        centers = (last['policy'], last['runner'], red._policy((first+second)/2))
    rng = np.random.default_rng(SEEDS[role] + len(history))
    for i, (center, scale) in enumerate(zip(centers, (.085, .17, .28))):
        noise = rng.normal(0, scale, (6, 20))
        if role == 'redEscape':
            noise[:, [10, 11, 13, 19]] *= 2  # gap, finish and protection
        else:
            noise[:, [4, 5, 6, 15, 17]] *= 2  # prayer cues and whip timing
        for sign in (1, -1):
            pool[f'm{i}{sign:+}'] = red._policy(np.asarray(center['weights']) + sign*noise)
    return pool

"""Evolve the frozen Blue event policy against the split Red leagues."""
import json
from pathlib import Path

import numpy as np

from population_blue import baseline as neutral

FROZEN = Path(__file__).with_name('population-model.json')


def baseline():
    return neutral()


def prior():
    """The actual selected fighter, including its three disabled action rows."""
    return json.loads(FROZEN.read_text())['final']['blue']['policy']


def _active(policy):
    w = np.asarray(policy['weights'], dtype=float)
    if w.shape != (6, 20) or not np.isfinite(w).all():
        raise ValueError('Expected six finite Blue action rows of width 20')
    return w[:3]


def population(role, history):
    """Keep the incumbent. Explore three pairs of opposing mutations."""
    if role != 'blue':
        raise ValueError('Expected Blue')
    frozen = prior()
    incumbent = history[-1]['policy'] if history else frozen
    runner = history[-1]['runner'] if history else frozen
    leader, alternate = _active(incumbent), _active(runner)
    rng = np.random.default_rng(236010 + len(history))
    pool = {'neutral': baseline(), 'incumbent': {'weights': [row.copy() for row in incumbent['weights']]}}

    def pair(name, center, change):
        for direction, sign in [('plus', 1), ('minus', -1)]:
            active = (center + sign*change).round(5).tolist()
            pool[name+'_'+direction] = dict(weights=active + [row.copy() for row in frozen['weights'][3:]])

    # Search around the most recent winner without changing its inherited
    # tie behavior or the event controller's one-attack commitment.
    pair('local', leader, rng.normal(0, .055, leader.shape))

    # Recombine the two leading policies and vary only visible health,
    # recent events and the opponent's protection against our current style.
    cue = np.zeros_like(leader)
    cue[:, 12:] = rng.normal(0, .20, cue[:, 12:].shape)
    pair('cue', (leader + alternate)/2, cue)

    # Test the contribution of a single action while keeping the other two
    # unchanged. Start with Flames, which the frozen parent rarely chose.
    action = (2 + len(history)) % 3
    specific = np.zeros_like(leader)
    specific[action] = rng.normal(0, .14, 20)
    specific[action, 0] = .35
    pair('style', leader, specific)
    return pool

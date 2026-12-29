"""Cross-mode Blue population for the 20 visible features in population.ts."""
import json
from pathlib import Path

import numpy as np

from population_blue import baseline

FROZEN = Path(__file__).with_name('split-model.json')


def prior():
    return json.loads(FROZEN.read_text())['final']['blue']['policy']


def _active(policy):
    matrix = np.asarray(policy['weights'], dtype=float)
    if matrix.shape != (6, 20) or not np.isfinite(matrix).all():
        raise ValueError('Malformed Blue parent')
    return matrix[:3]


def population(history):
    """Compare two fixed controls and six candidates under the same controller."""
    rng = np.random.default_rng([235, 47017, len(history)])
    parent = prior()
    leader = _active(history[-1]['policy'] if history else parent)
    alternate = _active(history[-1]['runner'] if history else parent)
    cross = .65*leader + .35*alternate
    pool = {'prior': parent, 'neutral': baseline()}

    def add(name, active):
        policy = dict(weights=active.round(5).tolist() + [row.copy() for row in parent['weights'][3:]])
        if policy in pool.values():
            raise ValueError('Duplicate Blue policy')
        pool[name] = policy

    # Re-test the previous active winner. Initially search near the frozen
    # policy. Use identical perturbations for the two local directions.
    noise = rng.normal(0, .045, leader.shape)
    if history and not np.array_equal(leader, _active(parent)) and np.any(leader):
        add('incumbent', leader)
    else:
        add('localPlus', leader + noise)
    add('localMinus', leader - noise)

    # Test lower intervention rates when hurt, after damage or during a
    # spell. The second alternative keeps pressure against a visible finish.
    defer = cross.copy()
    defer[:, [12, 16, 18]] -= rng.uniform(.12, .50, (3, 3))
    add('recover', defer)
    finish = defer.copy()
    finish[:, 13] += rng.uniform(.24, .56, 3)
    finish[:, 17] -= rng.uniform(.08, .27, 3)
    add('finish', finish)

    # Search independently of health. Favor a change when the equipped
    # style is protected, but penalize attacking into protection directly.
    guard = cross.copy()
    guard[:, 0] -= rng.uniform(.08, .28, 3)
    guard[:, 19] += rng.uniform(.16, .50, 3)
    guard[:, 4:7] -= np.diag(rng.uniform(.2, .5, 3))
    add('blocked', guard)
    # Vary recent signals and range, including the option of staying with
    # inherited offense when the rival has just changed gear or prayer.
    cue = cross.copy()
    cue[:, [10, 11, 14, 15, 16, 18]] += rng.normal(0, .215, (3, 6))
    add('cue', cue)
    return pool

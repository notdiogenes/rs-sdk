"""Frozen opponents for safety-50 Blue training and evaluation."""
from copy import deepcopy
from functools import cache
import json
from pathlib import Path

import blue
import population
import red_open


TRAIN = ('redDM', 'redEscape', 'priorRed', 'redOpen', 'feint', 'field', 'tri', 'mixed', 'bis',
         'frontier', 'rush', 'priorBlue')
TEST = TRAIN[:9]


@cache
def _final(filename):
    model = json.loads(Path(__file__).with_name(filename).read_text())
    if model['safety'] != 50:
        raise ValueError('Wrong sparring checkpoint safety')
    return model['final']


@cache
def _frozen(name, deep, dm):
    if name not in TRAIN:
        raise ValueError(f'Unknown sparring partner {name}')
    if name in ('redDM', 'redEscape', 'priorBlue'):
        # Both specialists keep their own weights even outside their training mode.
        key = 'blue' if name == 'priorBlue' else name
        policy = _final('split-model.json')[key]['policy']
        return population.entrant('blue' if key == 'blue' else 'red', policy, deep, dm)
    if name == 'priorRed':
        return population.entrant('red', _final('population-model.json')['red']['policy'], deep, dm)
    if name == 'redOpen':
        return red_open.policy(deep, dm)
    if name == 'rush':
        return population.base('rush', deep, dm)
    return blue.release(name, deep, dm)


def fighter(name, deep, dm):
    """Provide an isolated pair so callers can detach networks for a batch."""
    return deepcopy(_frozen(name, deep, dm))

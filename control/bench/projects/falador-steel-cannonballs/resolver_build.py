"""Melee baseline for #216 diagnostics. Keep historical campaign fixtures separate."""
from contextlib import contextmanager
from suite import require

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)


@contextmanager
def start_resolver(game, config):
    config['skills'] = {**config.get('skills', {}), **MELEE}
    with game.started(config) as initial:
        levels = {s['name']: s['baseLevel'] for s in initial['skills'] if s['name'] in MELEE}
        require(levels == MELEE and initial['player']['hp'] == 99, 'Expected healthy maxed melee at login')
        yield initial

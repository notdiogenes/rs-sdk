"""Diagnostic C01 overlay for the Dunstan checkpoint, preserving completed scope."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
import dt_realtime_loss as loss
from suite import require

spec = spec_from_file_location('troll_turn_in', HERE.parent / 'adapter.py')
base = module_from_spec(spec)
spec.loader.exec_module(base)
seed_config = base.seed_config
verify_reload = base.verify_reload


def prepare_game(game, case):
    if 'C01' in case['scenarios']:
        return loss.prepare_game(game, HERE / 'engine.mjs', case['fixture']['loss'])
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def exercise(game, case, initial):
    result = base.exercise(game, case, initial)
    if 'C01' not in case['scenarios']:
        return result
    rows = dt.events(game)
    audit = loss.verify(game, rows, case['fixture']['loss'])
    first, second = audit['deaths']
    require(first['inventory'] and first['equipment'] and not second['inventory'] and not second['equipment'],
            'Expected loss of all carried and worn items in first dialogue and no replacements on second life')
    require(not dt.saved(game.directory / 'initial.sav')[2], 'Unexpected banked stock')
    preflight = [i for i, row in enumerate(rows) if row['name'] == 'quest-journal-preflight']
    attempts = []
    for start, end in zip(preflight, preflight[1:] + [len(rows)]):
        segment = rows[start:end]
        journal = next(e for e in segment if e['name'] == 'quest-journal-read' and e['component'] == base.JOURNAL)
        talk = next(e for e in segment if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 1082)
        require('godric' in journal['checkpoints'] and segment.index(journal) < segment.index(talk),
                'Expected rescue check before Dunstan on every life')
        attempts.append(dict(godric=True, talkTick=talk['before']['tick']))
    require(len(attempts) == 3, 'Expected three Dunstan visits')
    result['checks']['visits'] = attempts
    result['faults']['C01'] = audit
    return result

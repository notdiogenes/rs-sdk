"""Interrupt the real cannonball controller after a Dwarf Cannon journal transition.
Run from the repository root on a packed disposable engine. No campaign credit.
"""
import json
from pathlib import Path
import secrets
import shutil
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
from local_game import LocalGame, digest, stop
from suite import require, write
from support import counts, saved, seed_config, tile

TASK = 'control/tasks/make-cannonballs-falador.ts'
JOURNAL = 7356
TARGET = {'RS_ACTIVITY_BANK_TARGET': '4'}
# Quest 1, all six railing bits set. No ammo mould or notes.
CONFIG = seed_config({'fixture': {'start': 'bank', 'product': 'cannonballs', 'bank': {2353: 1},
                     'skills': {'Hitpoints': 60, 'Defence': 60, 'Attack': 60, 'Strength': 60},
                     'varps': {0: 1, 1: 63 << 5}}})


def run_until_watchtower(game, initial, resume, result):
    log = 'resume.log' if resume else 'task.log'
    require(initial['questJournal'].get(str(JOURNAL)) == 'in-progress', 'Expected an in-progress journal')
    require(not counts(initial['inventory'])[4], 'Mould already carried')
    process = game.start_script(TASK, env=TARGET, log=log)
    stages, journal, shortage = [], [], False
    with (game.directory / log).open() as stream:
        while True:
            position = stream.tell()
            line = stream.readline()
            if not line.endswith('\n'):
                require(process.poll() is None, f'Unexpected controller exit. Inspect {log}')
                stream.seek(position)
                time.sleep(.05)
                continue
            if not line.startswith('[rs-activity-audit] '):
                continue
            event = json.loads(line.partition('] ')[2])
            name = event['name']
            if name == 'falador-batch':
                shortage = event['batch'].get('reason') == 'missing-mould' and event.get('target') == 4
            if name in ('shopBuy', 'falador-furnace', 'falador-finish'):
                raise ValueError(f'Premature action {name}')
            if name == 'quest-journal-read' and event.get('component') == JOURNAL and event['outcome'] == 'complete':
                journal.append(event['tail'])
            if event['kind'] != 'phase' or not name.startswith('dwarf-cannon-'):
                continue
            stages.append(name.removeprefix('dwarf-cannon-'))
            require(shortage and journal, 'Missing bank deficit or fresh journal')
            if stages[-1] != 'watchtower':
                require(not resume and stages[-1] == 'report-railings', f'Unexpected stage {stages}')
                continue
            stop(process)
            require(process.returncode == 143, f'Unexpected planned stop {process.returncode}')
            break
    require(stages == (['watchtower'] if resume else ['report-railings', 'watchtower']), f'Wrong phases {stages}')
    require('check up on his guards' in journal[-1], 'Missing watchtower journal')
    if not resume:
        require('I should report back to the Commander' in journal[0], 'Wrong entry')
    state = game.state()
    require(state and state['player']['lifeId'] == initial['player']['lifeId'] and not state['player']['isDead'],
            'Life changed during the handoff')
    result[log] = {'phases': stages, 'journal': list(dict.fromkeys(journal)), 'tile': tile(state),
                   'tick': state['tick'], 'plannedStop': process.returncode, 'auditSHA256': digest(game.directory / log)}
    print(log, stages, tile(state), flush=True)


def main():
    folder = Path(tempfile.mkdtemp(prefix='mould-resume-')).resolve()
    print(folder, flush=True)
    game = LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), folder, None, 'ur' + secrets.token_hex(4))
    report = {'seed': CONFIG, 'target': 4, 'started': time.time(), 'outcome': 'incomplete'}
    try:
        with game.started(CONFIG) as initial:
            report['version'] = game.version
            run_until_watchtower(game, initial, False, report)
            reloaded = game.reload()
            bag, worn, bank = saved(folder / 'checkpoint.sav')
            require(bank == {2353: 1} and not bag and not worn, 'Unexpected stock after reload')
            report['saved'] = {'bank': bank, 'bag': bag, 'tile': tile(reloaded), 'sha256': digest(folder / 'checkpoint.sav')}
            run_until_watchtower(game, reloaded, True, report)
            report['outcome'] = 'pass'
    finally:
        report['finished'] = time.time()
        write(folder / 'result.json', report)


if __name__ == '__main__':
    main()

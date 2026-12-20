"""Exercise the banked cannonball goal through Smithing 35 on a disposable world."""
from pathlib import Path
import secrets
import shutil
import sys
import tempfile
import time

from resolver_probe import ROOT, LocalGame, events, require, saved, seed_config, write
from resolver_build import MELEE, start_resolver
from local_game import digest
from smithing_checks import check

TASK = 'control/tasks/make-cannonballs-falador.ts'
CASES = {
    'through-35': (1, 1, {436: 12, 438: 12, 440: 80, 453: 2, 4: 1}),
    'planned': (34, 15, {440: 16, 453: 2, 1265: 1, 4: 1}),
    'replenish': (34, 15, {440: 2, 453: 2, 1265: 1, 4: 1}),
}


def run(case):
    smithing, mining, stock = CASES[case]
    config = seed_config({'fixture': {'start': 'bank', 'product': 'cannonballs', 'bank': stock,
                         'skills': {'Smithing': smithing, 'Mining': mining}}})
    directory = Path(tempfile.mkdtemp(prefix=f'smith-{case}-')).resolve()
    print(directory, flush=True)
    game = LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), directory, None, 'ur' + secrets.token_hex(4))
    script, env = TASK, {'RS_ACTIVITY_BANK_TARGET': '4'}
    if case == 'planned':
        script = 'control/tasks/train-artisan.ts'
        env = {'RS_ACTIVITY': 'train-smithing', 'RS_PLANNED': '1', 'RS_ACTIVITY_SKILL': 'Smithing',
               'RS_ACTIVITY_SMITHING_LEVEL': '35', 'RS_ACTIVITY_IRON_RESERVE': '1'}
    result = {'case': case, 'seed': config, 'melee': MELEE, 'script': script, 'env': env, 'started': time.time(), 'outcome': 'incomplete'}
    try:
        with start_resolver(game, config) as initial:
            result['version'] = game.version
            process = game.start_script(script, env=env)
            require(process.wait() == 0, 'Controller exit. See task.log')
            trace = events(game)
            require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in trace),
                    'Controller did not finish')
            require(initial['player']['lifeId'] == game.state()['player']['lifeId'], 'Unexpected death')
            reloaded = game.reload()
            bag, worn, bank = saved(directory / 'checkpoint.sav')
            result.update(bag=bag, worn=worn, bank=bank, saveSHA256=digest(directory / 'checkpoint.sav'))
            for state, key in ((initial, 'before'), (reloaded, 'after')):
                result[key] = {s['name']: [s['baseLevel'], s['experience']] for s in state['skills']
                               if s['name'] in ('Mining', 'Smithing')}
            check(result, trace)
            result['outcome'] = 'pass'
    finally:
        result['finished'] = time.time()
        if (directory / 'task.log').exists():
            result['auditSHA256'] = digest(directory / 'task.log')
        write(directory / 'result.json', result)
        print(result['outcome'], result.get('after'), result.get('bank'), flush=True)


if __name__ == '__main__':
    run(sys.argv[1])

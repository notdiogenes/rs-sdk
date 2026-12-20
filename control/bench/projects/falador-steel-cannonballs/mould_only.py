"""Run a four-ball request and its satisfied rerun on a disposable world."""
import argparse
from pathlib import Path
import secrets
import shutil
import tempfile
import time

from resolver_probe import ROOT, LocalGame, events, require, saved, seed_config, write
from resolver_build import MELEE, start_resolver
import local_game
from local_game import digest
from smithing_35 import TASK


def skills(state):
    return {s['name']: [s['baseLevel'], s['experience']] for s in state['skills']
            if s['name'] in ('Mining', 'Smithing')}


def run(last_batch=False):
    config = seed_config({'fixture': {'start': 'bank', 'product': 'cannonballs', 'inventory': {4: 1},
                                      'skills': {'Smithing': 1, 'Mining': 1}}})
    if last_batch:
        config = seed_config({'fixture': {'start': 'bank', 'product': 'cannonballs', 'varps': {'0': 11},
                                          'bank': {2: 996, 2353: 1, 995: 1}}})
    directory = Path(tempfile.mkdtemp(prefix='mould-only-')).resolve()
    print(directory, flush=True)
    game = LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), directory, None, 'ur' + secrets.token_hex(4))
    target = 1000 if last_batch else 4
    env = {'RS_ACTIVITY_BANK_TARGET': str(target)}
    result = dict(seed=config, melee=MELEE, script=TASK, env=env, tickMs=local_game.TICK_MS, runs=[])
    with start_resolver(game, config) as initial:
        result.update(before=skills(initial), version=game.version)
        if last_batch:
            require(saved(game.save) == ({}, {}, {2: 996, 2353: 1, 995: 1}), 'Unexpected starting stock')
        else:
            require(saved(game.save) == ({4: 1}, {}, {}), 'Unexpected starting stock')
            require(skills(initial) == {'Mining': [1, 0], 'Smithing': [1, 0]}, 'Unexpected levels')
        for log in ('task.log', 'repeat.log'):
            trial = dict(log=log, started=time.time())
            result['runs'].append(trial)
            write(directory / 'result.json', result)
            process = game.start_script(TASK, env=env, log=log)
            trial['exit'] = process.wait()
            trial['auditSHA256'] = digest(directory / log)
            write(directory / 'result.json', result)
            require(trial['exit'] == 0, 'Controller exit. See ' + log)
            trace = events(game, log)
            require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in trace),
                    'Controller did not finish')
            # LocalGame creates these two logs exclusively on each reload.
            if log == 'repeat.log':
                for name in ('logout.log', 'reload-lite.log'):
                    (directory / name).rename(directory / ('first-' + name))
            reloaded = game.reload()
            cp = directory / (log + '.sav')
            shutil.copyfile(directory / 'checkpoint.sav', cp)
            bag, worn, bank = saved(cp)
            trial.update(bag=bag, worn=worn, bank=bank, saveSHA256=digest(cp), after=skills(reloaded),
                         seconds=round(time.time() - trial['started'], 2))
            write(directory / 'result.json', result)
            print(log, trial['after'], bank, flush=True)
            require(bank[2] == target and bank[4] == 1, 'Missing output or mould')
    if last_batch:
        from load_supplies import purchase, coins
        first, repeat = result['runs']
        require(first['bank'] == {2: 1000, 4: 1} and not first['bag'], 'Unexpected final stock')
        trace = events(game)
        receipt = purchase(trace, initial)
        result['funding'] = coins(trace, 'bank', receipt['clickTick'])
        result['receipt'] = receipt
        actions = [e['action'] for e in trace if e.get('name') == 'falador-furnace' and e['kind'] == 'intent']
        require(actions == ['cast'], 'Expected one cast from existing steel')
        require(all(first[k] == repeat[k] for k in ('after', 'bag', 'worn', 'bank')), 'Repeat changed XP or stock')
        forbidden = {'item-acquisition', 'production-prerequisite', 'falador-furnace', 'falador-deposit',
                     'pickupItem', 'bankDeposit', 'bankWithdraw', 'useItemOnLoc', 'shopBuy'}
        trace = events(game, 'repeat.log')
        require(not any(e['name'] in forbidden or e.get('option') == 'Mine' for e in trace), 'Repeated work')
        result['repeatActions'] = [e['name'] for e in trace if e['kind'] == 'action']
        write(directory / 'result.json', result)
        print('Verified last batch and repeat', flush=True)
        return
    from mould_checks import verify
    verify(directory)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tick-ms', type=int, choices=(100, local_game.TICK_MS), default=local_game.TICK_MS,
                        help='Use 100 to replay the accelerated diagnostic. Defaults to the standard bench clock.')
    parser.add_argument('--last-batch', action='store_true', help='Check a 1,000 target from 996 with one bar and no mould.')
    args = parser.parse_args()
    local_game.TICK_MS = args.tick_ms
    run(args.last_batch)

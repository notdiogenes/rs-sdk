"""Replay one resolver handoff on a disposable world. These probes do not qualify a cohort."""

from pathlib import Path
import secrets
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
from local_game import LocalGame
from suite import require, write
from support import events, saved, seed_config
from resolver_build import MELEE, start_resolver


def run(case):
    bun = shutil.which('bun')
    require(bun, 'Install Bun first')
    directory = Path(tempfile.mkdtemp(prefix=f'resolver-{case}-')).resolve()
    print(directory, flush=True)
    game = LocalGame(ROOT, ROOT, str(Path(bun).resolve()), directory, None, 'ur' + secrets.token_hex(4))
    if case == 'mining':
        config = {'position': {'x': 3253, 'z': 3420, 'level': 0}, 'skills': {'Mining': 1},
                  'inventory': [{'id': 1265, 'count': 1}]}
        script = 'control/tasks/mine-resources.ts'
        env = {'RS_ACTIVITY': 'mine-copper-bank', 'RS_ACTIVITY_BANK_TARGET': '1'}
    elif case == 'mining-ten':
        config = {'position': {'x': 3253, 'z': 3420, 'level': 0}, 'skills': {'Mining': 1},
                  'inventory': [{'id': 1265, 'count': 1}, {'id': 1623, 'count': 1}]}
        script = 'control/tasks/mine-resources.ts'
        env = {'RS_ACTIVITY': 'mine-copper-bank', 'RS_ACTIVITY_BANK_TARGET': '3'}
    elif case == 'tool-loss':
        config = {'position': {'x': 3253, 'z': 3420, 'level': 0}, 'skills': {'Mining': 1},
                  'inventory': [{'id': 1267, 'count': 1}], 'bank': [{'id': 1265, 'count': 1}]}
        script = HERE / 'mining-loss.ts'
        env = {}
    elif case == 'fresh-mining':
        config = {'position': {'x': 3222, 'z': 3218, 'level': 0}, 'skills': {'Mining': 1},
                  'inventory': [], 'bank': []}
        script = 'control/tasks/mine-resources.ts'
        env = {'RS_ACTIVITY': 'mine-copper-bank', 'RS_ACTIVITY_BANK_TARGET': '3'}
    elif case == 'smithing-start':
        config = {'position': {'x': 3253, 'z': 3420, 'level': 0}, 'skills': {'Mining': 1, 'Smithing': 1},
                  'inventory': [], 'bank': [{'id': 1265, 'count': 1}, {'id': 436, 'count': 8}, {'id': 438, 'count': 9}]}
        script = HERE / 'smithing-start.ts'
        env = {}
    elif case == 'steel':
        config = seed_config({'fixture': {'start': 'bank', 'product': 'steel',
                              'skills': {'Mining': 14}, 'bank': {1265: 1, 453: 2}}})
        script = 'control/tasks/smelt-steel-falador.ts'
        env = {'RS_ACTIVITY_BANK_TARGET': '1'}
    elif case == 'cannonballs':
        config = seed_config({'fixture': {'start': 'bank', 'product': 'cannonballs',
                              'skills': {'Smithing': 34},
                              'bank': {4: 1, 2353: 1, 440: 1, 453: 2, 2: 1, 436: 9, 438: 9}}})
        script = 'control/tasks/make-cannonballs-falador.ts'
        env = {'RS_ACTIVITY_BANK_TARGET': '8'}
    else:
        raise ValueError(case)
    with start_resolver(game, config) as initial:
        worker = game.start_script(script, env=env)
        require(worker.wait() == 0, 'Controller failed. Inspect task.log')
        trace = events(game)
        require(any(e.get('name') == 'script-finish' and e.get('outcome') == 'complete' for e in trace),
                'No successful completion in the controller audit')
        furnace = [e['action'] for e in trace if e.get('name') == 'falador-furnace' and e['kind'] == 'intent']
        providers = [e['work']['task'] for e in trace if e.get('name') == 'production-prerequisite']
        game_life = game.state()['player']['lifeId']
        reloaded = game.reload()
        bag, worn, bank = saved(directory / 'checkpoint.sav')
        result = {'case': case, 'melee': MELEE, 'seed': config, 'version': game.version, 'bag': bag, 'worn': worn, 'bank': bank,
                  'providers': providers, 'furnace': furnace}
        for frame, key in [(initial, 'before'), (reloaded, 'after')]:
            result[key] = [s for s in frame['skills'] if s['name'] in ('Smithing', 'Mining')]
        write(directory / 'result.json', result)
        if case == 'mining':
            require(any(s['name'] == 'Mining' and s['baseLevel'] > 1 for s in result['after']), 'No Mining level gain')
            require(bank[436] == 1 and bag[1265] == 1, 'Expected banked copper and a retained bronze pickaxe')
        elif case == 'mining-ten':
            require(any(s['name'] == 'Mining' and s['baseLevel'] >= 10 for s in result['after']), 'Mining below 10')
            require(bank[436] == 3 and bank[1623] >= 1 and bag == {1265: 1}, 'Expected ore and gem banked, pick retained')
            require(initial['player']['lifeId'] == game_life, 'Mining crossed lives')
        elif case == 'tool-loss':
            sequence = ['probe-dropped-pickaxe', 'mining-pickaxe-lost', 'mining-pickaxe-replaced']
            require([e['name'] for e in trace if e.get('name') in sequence] == sequence, 'Missing tool recovery')
            require(bank[436] == 2 and bag[1265] == 1 and not bag[1267], 'Lost the partial haul or spare')
            require(initial['player']['lifeId'] == game_life, 'Recovery crossed lives')
        elif case == 'fresh-mining':
            require(not initial['inventory'] and not any(i['id'] == 1265 for i in initial['equipment']),
                    'Unexpected starting supplies')
            require(any(s['name'] == 'Mining' and s['baseLevel'] >= 10 for s in result['after']),
                    'Mining 10 was not saved')
            require(bank[436] == 3 and bag[1265] == 1, 'Expected three copper ore and a retained pickaxe')
            require(any(e.get('name') == 'requirement-source' and e.get('source') == 'pickaxe-spawn'
                        for e in trace), 'Did not select the shared pickaxe spawn')
        elif case == 'smithing-start':
            require(providers == ['train-smithing'], 'Unexpected Smithing provider')
            require(any(e['name'] == 'requirement-source' and e.get('source') == 'mine' for e in trace),
                    'Missing ore did not trigger Mining')
            require(any(s['name'] == 'Smithing' and s['baseLevel'] >= 2 for s in result['after']), 'No Smithing level')
            clicks = [e for e in trace if e.get('name') == 'interactLoc' and e.get('option') == 'Mine'
                      and e.get('parameters', {}).get('locId') in (2090, 2091)]
            require(len(clicks) == 1, f'Expected one copper interaction, got {len(clicks)}')
            require(bag[2349] == 1 and bag[436] == bag[438] == 8 and bag[1265] == 1 and not bank,
                    'Expected one mined copper, matching pairs consumed and a retained pickaxe')
            require(initial['player']['lifeId'] == game_life, 'Training crossed lives')
        elif case == 'steel':
            require(providers == ['mine-copper-bank'] and furnace == ['steel'], 'Unexpected steel route')
            require(any(s['name'] == 'Mining' and s['baseLevel'] >= 15 for s in result['after']),
                    'Mining prerequisite was not saved')
            require(bank[2353] == 1 and bank[436] > 0 and not bank[453] and not bank[440] and bank[1265] == 1,
                    'Expected training copper, the pickaxe and a steel bar')
        else:
            require(providers == ['train-smithing'] and furnace == ['cast', 'steel', 'cast'], 'Unexpected cast route')
            require(any(s['name'] == 'Smithing' and s['baseLevel'] >= 35 for s in result['after']),
                    'Smithing prerequisite was not saved')
            require(0 < bank[2349] <= 9 and bank[436] == bank[438] == 9 - bank[2349], 'Unexpected bronze usage')
            require(bank[2] == 9 and bank[4] == 1 and not any(bank[i] for i in (440, 453, 2353)),
                    'Expected a cast from stock then one combined batch')
        print(result, flush=True)


if __name__ == '__main__':
    run(sys.argv[1])

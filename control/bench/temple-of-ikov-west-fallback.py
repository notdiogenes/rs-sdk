"""Replay the eastern control and western root fallback through Winelda in an isolated game."""

import argparse
import json
from pathlib import Path
import sys
import time

BENCH = Path(__file__).resolve().parent
ROOT = BENCH.parent.parent
sys.path.insert(0, str(BENCH / 'script-project'))
from local_game import LocalGame
from suite import require

FIXTURE = {
    'position': {'x': 2908, 'z': 3291, 'level': 0},
    'skills': {'Attack': 99, 'Strength': 99, 'Defence': 99, 'Hitpoints': 99, 'Thieving': 42, 'Ranged': 40},
    'inventory': [{'id': 225, 'count': 1}] * 19 + [{'id': 385, 'count': 1}] * 4,
    'equipment': [{'id': 1333, 'count': 1, 'slot': 3}, {'id': 86, 'count': 1, 'slot': 2}],
    'varps': {26: 50, 27: 1},
}
AUDIT = '[rs-activity-audit] '


def snapshot(state):
    player = state['player']
    return {
        'tick': state['tick'], 'x': player['worldX'], 'z': player['worldZ'], 'level': player['level'],
        'roots': sum(item['count'] for item in state['inventory'] if item['id'] == 225),
        'ikov': state['questJournal']['7378'], 'questPoints': state['questPoints'],
    }


def observe(log, controller):
    with log.open() as stream:
        while True:
            line = stream.readline()
            if line.startswith(AUDIT):
                yield json.loads(line[len(AUDIT):])
            elif not line:
                require(controller.poll() is None, f'Quest controller exited before Winelda. See {log}')
                time.sleep(0.2)


def replay(output, bun, case):
    fallback = case == 'fallback'
    directory = output / case
    directory.mkdir(parents=True)
    account = 'ikovwest' if fallback else 'ikoveast'
    game = LocalGame(ROOT, ROOT, bun, directory, None, account)
    game.task_env['RS_LITE_BACKEND'] = 'rust'
    with game.started(FIXTURE) as state:
        start = snapshot(state)
        require(start['roots'] == 19 and start['ikov'] == 'in-progress', f'{case}: unexpected starting save')
        preload = (BENCH / 'temple-of-ikov-west-fallback.ts',) if fallback else ()
        controller = game.start_script('control/tasks/quests/temple-of-ikov.ts', preload=preload)
        evidence = {}
        for event in observe(directory / 'task.log', controller):
            name = event['name']
            west_arrival = name == 'quest-travel' and event['destination']['x'] == 2445
            root_pickup = name == 'ikov-limpwurt-drop' and event['after'] > event['before']
            hobgoblin_defeat = name == 'combat-defeat-observed' and event.get('targetId') in (122, 123)
            if west_arrival or root_pickup or hobgoblin_defeat or name == 'fixture-east-hobgoblins-unavailable':
                evidence.setdefault(name, event)
            if name == 'ikov-winelda-landing':
                evidence[name] = event
                break

        drop = evidence.get('ikov-limpwurt-drop', {})
        landing = evidence['ikov-winelda-landing']
        require((drop.get('before'), drop.get('after')) == (19, 20), f'{case}: missing twentieth root')
        require((landing['before'], landing['after']) == (20, 0), f'{case}: Winelda payment was not confirmed')
        require('combat-defeat-observed' in evidence, f'{case}: missing hobgoblin defeat')
        if fallback:
            require('fixture-east-hobgoblins-unavailable' in evidence, 'Eastern camp fault did not fire')
            require(evidence.get('quest-travel', {}).get('outcome') == 'complete', 'Battlefield arrival was not confirmed')
        else:
            require('quest-travel' not in evidence, 'Eastern control unexpectedly attempted the fallback')
        camp_x = 2445 if fallback else 2908
        require(abs(drop['tile'][0] - camp_x) <= 24, f'{case}: root came from an unexpected site')

        controller.terminate()
        controller.wait()
        saved = snapshot(game.reload())
        require(saved['roots'] == 0 and saved['level'] == 0 and
                (saved['z'] >= 9886 or (saved['x'] >= 2660 and saved['z'] >= 9876)),
                f'{case}: saved state did not retain the Winelda landing')
        receipt = {'game': game.version, 'backend': 'rust', 'start': start, 'evidence': evidence, 'reloaded': saved}
        (directory / 'result.json').write_text(json.dumps(receipt, indent=2) + '\n')
        print(f'{case} passed: {directory / "result.json"}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--bun', default='bun')
    parser.add_argument('--case', choices=('control', 'fallback'))
    args = parser.parse_args()
    for case in (args.case,) if args.case else ('control', 'fallback'):
        replay(args.output.resolve(), args.bun, case)

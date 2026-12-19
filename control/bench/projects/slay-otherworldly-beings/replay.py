"""Replay two assigned kills on a disposable Zanaris character."""
from pathlib import Path
import os
import sys

root = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(root / 'control/bench/script-project'))
from local_game import LocalGame

if len(sys.argv) not in (2, 3) or len(sys.argv) == 3 and sys.argv[2] != '--no-food':
    raise SystemExit('Usage: python3 control/bench/projects/slay-otherworldly-beings/replay.py OUTPUT_DIR [--no-food]')
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=False)
no_food = len(sys.argv) == 3
game = LocalGame(root, root, os.environ.get('BUN', 'bun'), out, None, 'slayertest')
seed = {'position': {'x': 3153, 'z': 9578, 'level': 0}, 'inventory': [{'id': 4155, 'count': 1}],
        'skills': {'Attack': 99, 'Strength': 99, 'Defence': 99, 'Hitpoints': 99, 'Prayer': 99},
        'bank': [{'id': 1305, 'count': 1}, {'id': 1127, 'count': 1}, {'id': 1079, 'count': 1},
                 {'id': 1201, 'count': 1}, {'id': 385, 'count': 30}],
        'varps': {'394': 2, '395': 55, '147': 6, '176': 10}}
if no_food:
    seed['bank'] = [item for item in seed['bank'] if item['id'] != 385]
with game.started(seed):
    task = game.start_script('control/tasks/slay-otherworldly-beings.ts')
    status = task.wait()
    log = (out / 'task.log').read_text()
    if no_food:
        if status == 0 or 'Need 18 banked sharks' not in log or 'quest-combat-attack' in log:
            raise SystemExit('Food-shortage guard failed; see task.log')
        print('Food shortage blocked combat at the bank; see', out / 'task.log')
    elif status != 0 or 'slayer-task-complete' not in log:
        raise SystemExit('Task failed; see task.log')
    else:
        print('Two-kill assignment completed; see', out / 'task.log')

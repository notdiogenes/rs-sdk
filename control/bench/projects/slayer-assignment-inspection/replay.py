"""Replay the gem inspection against a disposable local game."""
from pathlib import Path
import os
import sys

root = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(root / 'control/bench/script-project'))
from local_game import LocalGame

if len(sys.argv) != 2:
    raise SystemExit('Usage: python3 control/bench/projects/slayer-assignment-inspection/replay.py OUTPUT_DIR')
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=False)
bun = os.environ.get('BUN', 'bun')
game = LocalGame(root, root, bun, out, None, 'slayertest')
seed = {'position': {'x': 3222, 'z': 3222, 'level': 0}, 'inventory': [{'id': 4155, 'count': 1}],
        'varps': {'394': 7, '395': 13}}
with game.started(seed):
    task = game.start_script('control/tasks/inspect-slayer-assignment.ts')
    status = task.wait()
    log = (out / 'task.log').read_text()
    if status != 0 or '"target":"bears","remaining":7' not in log:
        raise SystemExit('Inspection failed; see task.log')
    print('Observed bears with 7 remaining; see', out / 'task.log')

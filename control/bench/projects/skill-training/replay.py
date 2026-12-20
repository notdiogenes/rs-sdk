"""Run one #216 training check in a disposable local world and verify the save."""

import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
import local_game
from adapter import SEEDS, exercise, seed_config, stat, verify_reload
from suite import require

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('skill', choices=SEEDS)
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
bun = shutil.which('bun')
require(bun, 'Install Bun first')
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(bun).resolve()), args.output.resolve(),
                            None, 'sp' + secrets.token_hex(4))
case = dict(fixture={'skill': args.skill}, steps=[args.skill.lower()], scenarios=[])
with game.started(seed_config(case)) as initial:
    live = exercise(game, case, initial)
    state = game.state()
    reloaded = game.reload()
    require(verify_reload(game, case, state, reloaded)['saved-checkpoint'], 'Level did not persist')
    result = dict(before=live['before'], after=stat(reloaded, args.skill), tickMs=local_game.TICK_MS,
                  items=[(i['id'], i['count']) for i in reloaded['inventory']])
    (args.output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(result)

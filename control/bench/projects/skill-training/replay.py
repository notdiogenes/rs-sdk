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

# Magic supply checkpoints. x, z, Runecraft level, backpack IDs, bank quantities.
RUNE_SEEDS = {
    'mine': (3253, 3420, 1, [1265], {1438: 1, 1448: 1}),
    'two-essence': (3092, 3243, 1, [], {1436: 2, 1438: 1, 1448: 1}),
    'mind': (3011, 3355, 13, [], {556: 13, 1448: 1, 1436: 13}),
    'wizard': (3092, 3243, 2, [556], {1436: 4}),
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('skill', choices=SEEDS)
parser.add_argument('output', type=Path)
parser.add_argument('--runes', choices=RUNE_SEEDS, help='Magic only. Start without a usable pair of runes.')
args = parser.parse_args()
if args.runes and args.skill != 'Magic':
    parser.error('--runes requires Magic')
args.output.mkdir(parents=True, exist_ok=False)
bun = shutil.which('bun')
require(bun, 'Install Bun first')
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(bun).resolve()), args.output.resolve(),
                            None, 'sp' + secrets.token_hex(4))
case = dict(fixture={'skill': args.skill}, steps=[args.skill.lower()], scenarios=[])
config = seed_config(case)
if args.runes:
    x, z, level, items, bank = RUNE_SEEDS[args.runes]
    config['skills']['Runecraft'] = level
    config.update(position=dict(x=x, z=z, level=0), inventory=[dict(id=i, count=1) for i in items],
                  bank=[dict(id=i, count=n) for i, n in bank.items()], varps={63: 6})
with game.started(config) as initial:
    if args.runes:
        require(initial['questJournal']['7335'] == 'complete', 'Expected Rune Mysteries complete')
    live = exercise(game, case, initial)
    state = game.state()
    reloaded = game.reload()
    require(verify_reload(game, case, state, reloaded)['saved-checkpoint'], 'Level did not persist')
    result = dict(before=live['before'], after=stat(reloaded, args.skill), tickMs=local_game.TICK_MS,
                  items=[(i['id'], i['count']) for i in reloaded['inventory']])
    if args.runes:
        result.update(fixture=args.runes, mining=stat(reloaded, 'Mining'), runecraft=stat(reloaded, 'Runecraft'))
    if args.runes == 'wizard':
        require(dict(result['items']).get(1448, 0) > 0, 'Mind talisman missing after reload')
        require(result['runecraft']['experience'] > stat(initial, 'Runecraft')['experience'],
                'Wizard drops must lead to Runecrafting before Magic resumes')
    (args.output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(result)

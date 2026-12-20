"""Run one #216 training check in a disposable local world and verify the save."""

import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
sys.path.append(str(ROOT / 'control/bench/projects/falador-steel-cannonballs'))
from support import counts, saved
import local_game
from adapter import SEEDS, exercise, seed_config, stat, verify_reload
from suite import require

# Magic supply checkpoints. x, z, Runecraft level, backpack IDs, bank quantities.
RUNE_SEEDS = {
    'mine': (3253, 3420, 1, [1265], {1438: 1, 1448: 1}),
    'two-essence': (3092, 3243, 1, [], {1436: 2, 1438: 1, 1448: 1}),
    'mind': (3011, 3355, 13, [], {556: 13, 1448: 1, 1436: 13}),
    'camelot': (3092, 3243, 1, [], {556: 10, 563: 2}),
    'reclaim': (3092, 3243, 54, [], {556: 10, 1436: 4}),
    'law': (3092, 3243, 54, [], {556: 10, 1458: 1, 1436: 4}),
    'both': (3092, 3243, 54, [], {1438: 1, 1458: 1, 1436: 4}),
    'air': (3092, 3243, 2, [558], {1436: 1}),
    'wizard': (3092, 3243, 2, [556], {1436: 4}),
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('skill', choices=SEEDS)
parser.add_argument('output', type=Path)
parser.add_argument('--runes', choices=RUNE_SEEDS, help='Magic only. Start at a specific supply or casting handoff.')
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
    if args.runes in ('camelot', 'law', 'reclaim', 'both'):
        config['skills']['Magic'] = case['fixture']['start'] = 45
    config['skills']['Runecraft'] = level
    config.update(position=dict(x=x, z=z, level=0), inventory=[dict(id=i, count=1) for i in items],
                  bank=[dict(id=i, count=n) for i, n in bank.items()], varps={63: 6})
    if args.runes in ('law', 'reclaim'):
        config['varps'].update({314: 80, 315: 7, 317: 50})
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
        backpack, _, saved_bank = saved(args.output / 'checkpoint.sav')
        require(backpack == counts(reloaded['inventory']), 'Backpack changed on reload')
        result['bank'] = sorted(saved_bank.items())
        result.update(fixture=args.runes, mining=stat(reloaded, 'Mining'), runecraft=stat(reloaded, 'Runecraft'))
    if args.runes in ('wizard', 'air'):
        tool = 1448 if args.runes == 'wizard' else 1438
        if args.runes == 'wizard' and not dict(result['items']).get(tool):
            require(dict(result['items']).get(558, 0) > 0, 'Missing Wizard rune stack after casting')
        else:
            require(dict(result['items']).get(tool, 0) > 0, 'Talisman missing after reload')
            require(result['runecraft']['experience'] > stat(initial, 'Runecraft')['experience'],
                    'Recovered talisman should lead to Runecrafting')
    if args.runes in ('camelot', 'law', 'reclaim', 'both'):
        player = reloaded['player']
        require(abs(player['worldX'] - 2757) <= 2 and abs(player['worldZ'] - 3478) <= 2, 'Expected Camelot')
        require(not any(i in (556, 563) for i, n in result['items']), 'Expected two Camelot casts')
        result.update(landing=[player['worldX'], player['worldZ']])
        if args.runes in ('law', 'reclaim', 'both'):
            require(backpack[1458] + saved_bank[1458] == 1, 'Law talisman missing after reload')
            if args.runes == 'both':
                require(backpack[1438] + saved_bank[1438] == 1, 'Missing Air talisman')
                require(not saved_bank[1436], 'Unused essence after both batches')
            require(result['runecraft']['experience'] > stat(initial, 'Runecraft')['experience'], 'Expected Law XP')
    (args.output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(result)

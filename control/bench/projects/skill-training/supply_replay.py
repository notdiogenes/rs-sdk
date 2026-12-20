"""Exercise the real Burthorpe loadouts in a disposable world and verify the save."""
import argparse
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
import local_game
from adapter import MELEE, stat
from suite import require

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('case', choices=('plateau', 'trout', 'troll'))
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), args.output.resolve(),
                            None, 'sp' + secrets.token_hex(4))
plateau = args.case != 'troll'
bank = {995: 3500, 1265: 1, 333: 10, 2309: 10} if plateau else {3105: 1, 333: 4, 379: 4}
if args.case == 'trout':
    bank = {995: 3500, 2351: 1, 2309: 10, 303: 1, 305: 1, 309: 1, 314: 60}
config = dict(position=dict(x=2809, z=3441, level=0), skills={**MELEE, 'Mining': 74, 'Smithing': 57},
              inventory=[dict(id=1438, count=1), dict(id=558, count=6)],
              bank=[dict(id=i, count=n) for i, n in bank.items()], varps={314: 1 if plateau else 80})
with game.started(config) as initial:
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE)
            and initial['player']['hp'] == 99, 'Expected healthy maxed melee')
    script = game.start_script('control/bench/projects/skill-training/quest-supply.ts', ('plateau' if plateau else 'troll',))
    require(script.wait() == 0, 'Supply checkpoint failed, see task.log')
    state = game.state()
    require(initial['player']['lifeId'] == state['player']['lifeId'], 'Changed life')
    reloaded = game.reload()
    for current in (state, reloaded):
        expected = {2351: 1, 333: 10, 2309: 10} if plateau else {333: 4, 379: 4}
        for item, amount in expected.items():
            require(sum(i['count'] for i in current['inventory'] if i['id'] == item) == amount, f'Missing {item}')
        if args.case == 'trout':
            require(stat(current, 'Cooking')['baseLevel'] >= 15 and stat(current, 'Fishing')['baseLevel'] >= 20,
                    'Missing trout levels')
        elif plateau:
            for skill in ('Mining', 'Smithing'):
                require(stat(current, skill)['experience'] > stat(initial, skill)['experience'], skill)
        else:
            require(any(i['id'] == 3105 for i in current['equipment']), 'Boots not equipped')
    print(args.case, 'passed live and after reload')

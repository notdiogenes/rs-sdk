"""Qualify the empty-food bank -> production -> combat loadout checkpoint."""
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
parser.add_argument('case', choices=('fresh', 'banked-raw'))
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()),
                           args.output.resolve(), None, 'cf' + secrets.token_hex(4))
raw = args.case == 'banked-raw'
skills = {**MELEE, 'Fishing': 99 if raw else 1, 'Cooking': 99 if raw else 1}
bank = {995: 622, 303: 1}
if raw:
    bank[383] = 12
config = dict(position=dict(x=3185, z=3436, level=0), skills=skills,
              inventory=[dict(id=983, count=1)], bank=[dict(id=i, count=n) for i, n in bank.items()])
with game.started(config) as initial:
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE) and initial['player']['hp'] == 99,
            'Expected healthy maxed melee')
    worker = game.start_script('control/bench/projects/skill-training/combat-food-check.ts', ('4',))
    require(worker.wait(timeout=1200) == 0, 'Combat-food checkpoint failed, see task.log')
    state = game.state()
    require(state['player']['lifeId'] == initial['player']['lifeId'], 'Changed life')
    for current in (state, game.reload()):
        require(sum(row['count'] for row in current['inventory'] if row['id'] == 385) == 4,
                'Missing verified trip load')
        require(sum(row['count'] for row in current['inventory'] if row['id'] == 983) == 1, 'Lost brass key')
        require(stat(current, 'Fishing')['baseLevel'] >= 76 and stat(current, 'Cooking')['baseLevel'] >= 80,
                'Missing shark levels')
    print(args.case, 'passed live and after reload')

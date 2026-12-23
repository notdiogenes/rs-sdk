"""Qualify the empty-food bank -> production -> combat loadout checkpoint."""
import argparse
import json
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
parser.add_argument('case', choices=('fresh', 'banked-raw', 'harry-empty'))
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()),
                           args.output.resolve(), None, 'cf' + secrets.token_hex(4))
raw = args.case == 'banked-raw'
empty = args.case == 'harry-empty'
skills = {**MELEE, 'Fishing': 99 if raw or empty else 1, 'Cooking': 99 if raw or empty else 1}
if empty:
    fixture = Path(__file__).with_name('fishing-stock-fixture.ts')
    game.prepare_engine(fixture, {'RS_BENCH_FISH_ACTOR': game.account}, {fixture.resolve()})
bank = {995: 622, 303: 1}
if raw:
    bank[383] = 12
config = dict(position=dict(x=2809 if empty else 3185, z=3441 if empty else 3436, level=0), skills=skills,
              inventory=[dict(id=983, count=1)], bank=[dict(id=i, count=n) for i, n in bank.items()])
with game.started(config) as initial:
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE) and initial['player']['hp'] == 99,
            'Expected healthy maxed melee')
    worker = game.start_script('control/bench/projects/skill-training/combat-food-check.ts', ('4',))
    require(worker.wait(timeout=1200) == 0, 'Combat-food checkpoint failed, see task.log')
    if empty:
        audit = [json.loads(line.removeprefix('[rs-activity-audit] ')) for line in
                 (args.output / 'task.log').read_text().splitlines() if line.startswith('[rs-activity-audit] ')]
        require(any(e.get('name') == 'fishing-tackle-route' and e.get('source') == 'harrys-fishing-shop'
                    and e.get('status') == 'sold-out' for e in audit), 'Harry zero stock not observed')
        require(any(e.get('name') == 'tool-shop-purchase' and e.get('source') == 'gerrant-fishing-shop'
                    and e.get('itemId') == 311 and e.get('acquired') == 1 for e in audit),
                'Alternate harpoon purchase not observed')
        require(any(e.get('name') == 'fishing-production-order' and e.get('action') == 'complete'
                    and e.get('banked') == 4 for e in audit), 'Missing completed production order')
    state = game.state()
    require(state['player']['lifeId'] == initial['player']['lifeId'], 'Changed life')
    for current in (state, game.reload()):
        require(sum(row['count'] for row in current['inventory'] if row['id'] == 385) == 4,
                'Missing verified trip load')
        require(sum(row['count'] for row in current['inventory'] if row['id'] == 983) == 1, 'Lost brass key')
        require(stat(current, 'Fishing')['baseLevel'] >= 76 and stat(current, 'Cooking')['baseLevel'] >= 80,
                'Missing shark levels')
    print(args.case, 'passed live and after reload')

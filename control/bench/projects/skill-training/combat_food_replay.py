"""Qualify the empty-food bank -> production -> combat loadout checkpoint."""
import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys
ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
sys.path.append(str(ROOT / 'control/bench/projects/falador-steel-cannonballs'))
from support import saved
import local_game
from adapter import MELEE, stat
from suite import require

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('case', choices=('fresh', 'banked-raw', 'harry-empty', 'full-reserve'))
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
local_game.TICK_MS = 100
game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()),
                           args.output.resolve(), None, 'cf' + secrets.token_hex(4))
full = args.case == 'full-reserve'
raw = args.case == 'banked-raw' or full
target = 250 if full else 4
empty = args.case == 'harry-empty'
skills = {**MELEE, 'Fishing': 99 if raw or empty else 1, 'Cooking': 99 if raw or empty else 1}
if empty:
    fixture = Path(__file__).with_name('fishing-stock-fixture.ts')
    game.prepare_engine(fixture, {'RS_BENCH_FISH_ACTOR': game.account}, {fixture.resolve()})
bank = {995: 622, 303: 1}
if raw:
    bank[383] = 250 if full else 12
if full:
    bank[311] = 1
config = dict(position=dict(x=2809 if empty else 3185, z=3441 if empty else 3436, level=0), skills=skills,
              inventory=[dict(id=983, count=1)], bank=[dict(id=i, count=n) for i, n in bank.items()])
with game.started(config) as initial:
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE) and initial['player']['hp'] == 99,
            'Expected healthy maxed melee')
    worker = game.start_script('control/bench/projects/skill-training/combat-food-check.ts', (str(target),))
    require(worker.wait(timeout=1200) == 0, 'Combat-food checkpoint failed, see task.log')
    if empty or full:
        audit = [json.loads(line.removeprefix('[rs-activity-audit] ')) for line in
                 (args.output / 'task.log').read_text().splitlines() if line.startswith('[rs-activity-audit] ')]
    if full:
        require(any(e.get('name') == 'combat-food-reserve-ready' and e.get('target') == 250
                    and e.get('banked') == 250 for e in audit), 'Missing exact 250 reserve at original combat bank')
    if empty:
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
    if full:
        backpack, _, saved_bank = saved(args.output / 'checkpoint.sav')
        require(backpack[385] == 4 and saved_bank[385] == 246, 'Persisted reserve or trip load changed')
    print(args.case, 'passed live and after reload')

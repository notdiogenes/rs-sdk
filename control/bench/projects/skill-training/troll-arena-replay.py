"""Replay the actual in-progress Troll Stronghold arena exit in a disposable game."""
import argparse
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
import local_game
from adapter import MELEE
from suite import require

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
local_game.TICK_MS = 200
game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()),
                            args.output.resolve(), None, 'sp' + secrets.token_hex(4))
config = dict(position=dict(x=2916, z=3628, level=0), skills=MELEE,
              varps={314: 80, 317: 20},
              inventory=[dict(id=3097, count=1), dict(id=385, count=1)],
              equipment=[dict(id=3105, count=1, slot=10)])
with game.started(config) as initial:
    require(initial['questJournal']['191'] == 'in-progress', 'Expected an incomplete quest')
    script = game.start_script('control/bench/projects/skill-training/troll-arena-check.ts')
    require(script.wait(timeout=90) == 0, 'Arena checkpoint failed; see task.log')
    state = game.state()
    require(state['player']['lifeId'] == initial['player']['lifeId'], 'Changed life')
    require((state['player']['worldX'], state['player']['worldZ']) == (2916, 3629), 'North landing not observed')
    require(state['questJournal']['191'] == 'in-progress', 'Quest must remain incomplete')
    require(any(i['slot'] == 3 and i['id'] == 3097 for i in state['equipment']), 'Claws not equipped')
    print('In-progress arena exit confirmed with Steel claws equipped.')

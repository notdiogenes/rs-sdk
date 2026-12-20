"""Exercise the real Burthorpe loadouts in a disposable world and verify the save."""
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
parser.add_argument('case', choices=('plateau', 'trout', 'bread', 'troll'))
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
if args.case == 'bread':
    config['skills'].update(Cooking=99, Thieving=5)
    config['position'] = dict(x=2654, z=3311, level=0)
    config['inventory'] = [dict(id=i, count=n) for i, n in
                           [(1265, 1), (2351, 1), (995, 3481), (309, 1), (314, 14), (333, 10), (2309, 1)]]
    config['bank'] = [dict(id=1933, count=9), dict(id=1937, count=9)]
with game.started(config) as initial:
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE)
            and initial['player']['hp'] == 99, 'Expected healthy maxed melee')
    script = game.start_script('control/bench/projects/skill-training/quest-supply.ts', ('plateau' if args.case == 'trout' else args.case,))
    require(script.wait() == 0, 'Supply checkpoint failed, see task.log')
    if args.case == 'bread':
        prefix = '[rs-activity-audit] '
        events = [json.loads(line[len(prefix):]) for line in (args.output / 'task.log').read_text().splitlines()
                  if line.startswith(prefix)]
        outcomes = [e for e in events if e['name'] == 'requirement-source-outcome' and e.get('itemId') == 2309]
        require([(e['source'], e['outcome']) for e in outcomes[:3]] ==
                [('bank', 'failed'), ('baker', 'failed'), ('bakery-stall', 'failed')], 'Missing source failures')
        require('did not yield loot' in outcomes[2]['reason'], 'Did not exhaust stall approaches')
        require(sum(e['name'] == 'bread-baked' and e['success'] for e in events) == 9, 'Expected nine bakes')
        require(outcomes[-1]['source'] == 'oven' and outcomes[-1]['after'] == 10, 'Missing oven handoff')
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
        elif args.case == 'bread':
            require(len(current['inventory']) <= 26, 'No room for boots and certificate')
            require(stat(current, 'Cooking')['experience'] > stat(initial, 'Cooking')['experience'], 'No Cooking XP')
        elif plateau:
            for skill in ('Mining', 'Smithing'):
                require(stat(current, skill)['experience'] > stat(initial, skill)['experience'], skill)
        else:
            require(any(i['id'] == 3105 for i in current['equipment']), 'Boots not equipped')
    print(args.case, 'passed live and after reload')

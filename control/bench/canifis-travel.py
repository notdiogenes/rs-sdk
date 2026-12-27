"""Exercise Fleet Desk travel in isolated lockstep worlds, including reload."""
from pathlib import Path
import secrets
import shutil
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
from local_game import LocalGame

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)
CASES = ('carried', 'banked', 'lost', 'direct', 'repeat', 'interrupted', 'incomplete', 'surface', 'browser')


def run(case, out):
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    game = LocalGame(ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(227, [], None)
    stage = {'direct': 61, 'incomplete': 10}.get(case, 60)
    dagger = [dict(id=2952, count=1)]
    x, z = (3405, 3506) if case == 'surface' else (3440, 9894)
    if case == 'browser':
        x, z = 3423, 3478
    config = dict(position=dict(x=x, z=z, level=0), skills=MELEE, varps={302: stage},
                  inventory=[] if case in ('lost', 'banked', 'incomplete') else dagger,
                  bank=dagger if case == 'banked' else [])
    with game.started(config) as initial:
        skills = {s['name']: s['baseLevel'] for s in initial['skills']}
        assert all(skills.get(k) == v for k, v in MELEE.items())
        assert initial['questJournal']['8115'] == ('in-progress' if stage < 60 else 'complete')
        exit_code = game.start_script('control/bench/canifis-travel.ts', [case]).wait()
        assert exit_code == 0, out / 'task.log'
        for point in ('finish', 'reload'):
            s = game.wait_for_state(lambda s: s['inGame']) if point == 'finish' else game.reload()
            tile = [s['player'][k] for k in ('worldX', 'worldZ', 'level')]
            expected = [3510, 3480, 0] if case == 'browser' else [3495, 3489, 0]
            assert tile == ([3440, 9894, 0] if stage < 60 else expected), tile
            assert not s['dialog']['isOpen'] and not s['modalOpen'] and not s['player']['isDead']
            assert s['questJournal'] == initial['questJournal'] and s['questPoints'] == initial['questPoints']
            assert sum(i['count'] for i in s['inventory'] if i['id'] == 2952) == int(case not in ('banked', 'incomplete'))
            print(case, point, tile, s['tick'], flush=True)


if __name__ == '__main__':
    if not __debug__ or len(sys.argv) < 2:
        sys.exit('Run with assertions enabled and supply an output directory followed by optional case names.')
    for case in sys.argv[2:] or CASES:
        assert case in CASES
        run(case, Path(sys.argv[1]).resolve() / case)

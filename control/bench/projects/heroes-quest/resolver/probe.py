"""Replay individual handoffs with a disposable client. This is a diagnostic, not a campaign."""
from pathlib import Path
import secrets
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
import local_game
from adapter import seed_config, exercise, verify_reload
from suite import write


def run(stage):
    case = dict(steps=[stage])
    config = seed_config(case)
    directory = Path(tempfile.mkdtemp(prefix='heroes-' + stage + '-')).resolve()
    print(directory, flush=True)
    local_game.TICK_MS = 100
    game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), directory, None,
                                'hq' + secrets.token_hex(4))
    with game.started(config) as initial:
        proof = exercise(game, case, initial)
        live = game.state()
        saved = verify_reload(game, case, live, game.reload())
        write(directory / 'result.json', dict(stage=stage, tickMs=local_game.TICK_MS, seed=config,
                                             proof=proof, reload=saved))
        print(stage, 'passed', flush=True)


if __name__ == '__main__':
    run(sys.argv[1])

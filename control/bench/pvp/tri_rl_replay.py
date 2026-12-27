"""Replay the selected learned policy in both seats against the frozen release."""
import argparse
import json
from pathlib import Path

from arena_model import verify
from loadouts import TRIBRID
from run import HERE
from tribrid import actor


def replay(root, safety):
    baseline = json.loads((HERE/'tri-model.json').read_text())['champions']
    models = json.loads((HERE/'tri-rl-model.json').read_text())
    seed = 72400000 + safety
    pair = [baseline['50'], models[str(safety)]['policy']]
    for side in (1, 0):
        rival, player = pair[::2*side-1]
        verify(root, (f'{safety}-{side}', seed, [50, safety][::2*side-1],
                      [TRIBRID]*2, rival, dict(selection=f'rl-seat-{side}', policy=player)))


def aggressive(root, side):
    model = json.loads((HERE/'tri-rl-model.json').read_text())['0']['policy']
    rival = actor(0, [0, 1, 2], 6, 1, 55, 1)
    left, right = (rival, model) if side else (model, rival)
    verify(root, (f'rush-{side}', 72400500, [0, 0], [TRIBRID]*2, left,
                  dict(selection=f'rl-seat-{side}', policy=right)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('safety', type=int, choices=(0, 50, 100))
    args = parser.parse_args()
    folder = args.root.resolve()
    folder.mkdir(mode=0o700)
    replay(folder, args.safety)
    if args.safety == 0:
        for side in (0, 1):
            aggressive(folder, side)

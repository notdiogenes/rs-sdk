"""Replay the nine frozen melee actors across full Lite, trimmed Lite and direct."""
import argparse
import json
from pathlib import Path

from arena_model import verify
from league import POOL
from loadouts import CONTENDERS
from run import HERE


def probe(seed):
    models = json.loads((HERE/'tick-model.json').read_text())['champions']
    if seed == 2350038:
        return (str(seed), seed, [50, 0], [CONTENDERS['mixed']]*2, POOL['guard'],
                dict(selection='tick', policy=models['mixed']['0']))
    a, b, left, right = {
        902: ('monk', 'hide', 0, 50),
        903: ('mixed', 'monk', 50, 100),
        904: ('hide', 'mixed', 100, 0),
        905: ('monk', 'mixed', 50, 100),
        906: ('hide', 'monk', 0, 0),
    }[seed]
    return (str(seed), seed, [left, right], [CONTENDERS[a], CONTENDERS[b]],
            models[a][str(left)], dict(selection='tick', policy=models[b][str(right)]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('seed', type=int, choices=[*range(902, 907), 2350038])
    args = parser.parse_args()
    args.root.mkdir(mode=0o700, exist_ok=True)
    verify(args.root.resolve(), probe(args.seed))

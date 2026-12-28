"""Verify the first fixed example from each rule set and start with two Lite clients."""
import argparse
from pathlib import Path

from compare import read
from hybrid import PANELS, record, schedule
from hybrid_report import key
from mobile_compare import compare_arena
from run import run


def replay(out, panel, candidate):
    games, networks = schedule(panel, [candidate])
    first, count = PANELS[panel]
    out.mkdir(mode=0o700)
    for group, (rival, side) in enumerate([('mixed', 0), ('field', 1), ('feint', 0), ('bis', 1)]):
        seed = first + group*count
        game = next(g for g in games if key(g) == (seed, candidate, rival, side))
        plans = [dict(p, network=networks[name]) if name else p
                 for name, p in zip(game['agents'], game['mobile'], strict=True)]
        paths = [out/f'{group}-{kind}' for kind in ('arena', 'direct')]
        for path, mode in zip(paths, ('arena', 'direct'), strict=True):
            run(path, mode, seed, 1, 2, [50, 50], mobile=plans, gear=game['gear'])
        result = compare_arena(*paths)
        direct, _ = read(paths[1])
        print(rival, result, record(game, direct['results'][0]), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('panel', choices=('first', 'confirm'))
    parser.add_argument('candidate')
    args = parser.parse_args()
    replay(args.out.resolve(), args.panel, args.candidate)

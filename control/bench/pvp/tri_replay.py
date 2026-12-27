"""Compare tribrid frames and actions from two Lite clients and the direct worker."""
import argparse
from pathlib import Path

from arena import fleet_match
from arena_model import verify
from compare import read


def replay(root, safety):
    seed = 382000 + safety
    gear, entry = fleet_match('tri', safety)
    other = {0: 50, 50: 100, 100: 0}[safety]
    verify(root, (str(seed), seed, [other, safety], gear, fleet_match('tri', other)[1]['policy'], entry))
    _, frames = read(root/f'{seed}-arena')
    for side in range(2):
        views = [f['views'][side] for f in frames]
        def amount(v, item):
            return next((n for _, i, n in v['pack'] if i == item), 0)
        spells = sum(amount(a, 556) - amount(b, 556) == 1 for a, b in zip(views, views[1:]))
        darts = min((amount(v, 811) for v in views if v['weapon'] != 811), default=500)
        if not spells or darts >= 500 or not any(v['energy'] < 100 for v in views):
            raise ValueError(f'Missing combat style for seat {side}')
        print(side, spells, 'casts,', 500-darts, 'confirmed darts', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700)
    for safety in (0, 50, 100):
        replay(root, safety)

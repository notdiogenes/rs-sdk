"""Fixed two-seat Lite replays for the new magic cues and weapon-switch fixtures."""
import argparse
from pathlib import Path

from compare import read
from frontier import SEEDS, schedule
from mobile_compare import compare_arena
from run import run


def replay(out):
    games, nets = schedule('confirm', ['punish'])
    first, count = SEEDS['confirm']
    out.mkdir(mode=0o700)
    # Both seats versus Wave. Cover each mode and depth without outcome filtering.
    for index, (rival, side) in enumerate((('wave', 0), ('weave', 1), ('darts', 0), ('wave', 1))):
        seed = first + index*count
        game = next(g for g in games if (g['seed'], g['rival'], g['side']) == (seed, rival, side))
        plans = [dict(p, network=nets[k]) if k else p
                 for k, p in zip(game['agents'], game['mobile'], strict=True)]
        paths = [out/f'{index}-{mode}' for mode in ('arena', 'direct')]
        for name, path in zip(('arena', 'direct'), paths, strict=True):
            run(path, name, seed, 1, 2, [50, 50], mobile=plans, gear=game['gear'])
        result = compare_arena(*paths)
        _, frames = read(paths[1])
        signals = sum(bool(f['views'][side].get('elementalCast')) for f in frames)
        if rival in ('wave', 'weave') and signals < 2:
            raise ValueError('Missing visible manual casts')
        print(rival, side, signals, result, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    replay(parser.parse_args().out.resolve())

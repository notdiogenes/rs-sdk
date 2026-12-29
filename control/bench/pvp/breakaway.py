"""Paired pursuit experiment on three committed Wilderness runners."""
import argparse
import gzip
import json
from pathlib import Path

import blue
import field_rl
import pivot

HERE = Path(__file__).resolve().parent
BASE = HERE / 'breakaway'
ARMS = ('frontier', 'repeat', 'south', 'adaptive', 'reserve')
RUNNERS = ('immediate', 'short', 'reactive')
BLOCKS = {30: ((1581000000, 192), (1582000000, 192)),
          1: ((1583000000, 48), (1584000000, 48))}


def schedule(level, first, count, arms=ARMS):
    deep = level == 30
    control = blue.release('frontier', deep, False)
    games, nets = pivot.schedule(first, count, dict.fromkeys(arms, control),
                                  dict.fromkeys(RUNNERS, blue.release('tri', deep, False)), deep)
    for g in games:
        g.update(breakaway=dict(strategy=g['candidate'], runner=g['rival']),
                 recordDamage=True, recordTimeout=True)
    return games, nets


def play(root, level, first, count, jobs, arms=ARMS):
    games, nets = schedule(level, first, count, arms)
    yield from field_rl.episodes(root, games, jobs, size=32*len(arms)*len(RUNNERS)*2, networks=nets)


def check_seeds(schedule_blocks=BLOCKS, previous=()):
    old = set(range(89000000, 89000768))
    for name in ('league', 'benchmark-v1', 'current-v1', 'frontier-ii'):
        for path in sorted((HERE/name).glob('*.jsonl.gz')):
            with gzip.open(path, 'rt') as src:
                for line in src:
                    row = json.loads(line)
                    seed = row['seed'] if isinstance(row, dict) else row[0] if isinstance(row[0], int) else row[1]
                    old.add(seed)
    old.update(previous)
    fresh = [n for blocks in schedule_blocks.values() for start, count in blocks for n in range(start, start+count)]
    if old.intersection(fresh) or len(set(fresh)) != len(fresh):
        raise ValueError('Seed reuse')
    print(len(old), 'prior seeds,', len(fresh), 'unseen seeds', flush=True)


def collect(folder, jobs, arms=ARMS, blocks_by_level=BLOCKS, previous=()):
    check_seeds(blocks_by_level, previous)
    folder.mkdir(parents=True, exist_ok=True)
    for level, blocks in blocks_by_level.items():
        for first, count in blocks:
            for offset in range(0, count, 32):
                start = first + offset
                dest = folder / f'{start}.gz'
                if dest.exists():
                    continue
                print('Level', level, start, flush=True)
                tmp = dest.with_suffix('.tmp')
                with gzip.open(tmp, 'wt', compresslevel=2) as out:
                    for g, row in play(folder, level, start, min(32, count-offset), jobs, arms):
                        data = [g['candidate'], g['rival'], g['side'], row['seed'],
                                row['outcome'], row['dead'], row['landed'], row['raceFrames']]
                        out.write(json.dumps(data, separators=(',', ':'))+'\n')
                tmp.replace(dest)


if __name__ == '__main__':
    from breakaway_report import compact, report
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('run', 'report', 'verify'))
    parser.add_argument('folder', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=7)
    args = parser.parse_args()
    out = (args.folder or BASE).resolve()
    if args.action != 'verify' and (not args.folder or out.is_relative_to(BASE)):
        parser.error('Use a separate output directory')
    if args.action == 'run':
        collect(out, args.jobs)
    if args.action != 'verify':
        for level, blocks in BLOCKS.items():
            for j, (start, n) in enumerate(blocks, 1):
                (out/f'level{level}-{j}.csv.gz').write_bytes(compact(out, start, n))
    report(out, verify=args.action == 'verify')

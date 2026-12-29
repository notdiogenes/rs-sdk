"""Run the archived benchmark or score a new challenger against the v1 ladder."""
import argparse
import csv
import gzip
import json
import tempfile
from pathlib import Path

import permanent as bench
import scorecard

BASE = bench.BASE


def build_report(directory, loader=bench.frozen, first=bench.FIRST):
    ids, x = scorecard.read(directory, loader, first)
    tables = scorecard.export(directory, ids, x)
    scorecard.dashboard(directory, ids, *tables)
    return tables


def verify():
    # Verify archived bytes, reconstruct every paired estimate and the browser data.
    with tempfile.TemporaryDirectory(dir=BASE.parent) as tmp:
        out = Path(tmp)
        ids, x = scorecard.read()
        tables = scorecard.export(out, ids, x)
        scorecard.dashboard(out, ids, *tables)
        for path in out.iterdir():
            compare = gzip.decompress if path.suffix == '.gz' else lambda raw: raw
            if compare(path.read_bytes()) != compare((BASE/path.name).read_bytes()):
                raise ValueError(f'Changed report: {path.name}')
        print('Verified archive, scores, comparisons, history and leaderboard')


def challenge(directory, plans, previous, first, jobs):
    """One new policy per cell. Retest the incumbents on unused confirmation seeds."""
    if set(plans) != set(bench.CELLS) or first == bench.FIRST:
        raise ValueError('Supply all four cells and a fresh confirmation seed base')
    bench.first_seed('escape1', 'confirmation', first)
    with (BASE/'scores.csv').open() as stream:
        leaders = {r['model'] for r in csv.DictReader(stream)
                   if r['block'] == 'reference' and r['rank'] == '1'}
    keep = {'script', 'frontier', 'wide', 'depth', previous, *bench.FIELD, *leaders}

    def load(cell):
        actors, ids = bench.frozen(cell)
        kit, plan = plans[cell]
        if (kit.get('deep') != cell.endswith('30') or kit.get('deathmatch') != cell.startswith('deathmatch')
                or previous not in ids or 'challenger' in ids):
            raise ValueError('Incompatible kit or control')
        key = bench.digest([kit, plan])
        actors[key] = (kit, plan)
        ids['challenger'] = key
        selected = {n: h for n, h in ids.items() if n in keep or n == 'challenger'}
        return {h: actors[h] for h in selected.values()}, selected

    bench.play(directory, jobs, load, first)
    bench.archive(directory, directory, load, first)
    ids, values = scorecard.read(directory, load, first)
    names = ids[bench.CELLS[0]]
    tables = scorecard.summaries(ids, values, dict.fromkeys(names, previous))
    for name, table in zip(('scores', 'opponents', 'comparisons'), tables, strict=True):
        (directory/(name+'.csv')).write_text(scorecard.csvtext(table))
    (directory/'challenge.json').write_bytes(bench.encode(dict(previous=previous, plans=plans, first=first)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('verify', 'run', 'challenge', 'report'))
    parser.add_argument('out', nargs='?', type=Path)
    parser.add_argument('--jobs', type=int, default=6)
    parser.add_argument('--plans', type=Path)
    parser.add_argument('--previous', default='depth')
    parser.add_argument('--fresh', type=int)
    args = parser.parse_args()
    if args.action == 'verify':
        verify()
        return
    if not args.out or args.out.resolve().is_relative_to(BASE.resolve()):
        parser.error('Choose a separate output directory')
    out = args.out.resolve()
    if args.action == 'challenge':
        if not args.plans or args.fresh is None:
            parser.error('Specify --plans and --fresh')
        challenge(out, json.loads(args.plans.read_text()), args.previous, args.fresh, args.jobs)
        return
    if args.action == 'run':
        bench.play(out, args.jobs, bench.frozen)
    bench.archive(out, out)
    build_report(out)
    print(out/'leaderboard.html')


if __name__ == '__main__':
    main()

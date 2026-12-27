"""Independent safety 50 replication with fixed opponents, checkpoints and seats."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

import numpy as np

from freeze_rl import HERE, paired, schedule

START = 78100000
COUNT = 192
ACTORS = ('pressure', 'adaptive', 'release')


def games():
    frozen = json.loads((HERE/'freeze-selective-model.json').read_text())
    for m in schedule(START, COUNT, frozen, 'final'):
        if m['safety'] == 50 and m['candidate'] in ACTORS:
            yield m


def summarize(rows):
    scores = defaultdict(Counter)
    per_seed = defaultdict(lambda: defaultdict(Counter))
    for r in rows:
        name = r['actor']
        scores[name].update(fights=1, wins=r['win'], survived=r['alive'], ko=int(r['end']=='ko'),
                            exits=int(r['end']=='exit'), draws=int(r['end']=='draw'),
                            requests=r['requests'], casts=r['casts'], impacts=r['impacts'])
        per_seed[r['seed']][name].update(wins=r['win'], survived=r['alive'])
    if set(scores) != set(ACTORS) or len(per_seed) != COUNT or any(
            scores[n]['fights']*len(ACTORS) != len(rows) for n in ACTORS):
        raise ValueError('Incomplete panel')
    # Resample whole seeds together across seats and locations.
    draws = np.random.default_rng(235).integers(0, COUNT, (10000, COUNT))
    deltas = {}
    for control in ('pressure', 'release'):
        deltas[control] = {}
        for metric in ('wins', 'survived'):
            diff = np.array([c['adaptive'][metric]-c[control][metric] for c in per_seed.values()])
            rates = diff[draws].sum(axis=1)*100/scores[control]['fights']
            deltas[control][metric] = dict(points=round(float(diff.sum())*100/scores[control]['fights'], 2),
                                           interval=np.quantile(rates, [.025, .975]).round(2).tolist())
    return dict(scores=scores, adaptiveMinus=deltas)


def report(rows):
    panels = {}
    for mode in ('escape', 'deathmatch'):
        group = [r for r in rows if r['mode'] == mode]
        panels[mode] = {'both': summarize(group)}
        for depth in (1, 30):
            panels[mode][str(depth)] = summarize([r for r in group if r['level'] == depth])
    return dict(firstSeed=START, seeds=COUNT, safety=50, fights=len(rows), panels=panels)


def run(root, jobs):
    rows = []
    with (root/'matches.jsonl').open('x') as out:
        for m, r, (win, alive), _ in paired(root, games(), jobs):
            i = m['side']
            kit = r['gear'][i]
            stats = r['stats'][i]
            record = dict(level=30 if kit['deep'] else 1, mode='deathmatch' if kit['deathmatch'] else 'escape',
                          seed=m['seed'], seat=i, actor=m['candidate'], rival=m['rival'], end=r['outcome'],
                          win=win, alive=alive, ticks=r['ticks'], requests=int('tick' in r.get('freezeLog', {})),
                          casts=stats['casts'], impacts=stats['impacts'])
            rows.append(record)
            out.write(json.dumps(record)+'\n')
    (root/'safety50-results.json').write_text(json.dumps(report(rows), indent=2)+'\n')


def replay(root, mode):
    from arena_model import verify
    from field_rl import NETS

    root.mkdir(exist_ok=True)
    seed, expected = {'escape': (78100025, 'exit'), 'deathmatch': (78100008, 'ko')}[mode]
    match, = [m for m in games() if m['seed'] == seed and m['side'] == 1 and m['candidate'] == 'adaptive'
              and m['gear'][0]['deep'] and m['gear'][0]['deathmatch'] == (mode == 'deathmatch')]
    rival, actor = [dict(p, network=NETS[k]) if k else p
                    for p, k in zip(match['mobile'], match['agents'], strict=True)]
    if mode == 'deathmatch':
        verify(root, (mode, seed, [50, 50], match['gear'], rival, dict(selection='adaptive', policy=actor)))
    else:
        # The untrimmed world has nearby aggressive NPCs on this seed.
        from mobile_compare import compare_arena
        from run import run as simulate
        paths = [root/f'{mode}-{kind}' for kind in ('arena', 'direct')]
        for path, kind in zip(paths, ('arena', 'direct'), strict=True):
            simulate(path, kind, seed, 1, 2, [50, 50], mobile=[rival, actor], gear=match['gear'])
        print(mode, 'adaptive', compare_arena(*paths))
    result = json.loads((root/f'{mode}-direct'/'result.json').read_text())['results'][0]
    if result['outcome'] != expected:
        raise ValueError('Changed level 30 result')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=1)
    parser.add_argument('--replay', choices=['escape', 'deathmatch'])
    args = parser.parse_args()
    root = args.root.resolve()
    if args.replay:
        replay(root, args.replay)
    else:
        root.mkdir(mode=0o700)
        run(root, args.jobs)

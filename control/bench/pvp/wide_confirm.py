"""Repeat Blue's escape survival comparison on two new blocks of paired seeds."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path

import numpy as np

import wide
from hybrid_report import totals
from population_referee import stats, difference
from rush_gate import save

OUTPUT = wide.HERE/'wide-confirm.json'
FIRST = 1052010000
COUNT = 32
PLAYERS = ('blue', 'priorBlue')


def fixtures(model):
    games, nets = [], {}
    for i, deep in enumerate((False, True)):
        actors = {'blue': wide.league.entrant('blue', model['final']['policy'], deep, False),
                  'priorBlue': wide.pool.fighter('priorBlue', deep, False)}
        foes = {name: wide.pool.fighter(name, deep, False) for name in wide.pool.TEST}
        group, networks = wide.pivot.schedule(FIRST+i*COUNT, COUNT, actors, foes, deep, False)
        for game in group:
            game['agents'] = [f'{i}/{a}' if a else None for a in game['agents']]
        games.extend(group)
        nets.update({f'{i}/{key}': net for key, net in networks.items()})
    return games, nets


def summarize(model, data):
    rows = wide.league.checked(data, fixtures(model))
    results = {}
    rng = np.random.default_rng(235)
    for name, levels in (('escape1', (0,)), ('escape30', (1,)), ('combined', (0, 1))):
        seeds = [FIRST+i*COUNT+k for i in levels for k in range(COUNT)]
        weights = np.hstack([rng.multinomial(COUNT, np.full(COUNT, 1/COUNT), 5000) for _ in levels])
        values, fighters = {}, {}
        for player in PLAYERS:
            by_seed = defaultdict(list)
            for r in rows:
                if r['candidate'] == player and r['seed'] in seeds:
                    by_seed[r['seed']].append(r)
            values[player] = np.stack([totals(by_seed[s]) for s in seeds])
            fighters[player] = stats(values[player], [r for s in seeds for r in by_seed[s]])
        results[name] = dict(fighters=fighters, difference=difference(values['blue'], values['priorBlue'], weights))
    return dict(starts=len(rows), first=FIRST, last=FIRST+2*COUNT-1,
                sha256=hashlib.sha256(data).hexdigest(), **results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('run', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    model = json.loads(wide.MODEL.read_text())
    if args.action == 'verify':
        if summarize(model, wide.archive('confirm')) != json.loads(OUTPUT.read_text()):
            raise ValueError('Changed escape comparison')
        print('Reproduced the independent escape comparison')
        return
    if not args.root or not 1 <= args.jobs <= 9:
        parser.error('Specify the completed training directory and 1 to 9 workers')
    root = args.root.resolve()
    if json.loads((root/wide.MODEL.name).read_text()) != model:
        raise ValueError('Expected frozen Blue policies')
    data = wide.play(root, 'confirm', fixtures(model), args.jobs)
    save(root/OUTPUT.name, summarize(model, data))


if __name__ == '__main__':
    main()

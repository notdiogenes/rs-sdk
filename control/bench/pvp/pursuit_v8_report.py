"""Score Pursuit's release tests without changing the permanent leaderboard."""
import csv
import gzip
import json
from itertools import product

import numpy as np

import breakaway_report as race
import frontier_ii_report as field
import permanent as v1
import scorecard as sc
from pursuit_v8 import (RACES, N, PROFILES, PRAYERS, HUNTERS, COUNT, EXTRA, RACERS, fixtures)


def load_runners(path, first, count=N):
    rows = []
    expected = product(range(first, first+count), HUNTERS, PROFILES, (0, 1))
    with gzip.open(path, 'rt') as src:
        for r, key in zip(csv.DictReader(src), expected, strict=True):
            row = {k: v if k in ('prayer', 'runner', 'strategy', 'result', 'prefix') else int(v)
                   for k, v in r.items()}
            if (row['seed'], row['strategy'], (row['runner'], row['prayer']), row['side']) != key:
                raise ValueError('Invalid runner slot')
            rows.append(row)
    for prayer in PRAYERS:
        race.check([r for r in rows if r['prayer'] == prayer], first, count, HUNTERS)
    return rows


def runner_cards(folder):
    rows, scores, effects = [], [], []
    for j, start in enumerate(RACES, 1):
        rows.extend(load_runners(folder/f'runners-{j}.csv.gz', start))
    original = set(zip(race.RUNNERS, PRAYERS))
    rng = np.random.default_rng(235)
    for block, starts in [('all', RACES), ('first', RACES[:1]), ('repeat', RACES[1:])]:
        weights = np.hstack([rng.multinomial(N, [1/N]*N, 5000) for _ in starts]).astype(float)
        groups = {'balanced': PROFILES, 'original': original}
        if block == 'all':
            groups.update({name: [p for p in PROFILES if p[0] == name] for name in race.RUNNERS})
            groups.update({'/'.join(p): [p] for p in PROFILES})
        for group, profiles in groups.items():
            selected = [r for r in rows if (r['runner'], r['prayer']) in profiles
                        and any(s <= r['seed'] < s+N for s in starts)]
            tag = dict(block=block, panel=group)
            values = {}
            for arm in HUNTERS:
                data = [r for r in selected if r['strategy'] == arm]
                card = race.score(data)
                scores.append(dict(**tag, model=arm, **card,
                                   score=sc.rate(5*card['wins']+4*(len(data)-card['deaths']), 5*len(data))))
                win = np.array([r['result']=='win' for r in data], float)
                dead = np.array([r['result'] in ('death','mutual') for r in data], float)
                values[arm] = np.stack([win+.8*(1-dead), 100*win, 100*dead])
            for arm in HUNTERS[1:]:
                delta = (values['selective']-values[arm]).reshape(3, -1, 2*len(profiles)).mean(axis=2)
                draws = delta @ weights.T / delta.shape[1]
                row = dict(**tag, model='selective', control=arm)
                for i, metric in enumerate(('score', 'winPP', 'deathPP')):
                    row[metric] = round(float(delta[i].mean()), 6)
                    row[metric+'Low'], row[metric+'High'] = sc.interval(draws[i])
                effects.append(row)
    return scores, effects


def field_cards(folder):
    meta = dict(safety=50, source=v1.MANIFEST_SHA256, cells={})
    cards, opponents, paired, blocks = [], [], [], {}
    for cell in v1.CELLS:
        entry, slots, x = field.read_lineup(folder/f'{cell}.jsonl.gz', cell, COUNT, RACERS, *fixtures(cell))
        if slots != list(v1.FIELD + EXTRA):
            raise ValueError('Opponent order')
        if cell != 'escape30' and not np.array_equal(x[0], x[RACERS.index('frontier')]):
            raise ValueError('Changed fallback')
        meta['cells'][cell] = entry
        blocks[cell] = [g[:, None] for g in np.split(x, 2, axis=1)]
    modes = {c: [c] for c in v1.CELLS}
    modes.update(escape=['escape1', 'escape30'], deathmatch=['deathmatch1', 'deathmatch30'])
    for panel, names, sl in [('fixed', v1.FIELD, slice(len(v1.FIELD))), ('extra', EXTRA, slice(len(v1.FIELD), None))]:
        for mode, cells in modes.items():
            for block in ['first', 'repeat', 'all']:
                groups = [x[:, :, :, sl] for c in cells for label, x in zip(('first', 'repeat'), blocks[c], strict=True)
                          if block in ('all', label)]
                tag = dict(panel=panel, mode=mode, block=block)
                field.summarize(names, groups, COUNT//2, tag, cards, opponents, paired, RACERS)
    return meta, cards, opponents, paired


def report(folder, verify=False):
    runners, effects = runner_cards(folder)
    meta, cards, opponents, paired = field_cards(folder)
    meta['runners'] = dict(starts=len(RACES)*N*len(HUNTERS)*len(PROFILES)*2, first=RACES, seedsPerBlock=N)
    checks = {}
    for panel in ('balanced', 'original'):
        scores = {r['model']:r for r in runners if r['panel']==panel and r['block']=='all'}
        checks[panel] = (scores['selective']['score'] > scores['repeat']['score'] and
                         scores['selective']['deaths'] < scores['repeatReserve']['deaths'])
    for r in paired:
        if (r['panel']=='fixed' and r['block']=='all' and r['control']=='frontier'
                and r['mode'] in ('escape30', 'escape')):
            checks[r['mode']] = r['score'] >= -.02
    meta['benchmarkChecks'] = checks
    files = {'manifest.json': json.dumps(meta, indent=2)+'\n'}
    for name, data in [('runners', runners), ('runner-pairs', effects), ('scores', cards),
                       ('opponents', opponents), ('paired', paired)]:
        files[name+'.csv'] = sc.csvtext(data)
    for name, text in files.items():
        path = folder/name
        if verify:
            if path.read_text() != text:
                raise ValueError(f'Changed {name}')
        else:
            path.write_text(text)
    print('Arena benchmark checks', checks, 'field fights', sum(c['simulations'] for c in meta['cells'].values()))
    return checks

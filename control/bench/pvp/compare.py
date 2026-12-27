"""Compare two Lite observations and the stationary melee subset of a direct batch."""
import json
from pathlib import Path
import sys

def read(directory):
    result = json.loads((directory / 'result.json').read_text())
    with (directory / 'frames.jsonl').open() as stream:
        frames = [json.loads(line) for line in stream]
    return result, frames

def checked(rows, result):
    if len(rows) != result['ticks'] + 1 or not rows or rows[0]['hp'] != [99,99]:
        raise ValueError('Bad start or frame count')
    for tick, row in enumerate(rows):
        if row['tick'] != tick or row['actions'] != ([2,1] if tick == 0 else [None,None]):
            raise ValueError(f'Unexpected tick or action at {tick}')
        hp = row['hp']
        if len(hp) != 2 or not all(0 <= x <= 99 for x in hp) or (0 in hp) != (tick == len(rows)-1):
            raise ValueError(f'Invalid HP or terminal state at {tick}')
    if result['hp'] != rows[-1]['hp']:
        raise ValueError('Incorrect result')
    return rows

def lite(rows, result):
    projected = []
    for row in rows:
        for obs in row['obs']:
            for entity in ('player','foe'):
                obs[entity].pop('name', None)  # disposable accounts
        projected.append(dict(seed=result['seed'], tick=row['tick'], hp=[o['player']['hp'] for o in row['obs']],
                              actions=[a['target'] if a and a['option']==2 and a['result']['success'] else None for a in row['actions']]))
    return checked(projected, result)

def compare(full, arena, direct):
    f, left = read(full)
    a, right = read(arena)
    d, batch = read(direct)
    if (f['mode'],a['mode'],d['mode']) != ('full','arena','direct') or f['seed'] != a['seed']:
        raise ValueError('Expected matching full and arena runs plus a direct batch')
    seed = f['seed']
    ref = lite(left, f)
    if ref != lite(right, a):
        raise ValueError('Full and arena HP/action traces differ')
    [result] = [r for r in d['results'] if r['seed'] == seed]
    if ref != checked([r for r in batch if r['seed'] == seed], result):
        raise ValueError('Direct HP/action trace differs')
    for i,(x,y) in enumerate(zip(left,right)):
        if x != y:
            fields = [k for u,v in zip(x['obs'],y['obs']) for k in u if u[k]!=v[k]]
            raise ValueError(f'Lite observation/action difference at tick {i}: {fields}')
    return dict(seed=seed, matched=len(ref), hp=f['hp'], full=f['tps'], arena=a['tps'], directBatch=d['tps'])

if __name__ == '__main__':
    print(json.dumps(compare(*map(Path, sys.argv[1:]))))

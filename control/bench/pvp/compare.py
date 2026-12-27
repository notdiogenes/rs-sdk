"""Compare two Lite observations and the policy inputs and outputs of a direct batch."""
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
    policy = result.get('policy')
    learned_threshold = policy[0] if policy else None
    last_eat = [-3,-3]
    for tick, row in enumerate(rows):
        if row['tick'] != tick or row['seed'] != result['seed']:
            raise ValueError(f'Unexpected seed or tick at {tick}')
        if 'food' in result and 'views' not in row:
            raise ValueError(f'Missing decision inputs at {tick}')
        hp = row['hp']
        dead = [v['dead'] for v in row['views']] if 'views' in row else [x==0 for x in hp]
        terminal = any(dead)
        if len(hp) != 2 or not all(0 <= x <= 99 for x in hp) or terminal != (tick == len(rows)-1):
            raise ValueError(f'Invalid HP or terminal state at {tick}')
        if 'views' not in row:
            if row['actions'] != ([2,1] if tick == 0 else [None,None]):
                raise ValueError(f'Unexpected action at {tick}')
            continue
        if any(len(row[k]) != 2 for k in ('views','actions','decisions')):
            raise ValueError('Expected exactly two fighters')
        for i, view in enumerate(row['views']):
            if (not hp[i] and not view['dead']) or view['hp'] != hp[i] or view['foe']['index'] != 2-i:
                raise ValueError(f'Wrong fighter at {tick}')
            if tick:
                prev = rows[tick-1]
                food = prev['views'][i]['food'].copy()
                decision = prev['decisions'][i] or {}
                if 'eat' in decision:
                    food.remove(decision['eat'])
                if food != view['food']:
                    raise ValueError(f'Unconfirmed consumption or inventory drift at {tick}')
            elif view['food'] != list(range(result['food'])) or view['foe']['hp'] is not None:
                raise ValueError('Invalid starting food or visible opponent HP')
            action = row['decisions'][i] or {}
            if 'safety' in result:
                threshold = 18 + (56 * result['safety'][i] + 50) // 100
                if policy and i == 0:
                    threshold = learned_threshold
                eligible = (not terminal and view['food'] and hp[i] <= threshold
                            and tick - last_eat[i] >= 3)
                if eligible and action != {'eat': view['food'][0]}:
                    raise ValueError(f'Missed meal or wrong slot at {tick}')
                if not eligible and 'eat' in action:
                    raise ValueError(f'Unexpected meal at {tick}')
            if 'eat' in action:
                if action['eat'] not in view['food'] or tick-last_eat[i] < 3:
                    raise ValueError(f'Invalid eat at {tick}')
                if policy and i == 0 and last_eat[i] == -3:
                    foe = view['foe']['hp']
                    learned_threshold = policy[1 if foe is not None and foe <= 45 else 2]
                last_eat[i] = tick
            attack = tick == 0 or last_eat[i] == tick - 1
            if row['actions'][i] != action.get('attack') or (terminal and action):
                raise ValueError(f'Unexpected action at {tick}')
            if attack and not terminal and action != {'attack':2-i}:
                raise ValueError(f'Missing attack at {tick}')
            if not attack and action and set(action) != {'eat'}:
                raise ValueError(f'Unexpected action at {tick}')
    if 'dead' in result and result['dead'] != dead:
        raise ValueError('Incorrect knockout')
    if result['hp'] != rows[-1]['hp']:
        raise ValueError('Incorrect result')
    return rows

def project(obs, tick):
    # Independently derive the policy input from the recorded client fields.
    player, foe = obs['player'], obs['foe']
    return dict(
        hp=player['hp'], maxHp=player['maxHp'], dead=player['isDead'] or player['animId'] == 836,
        weapon=next((item['id'] for item in obs['equipment'] if item['slot'] == 3), None),
        food=[item['slot'] for item in obs['inventory'] if item['id'] == 385],
        foe=dict(index=foe['index'], distance=foe['distance'], weapon=foe['weaponId'],
                 hp=foe['hp'], maxHp=foe['maxHp']),
        hits=[dict(type=e['type'], damage=e['damage']) for e in obs['combatEvents'] if e['tick'] == tick])


def lite(rows, result):
    projected = []
    for row in rows:
        for obs in row['obs']:
            for entity in ('player','foe'):
                obs[entity].pop('name', None)  # disposable accounts
        decisions = []
        for a in row['actions']:
            if a is None:
                decisions.append(None)
            elif not a['result']['success'] or a['option'] not in (1,2):
                raise ValueError('Lite rejected action')
            else:
                decisions.append({'eat':a['slot']} if a['option']==1 else {'attack':a['target']})
        frame = dict(seed=result['seed'], tick=row['tick'], hp=[o['player']['hp'] for o in row['obs']],
                     actions=[(a or {}).get('attack') for a in decisions])
        if 'views' in row:
            if row['views'] != [project(obs, row['tick']) for obs in row['obs']]:
                raise ValueError(f"Policy input differs from Lite at tick {row['tick']}")
            if decisions != row['decisions']:
                raise ValueError('Lite dispatch differs from policy')
            frame.update(views=row['views'], decisions=decisions)
        projected.append(frame)
    return checked(projected, result)

def compare(full, arena, direct):
    f, left = read(full)
    a, right = read(arena)
    d, batch = read(direct)
    if (f['mode'],a['mode'],d['mode']) != ('full','arena','direct') or f['seed'] != a['seed']:
        raise ValueError('Expected matching full and arena runs plus a direct batch')
    seed = f['seed']
    if any(f.get(k)!=a.get(k) or a.get(k)!=d.get(k) for k in ('food','safety','policy')):
        raise ValueError('Fixture mismatch')
    ref = lite(left, f)
    if ref != lite(right, a):
        raise ValueError('Full and arena HP/action traces differ')
    [result] = [r for r in d['results'] if r['seed'] == seed]
    fast = checked([r for r in batch if r['seed'] == seed], dict(result, **{k:d[k] for k in ('food','safety','policy') if k in d}))
    if len(ref) != len(fast):
        raise ValueError('Direct trace length differs')
    for i,(x,y) in enumerate(zip(ref,fast)):
        if x != y:
            raise ValueError(f'Direct observation/action difference at tick {i}: {x} != {y}')
    for i,(x,y) in enumerate(zip(left,right)):
        if x != y:
            fields = [k for u,v in zip(x['obs'],y['obs']) for k in u if u[k]!=v[k]]
            raise ValueError(f'Lite observation/action difference at tick {i}: {fields}')
    return dict(seed=seed, matched=len(ref), eats=sum('eat' in (a or {}) for r in ref
        for a in r.get('decisions',[])), hp=f['hp'], full=f['tps'], arena=a['tps'], directBatch=d['tps'])

if __name__ == '__main__':
    print(json.dumps(compare(*map(Path, sys.argv[1:]))))

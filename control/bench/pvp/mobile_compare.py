from collections import Counter

from compare import read, project


def mobile_view(obs, tick, kit=None, prev=None):
    view = project(obs, tick)
    weapons = (kit['worn']['3'], kit['spare']) if kit else (1319, 1333)
    spares = [x for x in obs['inventory'] if x['id'] in weapons]
    if kit and kit.get('tribrid'):
        spare = spares[0]
    else:
        spare, = spares
    if kit:
        if 1231 in weapons:
            view.update(energy=obs['energy'], armed=obs['armed'])
        worn = {i['slot']: i['id'] for i in obs['equipment']}
        shield = kit['worn'].get('5', 0)
        view.update(worn=[worn.get(i, -1) for i in range(14)], shield=shield,
                    shieldSlot=next((x['slot'] for x in obs['inventory'] if x['id'] == shield), -1))
    if kit and kit.get('deep') and not kit.get('deathmatch'):
        view.update(breakContact=True)
    if kit and kit.get('field'):
        def impact(who):
            return obs[who]['spotanimId'] == 179 and (not prev or prev[who]['spotanimId'] != 179)
        own = obs['player']['animId']
        if own in (1658, 929) and (not prev or prev['player']['animId'] != own):
            view['swing'] = 4151 if own == 1658 else 811
        if obs['player']['animId'] == 401 and (not prev or prev['player']['animId'] != 401):
            view['staffSwing'] = True
        anim = obs['foe']['animId']
        if anim in (711, 727, 1162, 1167) and (not prev or prev['foe']['animId'] != anim):
            view['elementalCast'] = True
        view.update(incoming=anim in (710, 1161) and (not prev or prev['foe']['animId'] != anim),
                    foeX=obs['foe']['x'], foeZ=obs['foe']['z'], impact=impact('foe'), caught=impact('player'))
    allowed = [14, 10, 11, 9]
    if kit and kit.get('tribrid'):
        allowed.extend([12, 13])
        view.update(pack=[[x['slot'], x['id'], x['count']] for x in obs['inventory']],
                    overhead=obs['foe']['headicons'] & 56)
    prayers = obs['prayers']
    view.update(x=obs['player']['worldX'], z=obs['player']['worldZ'],
                slot=spare['slot'], spare=spare['id'], points=prayers['prayerPoints'],
                active=[n for n in allowed if prayers['activePrayers'][n]])
    return view


def dispatch(action):
    if action is None:
        return None
    if not action['result']['success']:
        raise ValueError('Lite rejected action')
    if action.get('option') == 2:
        return {'attack': action['target']}
    if action.get('option') == 1:
        return {'eat': action['slot']}
    return {k: v for k, v in action.items() if k != 'result'}


def check_effect(view, act, after, following=None, previous=None, third=None, rooted=False):
    if 'charge' in act:
        def runes(v):
            return {i: n for _, i, n in v['pack'] if i in (554, 565, 556)}
        if len(runes(view)) != 3 or {i: n-3 for i, n in runes(view).items()} != runes(after):
            raise ValueError('Unconfirmed Charge')
    if 'equip' in act and 'pack' in view:
        if act['equip'] not in after['worn'] and not after['dead']:
            raise ValueError('Unconfirmed tribrid equipment')
        return
    if 'equip' in act and act['equip'] == view.get('shield'):
        # A queued death can block a shield restore while regeneration shows
        # 1 HP. Require the same fighter's death, never infer it from low HP.
        if view.get('hp') == after.get('hp') == 1 and (
                after.get('dead') or (following and following['dead'])):
            return
        if after['worn'][5] != act['equip'] or after['shieldSlot'] != -1:
            raise ValueError('Unconfirmed shield')
        return
    if 'equip' in act and (after['weapon'], after['spare']) != (act['equip'], view['weapon']):
        raise ValueError('Unconfirmed gear switch')
    if 'special' in act and (view['weapon'] != 1231 or view['armed'] or view['energy'] < 25 or
                             not (after['armed'] or after['energy'] < view['energy'] or after['dead'])):
        raise ValueError('Unconfirmed special')
    if 'pray' in act and (act['pray'] in after['active']) == (act['pray'] in view['active']):
        raise ValueError('Unconfirmed prayer')
    if 'walk' in act and (view['x'], view['z']) == (after['x'], after['z']):
        # Seed 2350038. Require both a lethal client hit and confirmed death.
        # Replay referee only. A walk issued during an active bind cannot move.
        if rooted or after.get('dead') or after.get('caught'):
            return
        if (previous and view['hp'] == after['hp'] == 1 and
                any(h['type'] == 'damage_taken' and h['damage'] >= previous['hp'] for h in view['hits'])
                and following and (following['dead'] or
                                   (following['hp'] == 1 and third and third['dead']))):
            return
        raise ValueError('No movement')
    if 'eat' in act and (act['eat'] not in view['food'] or act['eat'] in after['food']):
        raise ValueError('Unconfirmed meal')


def compare_mobile(full, arena, direct):
    return _compare([(full, 'full'), (arena, 'arena')], direct)


def compare_arena(arena, direct):
    """Check private duels where full-world NPC spawns change the encounter."""
    return _compare([(arena, 'arena')], direct)


def _compare(clients, direct):
    d, rows = read(direct)
    final, = d['results']
    streams = []
    for path, mode in clients:
        f, frames = read(path)
        if f['mode'] != mode or d['mode'] != 'direct':
            raise ValueError('Incorrect modes')
        if not f['mobile'] or f['mobile'] != d['mobile']:
            raise ValueError('Mismatched policies')
        if not f.get('gear') == d.get('gear') == final.get('gear'):
            raise ValueError('Mismatched equipment')
        for field in ('seed', 'hp', 'dead', 'ticks', 'outcome'):
            if f[field] != final[field]:
                raise ValueError('Mismatched ' + field)
        if not len(frames) == len(rows) == final['ticks']+1:
            raise ValueError('Mismatched frame count')
        streams.append(frames)
    kits = final.get('gear', [None, None])
    counts = Counter()
    for t, r in enumerate(rows):
        if not r['tick'] == t or r['seed'] != final['seed']:
            raise ValueError('Mismatched seed or tick')
        for frames in streams:
            frame = frames[t]
            if frame['tick'] != t:
                raise ValueError('Mismatched Lite tick')
            views = [mobile_view(obs, t, kits[i], frames[t-1]['obs'][i] if t else None) for i, obs in enumerate(frame['obs'])]
            actions = list(map(dispatch, frame['actions']))
            if [list(map(dispatch, batch)) for batch in frame.get('additional', [])] != r.get('extras', []):
                raise ValueError(f'Extra action mismatch at tick {t}')
            if not views == frame['views'] == r['views'] or not actions == frame['decisions'] == r['decisions']:
                raise ValueError(f'Policy input or decision mismatch at tick {t}')
            for obs in frame['obs']:
                for k in ('player', 'foe'):
                    obs[k].pop('name', None)
        if any(stream[t] != streams[0][t] for stream in streams[1:]):
            raise ValueError(f'Raw Lite mismatch at tick {t}')

        dead = [v['dead'] for v in views]
        end = 'ko' if any(dead) else 'exit' if any(v['z'] < 3520 for v in views) else None
        if not end and views[0].get('breakContact') and views[0]['foe']['distance'] >= 12:
            end = 'draw'
        if end != (final['outcome'] if t == final['ticks'] else None):
            raise ValueError('Wrong terminal frame')
        for i, act in enumerate(actions):
            if act:
                if end:
                    raise ValueError('Action after terminal state')
                counts[next(iter(act))] += 1
                following = rows[t+2]['views'][i] if t+2 < len(rows) else None
                previous = rows[t-1]['views'][i] if t else None
                third = rows[t+3]['views'][i] if t+3 < len(rows) else None
                # The engine processes this packet on the next frame, just as
                # recorder.check validates the preceding action in batch play.
                rooted = rows[t+1].get('rooted', [False, False])[i]
                check_effect(views[i], act, rows[t+1]['views'][i], following, previous, third, rooted)
    if final['dead'] != dead or final['hp'] != [v['hp'] for v in views]:
        raise ValueError('Incorrect final HP or death flag')
    return dict(seed=final['seed'], outcome=end, frames=len(rows), counts=dict(counts))


if __name__ == '__main__':
    from pathlib import Path
    import sys
    print(compare_mobile(*map(Path, sys.argv[1:])))

"""Referee-only combat accounting for the matched level-30 tribrid bench."""
from collections import Counter, namedtuple

from walk_rl import metrics, score

# Same order as combat-audit.ts. Frame t precedes input t. The last frame
# contains terminal observations only. Hitmarks at t+1 follow input t.
Frame = namedtuple('Frame', 'ready bind gap hp food prayer z foe_z special lethal energy '
                            'impact armed dagger delay')


def accuracy(attack, defence):
    """P(uniform integer 0..attack > uniform integer 0..defence)."""
    if min(attack, defence) < 0:
        raise ValueError('Negative roll bound')
    lower = min(attack, defence + 1)
    wins = lower*(lower+1)//2 + (attack-lower)*(defence+1)
    return wins / ((attack+1)*(defence+1))


def mean_damage(maximum, hp):
    cap = min(maximum, hp)
    return (cap*(cap+1)/2 + (maximum-cap)*cap)/(maximum+1)


def roll_stats(rolls, side):
    out = Counter()
    for r in rolls:
        own = r['side'] == side
        chance = accuracy(r['attack'], r['defence'])
        maximum, hp = r['max'], r['hp']
        reduced = maximum*6//10
        limit = reduced if r['protected'] else maximum
        expected = chance*mean_damage(limit, hp)
        if r.get('damage', 0) > min(limit, hp):
            raise ValueError('Damage above roll ceiling')
        style = r['style']
        for label in (('out', 'out_'+style) if own else ('in', 'in_'+style)):
            out[label+'_rolls'] += 1
            out[label+'_accuracy_sum'] += chance
            out[label+'_accurate'] += int(r['accurate'])
            out[label+'_expected'] += expected
            out[label+'_rolled'] += r.get('damage', 0)
            out[label+'_protected'] += int(r['protected'])
            out[label+'_robes'] += int(r['robes'])
        if own:
            out['lethalRolls'] += int(hp > 0 and limit >= hp)
            out['lethalDamage'] += int(hp > 0 and r.get('damage', 0) >= hp)
        else:
            # Isolate only the 40% max-hit reduction, holding accuracy and HP fixed.
            swing = chance*(mean_damage(maximum, hp)-mean_damage(reduced, hp))
            out['mitigated' if r['protected'] else 'unprotectedExposure'] += swing
    return out

def latency(counts, label, start, end):
    if end is not None:
        if end < start:
            raise ValueError('Negative delay')
        counts[label+'N'] += 1
        counts[label+'Ticks'] += end-start


def actions(row, side):
    a = row['audit']
    frames = [Frame(*f) for f in a['frames']]
    commands = [pair[side] or {} for pair in a['commands']]
    rolls = [r for r in a['rolls'] if r['side'] == side]
    casts = [t for t, c in enumerate(commands) if c.get('component') == 1592]
    binds = [r for r in rolls if r['style'] == 'bind']
    hits = [t for t, f in enumerate(frames) if f.impact]
    if (len(frames) != len(commands) or len(frames) != row['ticks']+1
            or len(casts) > 1 or len(binds) > len(casts) or len(hits) > len(binds)
            or len(binds) != row['stats'][side]['casts']
            or len(hits) != row['stats'][side]['impacts']
            or (hits and not binds[0]['accurate'])):
        raise ValueError('Inconsistent frame, rune or freeze evidence')
    return frames, commands, rolls, casts, binds, hits


def combat(m, row):
    side = m['side']
    a = row['audit']
    frames, commands, rolls, casts, binds, hits = actions(row, side)
    counts = metrics(score(m, row))
    counts.update(roll_stats(a['rolls'], side))
    own, other = row['landed'][::1-2*side]
    end = frames[-1]
    out = row['outcome'] == 'exit'
    counts.update(ticks=row['ticks'], deaths=int(row['dead'][side]), exits=int(out),
                  ownExit=int(out and end.z < 3520), foeExit=int(out and end.foe_z < 3520),
                  bothExit=int(out and max(end.z, end.foe_z) < 3520),
                  dealt=sum(d for _, d in own), receivedDamage=sum(d for _, d in other),
                  prayerSpent=frames[0].prayer-end.prayer, foodLeft=end.food, energyLeft=end.energy,
                  diedWithFood=int(row['dead'][side] and end.food > 0),
                  meals=len(a['meals']), healed=sum(h for _, h in a['meals']),
                  overheal=sum(20-h for _, h in a['meals']))
    if [t for t, _ in a['meals']] != [t for t, c in enumerate(commands) if 'eat' in c]:
        raise ValueError('Meal command and engine heal disagree')
    shots = {r['tick'] for r in rolls}
    specials = {r['tick'] for r in rolls if r['style'] == 'dagger'}
    prev = None
    for t, f in enumerate(frames[:-1]):
        cmd = commands[t]
        counts['ready'] += f.ready
        counts['readyUsed'] += int(f.ready and t in shots)
        counts['cooldown'] += 1-f.ready
        counts['readyEquipIdle'] += int(f.ready and t not in shots and 'equip' in cmd)
        counts['readyMealIdle'] += int(f.ready and t not in shots and 'eat' in cmd)
        counts['readyPrayerIdle'] += int(f.ready and t not in shots and 'pray' in cmd)
        counts['readyNoInputIdle'] += int(f.ready and t not in shots and not cmd)
        if t in shots:
            if prev is not None:
                latency(counts, 'rollGap', prev, t)
            prev = t
        if f.ready and f.lethal:
            counts['lethalWindows'] += 1
            counts['lethalWindowUsed'] += int(t in shots)
        if f.ready and f.special:
            counts['specialWindows'] += 1
            counts['specialWindowUsed'] += int(t in specials)
            counts['specialArmedOrRequested'] += int(f.armed or 'special' in cmd)
        if 'equip' in cmd or 'eat' in cmd:
            name = 'switch' if 'equip' in cmd else 'meal'
            counts[name+'Commands'] += 1
            latency(counts, name+'ToRoll', t, next((r['tick'] for r in rolls if r['tick'] >= t), None))
            if name == 'meal':
                counts['mealAddedCooldown'] += max(0, frames[t+1].delay - max(f.delay-1, 0))
        counts['specialRequests'] += int('special' in cmd)
        counts['specialStarts'] += int(f.energy > frames[t+1].energy)

    counts.update(bindCommands=len(casts), bindRolls=len(binds), natureRunes=4*len(binds),
                  bindNoRoll=len(casts)-len(binds), freezeCheckFailed=int(bool(a['rejected'])),
                  splashes=sum(not r['accurate'] for r in binds),
                  accurateNoImpact=sum(r['accurate'] for r in binds)-len(hits))
    if casts:
        t = casts[0]
        counts['castDuringCooldown'] += int(not frames[t].ready)
        # Compare the first subsequent input with the original cooldown deadline.
        # A later command can itself change that deadline. This is descriptive.
        due = t + frames[t].delay
        if due > t:
            key = 'queuedRoll' if binds else 'queuedNoRoll'
            following = next((u for u in range(t+1, min(due+1, row['ticks'])) if commands[u]), None)
            if following is None:
                counts[key+'_quiet'] += 1
            else:
                when = 'before' if following < due else 'on'
                counts[f'{key}_{when}_{next(iter(commands[following]))}'] += 1
        if binds:
            latency(counts, 'commandToBind', t, binds[0]['tick'])
        else:
            counts['noRollCooldown'] += int(not frames[t].ready)
            counts['noRollLaterInput'] += int(any(commands[t+1:]))
            counts['noRollBeforeReady'] += int(t + frames[t].delay >= row['ticks'])
        if hits:
            latency(counts, 'commandToImpact', t, hits[0])
            latency(counts, 'impactToHit', hits[0], next((u for u, _ in own if u > hits[0]), None))
    return counts


def horizon(row, side, tick, first):
    """Measure from the shared pre-input frame, even for unexecuted choices."""
    frames, commands, rolls, casts, binds, impacts = actions(row, side)
    later = [r for r in rolls if r['tick'] >= tick]
    own, foe = row['landed'][::1-2*side]
    step, rival = row['step'][::1-2*side]
    counts = Counter(offers=1, changes=int(first is not None),
                     differentNow=int(first == tick), autoBind=int('chaseBind' in step),
                     eligibleBind=frames[tick].bind, ready=frames[tick].ready)
    d = step.get('intercept', {})
    second = d.get('second')
    if 'due' in d:
        counts['reconsidered'] += int(bool(second))
        counts['expired'] += int(not second)
        if second:
            counts['retry_'+second['choice']] += 1
    latency(counts, 'change', tick, first)
    if first is not None:
        counts['first_'+next(iter(commands[first]), 'idle')] += 1
    for key, stream in [('input', (u for u in range(tick, row['ticks']) if commands[u])),
                        ('roll', (r['tick'] for r in later)),
                        ('bindCommand', (u for u in casts if u >= tick)),
                        ('bindRoll', (r['tick'] for r in binds if r['tick'] >= tick)),
                        ('impact', (u for u in impacts if u > tick)),
                        ('positive', (u for u, _ in own if u > tick))]:
        latency(counts, key, tick, next(stream, None))
    if casts and casts[0] >= tick:
        t = casts[0]
        counts['castAtOffer'] += int(t == tick)
        if frames[t].ready:
            counts['issuedReady'] += 1
            counts['rolledReady'] += int(bool(binds))
        else:
            counts['issuedCooling'] += 1
            counts['rolledCooling'] += int(bool(binds))
    if 'chaseBind' in step:
        counts['autoBindSent'] += int(step['chaseBind'] in casts)
    counts['bindCheckFailed'] += int(any(t >= tick for t in row['audit']['rejected']))
    counts['bindNoRoll'] += counts['bindCommandN'] - counts['bindRollN']
    counts['splashes'] += sum(not r['accurate'] for r in later if r['style'] == 'bind')
    counts['equipmentFirst'] += int('equip' in commands[tick])
    counts['noInputFirst'] += int(not commands[tick])
    counts['prayerFirst'] += int('pray' in commands[tick])
    for h in (2, 4, 6, 8, 24, 30):
        end = tick+h
        at = frames[min(end, row['ticks'])]
        active = end < row['ticks']
        prefix = f't{h}_'
        counts[prefix+'active'] += int(active)
        counts[prefix+'contact'] += int(active and at.gap <= 9)
        counts[prefix+'adjacent'] += int(active and at.gap == 1)
        counts[prefix+'gapActive'] += at.gap*int(active)
        counts[prefix+'roll'] += int(any(r['tick'] < end for r in later))
        counts[prefix+'hit'] += int(any(tick < t <= end for t, _ in own))
        counts[prefix+'dealt'] += sum(d for t, d in own if tick < t <= end)
        counts[prefix+'taken'] += sum(d for t, d in foe if tick < t <= end)
        counts[prefix+'impact'] += int(any(tick < t <= end for t in impacts))
        counts[prefix+'separation'] += int(not active and row['outcome'] == 'draw')
    for name, log in [('own', step), ('foe', rival)]:
        counts[name+'Retreat6'] += int(tick <= log.get('retreatTick', -1) < tick+6)
    window = frames[tick:min(tick+6, row['ticks'])]
    counts['bindable6'] += sum(f.bind for f in window)
    counts['bindReady6'] += int(any(f.ready and f.bind for f in window))
    counts['lostRange6'] += int(any(f.gap > 9 for f in window))
    counts['noCastWindow6'] += int(not any(f.bind for f in window))
    counts['win30'] += int(row['ticks'] <= tick+30 and row['dead'][1-side] and not row['dead'][side])
    counts['death30'] += int(row['ticks'] <= tick+30 and row['dead'][side])
    return counts

"""Validate one Managed Barrows invocation using ordered SDK audit rows."""
from collections import Counter

from suite import require


BROTHERS = ('ahrim', 'dharok', 'guthan', 'karil', 'torag', 'verac')
LEVELS = (98, 115, 115, 98, 115, 115)
KIT = {952: 1, 2434: 9, 385: 7, 554: 1, 556: 3, 563: 1}
GEAR = {1163, 4151, 1127, 1201, 1079}


def near(event, x, z, tolerance=2):
    return max(abs(event['x'] - x), abs(event['z'] - z)) <= tolerance


def matches(rows, name):
    return [e for e in rows if e['name'] == 'barrows-' + name]


def one(rows, name):
    events = matches(rows, name)
    require(len(events) == 1, f'Expected one barrows-{name}, observed {len(events)}')
    return events[0]


def dispatched(rows, name, **fields):
    return [e for e in rows if e['kind'] == 'action' and e['name'] == name and e['outcome'] == 'dispatched'
            and all(e['parameters'].get(key) == value for key, value in fields.items())]


def prepared(event):
    stock = Counter()
    for item in event['inventory']:
        stock[item['id']] += item['count']
    require(stock == KIT and GEAR.issubset(event['equipment']), 'Unverified Barrows supplies or equipment')
    require(event['freeSlots'] == 28 - len(event['inventory']) >= 8, 'Insufficient free slots for the expedition')
    return event


def death_return(rows, prior, descent):
    """A death at the hills or in a tunnel returns through a new bank kit and boat trip."""
    resume = one(rows, 'resume')
    fresh = rows[rows.index(resume) + 1:]
    ready, arrived = prepared(one(fresh, 'ready')), one(fresh, 'arrived')
    require(resume['previousLife'] == prior['lifeId'] and
            resume['lifeId'] == ready['lifeId'] == arrived['lifeId'] == descent['lifeId'] == prior['lifeId'] + 1 and
            ready['source'] == 'bank' and near(arrived, 3565, 3312, 3) and
            dispatched(fresh[fresh.index(ready):fresh.index(arrived)], 'interactLoc',
                       locId=6970, optionIndex=1, x=3498, z=3377), 'Missing bank and boat return after death')
    visits = matches(rows, 'crypt')
    require(visits and all(v['lifeId'] == descent['lifeId'] and rows.index(v) > rows.index(arrived) for v in visits),
            'Expected fresh crypt visits after returning to the mounds')
    return resume


def crypts(rows, entrance):
    """Check the first descent only. A restock can revisit the same tunnel later."""
    tunnel = entrance['tunnel']
    expected = 63 ^ (1 << tunnel)
    levels = sum(LEVELS) - LEVELS[tunnel]
    require(entrance['kills'] == expected and entrance['brothers'] == entrance['count'] == 5 and
            entrance['levels'] == levels and entrance['potential'] == levels + 10 and not entrance['puzzleSolved']
            and not entrance['looted'], 'First tunnel entry lacks exactly five crypt kills')
    require(any(near(entrance, x, z) for x in (3534, 3568) for z in (9677, 9711)),
            'Missing corner ladder landing')
    arrived = matches(rows, 'arrived')
    require(arrived and matches(rows, 'ready') and rows.index(matches(rows, 'ready')[0]) < rows.index(arrived[0]),
            'Missing preparation before travel')
    if arrived[0].get('source') == 'surface-resume':
        require(3520 <= arrived[0]['x'] < 3584 and 3264 <= arrived[0]['z'] < 3328, 'Wrong surface resume tile')
    else:
        require(near(arrived[0], 3565, 3312, 3) and dispatched(rows[:rows.index(arrived[0])], 'interactLoc',
                locId=6970, optionIndex=1, x=3498, z=3377), 'Missing Hollows crossing or arrival at the mounds')
    visits, kills = matches(rows, 'crypt'), matches(rows, 'kill')
    require(visits and visits[-1]['brother'] == BROTHERS[tunnel] and
            all(v['tunnel'] == tunnel for v in visits), 'Wrong tunnel grave')
    require(len(kills) == 5 and {k.get('brother') for k in kills} == set(range(6)) - {tunnel},
            'Missing or repeated crypt kill credit')
    mask = potential = 0
    for number, kill in enumerate(kills, 1):
        i = kill['brother']
        mask |= 1 << i
        potential += LEVELS[i] + 2
        require(any(v['brother'] == BROTHERS[i] and v['tick'] < kill['tick'] for v in visits)
                and kill['kills'] == mask and kill['count'] == number and kill['potential'] == potential,
                'Crypt visit, kill bit and level gain disagree')
    proof = dict(entrance, arrived=arrived[0], cryptKills=kills)
    if arrived[0].get('lifeId') != entrance.get('lifeId'):
        proof['deathReturn'] = death_return(rows[rows.index(arrived[0]):], arrived[0], entrance)
    return proof


def chest_effect(rows, entrance, chest):
    """Rows start at the first tunnel entry and end before the chest receipt."""
    tunnel = entrance['tunnel']
    require(chest['kills'] == 63 and chest['brothers'] == 6 and chest['levels'] == 1000 and
            chest['potential'] == 1012 and chest['tunnel'] == tunnel and chest['puzzleSolved'] and
            chest['looted'] and chest['loot'] and near(chest, 3551, 9695) and
            all(k.isdecimal() and type(v) is int and v > 0 for k, v in chest['loot'].items()),
            'Chest lacks full progress or positive inventory deltas')
    doors = matches(rows, 'door')
    require(doors and doors[-1]['to'] == 'C' and doors[-1]['passage'] in (4, 8, 9, 11) and
            not (chest['locked'] & (1 << doors[-1]['passage'])), 'Missing unlocked chest-room crossing')
    searches = dispatched(rows[rows.index(doors[-1]):], 'interactLoc', locId=6775, optionIndex=1, x=3551, z=9695)
    require(searches and searches[-1]['before']['tick'] <= chest['tick'], 'Missing chest search after crossing')
    brothers = [k for k in matches(rows, 'kill') if 'brother' in k]
    solved = [p for p in matches(rows, 'puzzle') if p['solved']]
    proof = dict(chest, doors=len(doors), crossing=doors[-1], searchTick=searches[-1]['before']['tick'])
    if entrance['puzzleSolved']:
        require(not brothers and not solved, 'Repeated credited encounter on saved final passage')
    else:
        require(len(brothers) == 1 and brothers[0]['brother'] == tunnel and brothers[0]['kills'] == 63 and
                doors[0]['tick'] <= brothers[0]['tick'], 'Sixth kill did not match the tunnel brother')
        require(len(solved) == 1 and solved[0]['model'] in (6713, 6719, 6725, 6731) and
                solved[0]['component'] in (30827, 30828, 30829) and solved[0]['clicked'] and
                brothers[0]['tick'] <= solved[0]['tick'] <= doors[-1]['tick'] and
                any(k['kills'] == 63 and k['potential'] == 1012 and k['tick'] <= solved[0]['tick']
                    for k in matches(rows, 'kill')), 'Missing full potential before the solved puzzle')
        clicks = dispatched(rows[:rows.index(solved[0])], 'clickComponent', componentId=solved[0]['component'])
        require(clicks and clicks[-1]['before']['modal'] == 30820, 'Puzzle button did not match the open interface')
        proof.update(sixth=brothers[0], puzzle=solved[0])
    return proof


def bank_effect(rows, loot):
    """Only post-chest rows count. An earlier retreat also visits the bank."""
    arrived, banked, milestone = (one(rows, key) for key in ('at-bank', 'banked', 'chest-banked'))
    end = rows.index(banked)
    require(near(arrived, 3253, 3420) and arrived['bank'] == 'Varrock East Bank' and
            dispatched(rows[:rows.index(arrived)], 'clickComponent', componentId=1164),
            'Missing Varrock teleport and East Bank arrival')
    require(rows.index(arrived) < end < rows.index(milestone) and banked['loot'] == milestone['loot'] == loot
            and milestone['brothers'] == 6 and milestone['potential'] == 1012,
            'Banked milestone differs from verified chest')
    deposits = matches(rows[rows.index(arrived):end], 'deposit')
    require(len(deposits) == len(matches(rows, 'deposit')) == len(loot) and
            {str(e['id']): e['quantity'] for e in deposits} == loot and
            all(e['after'] - e['before'] == e['quantity'] and e['before'] >= 0 for e in deposits),
            'Expected exactly one verified deposit per reward ID')
    return dict(banked, arrived=arrived, deposits=deposits, totals={str(e['id']): e['after'] for e in deposits})


def effects(rows, entry, stop, repeat=False):
    """Return observed stage effects in one controller audit, including their SDK ticks."""
    require(entry in ('prepare', 'crypts', 'tunnels', 'bank') and
            stop in ('prepare', 'crypts', 'tunnels', 'bank', 'completion'), 'Unknown Barrows benchmark boundary')
    require(not repeat or stop == 'prepare', 'Repeat preparation must stop immediately after the new kit')
    start = one(rows, 'start')
    require(not start['looted'], 'Already-looted entry cannot establish a new reward')
    marked = [e for e in rows if e['kind'] == 'task-event' and e['name'].startswith('barrows-')]
    ticks = [e['tick'] for e in marked]
    require(marked[0] == start and ticks == sorted(ticks) and all(e['hp'] > 0 for e in marked),
            'Invalid Barrows audit order or player health')
    result = {}
    if entry in ('prepare', 'crypts'):
        require(start['kills'] == start['levels'] == start['count'] == 0, 'Expected a fresh Barrows cycle')
        kits = matches(rows, 'ready')
        require(kits, 'Missing prepared inventory')
        result['prepare'] = prepared(kits[0])
        if stop == 'prepare' and not repeat:
            require(marked[-1] == kits[0], 'Continued beyond the prepared inventory')
            return result
    entries = matches(rows, 'tunnels')
    require(entries and 0 <= entries[0]['tunnel'] < 6, 'Missing valid Barrows tunnel entry')
    first = entries[0]
    index = rows.index(first)
    if entry in ('prepare', 'crypts'):
        result['crypts'] = crypts(rows[:index], first)
        if stop == 'crypts':
            require(marked[-1] == first, 'Continued beyond the first tunnel entry')
            return result
    else:
        keys = ('kills', 'levels', 'count', 'puzzleSolved', 'tunnel', 'locked')
        require(all(start[k] == first[k] for k in keys) and not matches(rows[:index], 'crypt'),
                'Saved tunnel progress changed on attachment')
        if entry == 'bank':
            require(first['kills'] == 63 and first['levels'] == 1000 and first['puzzleSolved'] and
                    first['potential'] == 1012, 'Expected a solved final passage')
        else:
            require(first['kills'] == 63 ^ (1 << first['tunnel']) and first['count'] == 5 and
                    first['levels'] == sum(LEVELS) - LEVELS[first['tunnel']] and not first['puzzleSolved'],
                    'Expected five saved crypt kills at the ladder')
    chest = one(rows, 'chest')
    end = rows.index(chest)
    require(index < end and not matches(rows[:end], 'deposit'), 'Unexpected deposit or chest before descent')
    returns = []
    for prior, resumed in zip(entries, entries[1:]):
        gap = rows[rows.index(prior):rows.index(resumed)]
        if prior.get('lifeId') != resumed.get('lifeId'):
            restart = death_return(gap, prior, resumed)
            grave = one(gap, 'crypt')
            keys = ('kills', 'levels', 'count', 'tunnel', 'locked', 'puzzleSolved', 'looted')
            require(not matches(gap, 'retreat') and not matches(gap, 'kill') and
                    grave['brother'] == BROTHERS[prior['tunnel']] and
                    all(prior[k] == restart[k] == grave[k] == resumed[k] for k in keys),
                    'Lost tunnel checkpoint or repeated a credited crypt after death')
            returns.append(restart)
            continue
        retreat = one(gap, 'retreat')
        require(gap.index(retreat) < gap.index(one(gap, 'at-bank')) < gap.index(one(gap, 'ready')) and
                all(retreat[k] == resumed[k] for k in ('kills', 'levels', 'count', 'tunnel', 'puzzleSolved')),
                'Restock failed to preserve the tunnel checkpoint')
    result['tunnels'] = chest_effect(rows[index:end], first, chest)
    result['tunnels']['restocks'] = len(entries) - 1 - len(returns)
    if returns:
        result['tunnels']['deathReturns'] = returns
    if stop == 'tunnels':
        require(marked[-1] == chest, 'Continued beyond the chest')
        return result
    result['bank'] = bank_effect(rows[end + 1:], chest['loot'])
    banked = rows.index(one(rows, 'banked'))
    if repeat:
        after = one(rows[banked + 1:], 'ready')
        require(marked[-1] == after and after['tick'] > result['bank']['tick'], 'Missing post-bank preparation')
        result['prepare'] = prepared(after)
    else:
        require(marked[-1] == rows[banked], 'Continued beyond reward banking')
    return result


def standalone_effects(rows, probes):
    """Use original client frames at action dispatch and after effects, before any masking."""
    raw = [p for p in probes if p['tag'] == 'raw']
    require(raw and all(p['masked'] and p['life'] == raw[0]['life'] and not p['dead'] for p in raw)
            and any(p.get('priest') == 'complete' for p in raw), 'Missing masked same-account journal proof')
    prepared_kit = prepared(matches(rows, 'ready')[0])
    require(prepared_kit['priestSource'] == 'saved', 'Expected saved Priest in Peril completion')
    search, = [p for p in probes if p['tag'] == 'search']
    i = probes.index(search)
    before = probes[:i]
    confirmation = one(rows, 'six-confirmed')
    interactions = [p for p in probes if p['tag'] in ('open', 'search')]
    require(confirmation['before'] - confirmation['after'] == 14 and confirmation['after'] > 0 and
            confirmation['tick'] <= interactions[0]['tick'] and interactions[-1] == search and
            all((p['progress']['kills'] & 63) == 63 and (p['progress']['kills'] >> 6 & 2047) == 1000 and
                (p['progress']['layout'] >> 29 & 7) == 3 and not p['progress']['layout'] & (1 << 26)
                for p in interactions), 'Premature chest interaction or missing drain proof')
    value = search['progress']
    layout, kills = value['layout'], value['kills']
    mask, levels = kills & 63, (kills >> 6) & 2047
    require(mask == 63 and levels == 1000 and kills >> 17 >= 6 and
            (layout >> 29) & 7 == 3 and not layout & (1 << 26), 'Search before six kills, cap or unlock')
    require((search['x'], search['z'], search['locId'], search['optionIndex']) == (3551, 9695, 6775, 1)
            and search['tile'][2] == 0 and 3546 <= search['tile'][0] <= 3557 and
            9689 <= search['tile'][1] <= 9700, 'Expected the open chest in the central room')
    credits, prior = [], 0
    for p in before:
        current = p['progress']['kills'] & 63
        if current == prior:
            continue
        added = current ^ prior
        require(added.bit_count() == 1 and current & added, 'Missing or reversed personal credit')
        credits.append(dict(tick=p['tick'], brother=added.bit_length() - 1, mask=current))
        prior = current
    require(raw[0]['progress']['kills'] == 0 and len(credits) == 6 and prior == 63 and
            layout & 63 == 1 << credits[-1]['brother'], 'Expected five crypt credits and the tunnel brother')
    tunnel = credits[-1]['brother']
    visits = matches(rows, 'crypt')
    require(visits and {v['brother'] for v in visits} == set(BROTHERS) and
            all(v['tunnel'] in (-1, tunnel) for v in visits) and
            all(t['tunnel'] == tunnel for t in matches(rows, 'tunnels')),
            'Standalone crypt route disagrees with the eventual tunnel assignment')
    require(any(p['progress']['kills'] & 63 == credits[4]['mask'] and p['tile'][2] == 0 and
                3520 <= p['tile'][0] < 3584 and 9664 <= p['tile'][1] < 9728 for p in before),
            'Missing five-credit tunnel entry on the ground plane')
    # The older client can discover the tunnel late and can fail a puzzle before it unlocks.
    choices = [p for p in before if p['tag'] == 'choice']
    require(choices and all(p['modal'] == 30820 and p['component'] in p['buttons'] and
            p.get('models', 0) > 0 and not (p['progress']['layout'] >> 29 & 7 == 3)
            for p in choices), 'Missing model-free button choice or duplicate click after unlock')
    after_choice = before[before.index(choices[-1]) + 1:]
    unlocked = next((p for p in after_choice if p['tag'] == 'raw' and
                     p['progress']['layout'] >> 29 & 7 == 3), None)
    doors = [p for p in after_choice if p['tag'] == 'door']
    require(unlocked and doors and after_choice.index(unlocked) < after_choice.index(doors[-1]),
            'No confirmed puzzle unlock before the final door')
    door = doors[-1]
    passage = door['locId'] - (6735 if door['locId'] >= 6735 else 6716)
    require(door.get('open') and passage in (4, 8, 9, 11) and
            not door['progress']['layout'] & (1 << (10 + passage)), 'Final door was not visibly open and unlocked')
    tele = next((p for p in probes[i + 1:] if p['tag'] == 'teleport'), None)
    require(tele and tele['progress']['kills'] == 63 and tele['progress']['layout'] & (1 << 26),
            'Chest did not collapse with all six flags before escape')
    original, awarded = Counter(search['bag']), Counter(tele['bag'])
    loot = dict(awarded - original)
    require(loot and not original - awarded, 'Missing chest gain or unrelated item loss before teleport')
    chest = one(rows, 'chest')
    solved = [p for p in matches(rows, 'puzzle') if p['solved']]
    require(chest['loot'] == loot and len(solved) == 1 and solved[0]['component'] == choices[-1]['component']
            and solved[0].get('model') is None, 'Puzzle or chest audit disagrees with the original frames')
    bank = bank_effect(rows[rows.index(chest) + 1:], loot)
    returned = probes[probes.index(tele) + 1:]
    deposits = [p for p in returned if p['tag'] == 'bankDeposit']
    require(len(deposits) == len(loot) and deposits[0].get('bank') and
            deposits[0]['progress']['kills'] == 0 and not deposits[0]['progress']['layout'] & (1 << 26),
            'Expected reset and one bank transfer per reward')
    saved = [p for p in returned if p['tag'] == 'raw' and p.get('bank')][-1]
    require(Counter(deposits[0]['bank']) + Counter(loot) == Counter(saved['bank']) and
            Counter(saved['bag']) + Counter(loot) == Counter(deposits[0]['bag']) and
            all(bank['totals'][k] == saved['bank'][k] for k in loot), 'Raw bank and inventory deltas disagree')
    proof = dict(frames=len(raw), credits=credits, choices=len(choices), unlock=unlocked['tick'],
                 passage=passage, confirm=confirmation['tick'], firstInteraction=interactions[0]['tick'],
                 search=search['tick'], kills=mask, levels=levels,
                 potential=levels + 2 * mask.bit_count(), loot=loot, deposits=bank['totals'])
    return dict(prepare=prepared_kit, bank=bank, standalone=proof)

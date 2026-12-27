"""Start at the first legal journal state for each major route."""
import dt_campaign as dt
from suite import require

MAP = 3104
PURSE = 3450
# The real door save retained Harold's and the player's rolls (3 and 9),
# gold-claimed, lost-all and very-drunk. No Denulth document has been given.
AFTER_WAGER = 0x03000193


def seed(stage):
    stock = [(995, PURSE), 1905, 2028]
    # Denulth initializes Harold's 100 coins on acceptance. death_bits
    # stores the purse at bits 9..23. A zero purse changes the IOU payout.
    opened = {314: 10, 316: 100 << 9}
    if stage == 'equipment':
        return dt.fixture(2898, 3557, dt.items(MAP, *stock), [], varps={**opened, 315: 8})
    # At Denulth's tent, before speaking or immediately after accepting.
    start = {} if stage == 'supplies' else opened
    return dt.fixture(2896 if stage == 'supplies' else 2895, 3528, dt.items(2351, *([2309, 333] * 10), *stock), [], varps=start)


def verify(stage, rows, bag):
    contacts = [e['target']['name'] for e in rows if e['name'] == 'talkToNpc' and e.get('target')]
    journals = [e['status'] for e in rows if e['name'] in ('quest-journal-available', 'quest-journal-read')]
    proof = dict(contacts=contacts, journals=journals)
    if stage == 'supplies':
        require(contacts and set(contacts) == {'Denulth'} and journals[0] == 'not-started' and
                journals[-1] == 'in-progress', 'Expected Denulth to open the quest')
        require(bag == dt.counts(seed(stage)['inventory']), 'Stocked kit changed during acceptance')
    elif stage == 'path':
        stages = [e['journalStage'] for e in rows if e['name'] == 'death-plateau-secret-way']
        proof['route'] = stages
        require(stages[:5] == [0, 1, 2, 3, 4] and stages[-1] == 7 and
                {'Saba', 'Tenzing', 'Dunstan', 'Denulth'} <= set(contacts), 'Missing secret route milestone')
        exchange, = [e for e in rows if e['name'] == 'death-plateau-exchange']
        require(exchange['itemId'] == 3107 and exchange['source'] == 'Dunstan' and exchange['carried'] == 1,
                'Expected one pair of spiked boots')
        proof['exchange'] = exchange
        require(bag == dt.counts(seed('equipment')['inventory']), 'Wrong stock after scouting')
    elif stage == 'equipment':
        stages = [e['journalStage'] for e in rows if e['name'] == 'death-plateau-equipment-room']
        require(stages == list(range(1, 8)) and {'Eohric', 'Harold'} <= set(contacts),
                'Missing guard, drink, IOU or combination')
        bets = [e for e in rows if e['name'] == 'death-plateau-wager-submitted']
        rolls = [e for e in rows if e['name'] == 'death-plateau-wager-result']
        require(rolls and all(e['outcome'] == 'complete' for e in bets)
                and [e['bet'] for e in bets] == [e['bet'] for e in rolls]
                and [e['iou'] for e in rolls] == [False] * (len(rolls) - 1) + [True],
                'Wagers did not resolve exactly once')
        require(len(rolls) == 1 and rolls[0]['bet'] == 101 and rolls[0]['coinsChanged'] == 100,
                'Expected one 101 stake, Harold’s 100 coins and one IOU')
        require(bag[995] == PURSE + sum(e['coinsChanged'] for e in rolls)
                and not any(bag[i] for i in (1905, 2028, 3103)), 'Unexpected purse, drinks or IOU')
        proof.update(route=stages, wagers=rolls, coins=bag[995])
    return proof


def saved_progress(path):
    """Read only the three persisted quest variables from v6 and v10 saves."""
    # Use the inventory parser's format, magic and checksum validation first.
    dt.saved(path)
    data = path.read_bytes()
    version = int.from_bytes(data[2:4], 'big')
    pos = 4 + 5 + 13 + 2 + 4 + 21 * 5
    count = int.from_bytes(data[pos:pos + 2], 'big')
    pos += 2
    values = {314: 0, 315: 0, 316: 0}
    for index in range(count):
        if version == 6:
            value = int.from_bytes(data[pos:pos + 4], 'big')
            pos += 4
        else:
            # PlayerLoading and Packet.gVarInt use sparse IDs, high group first.
            index = int.from_bytes(data[pos:pos + 2], 'big')
            pos += 2
            value = 0
            while True:
                byte = data[pos]
                pos += 1
                value = (value << 7) | (byte & 127)
                if byte < 128:
                    break
        if index in values:
            values[index] = value
    return values


def verify_saves(directory, case):
    before = saved_progress(directory / 'initial.sav')
    after = saved_progress(directory / 'checkpoint.sav')
    expected = seed(case['steps'][0])['varps']
    require(before == {i: expected.get(i, 0) for i in before}, 'Wrong saved starting progress')
    final = case['steps'][-1]
    if final == 'equipment':
        bits = after[316]
        require(after[314] == 70 and after[315] == 8 and (bits & ~255) == (AFTER_WAGER & ~255) and
                2 <= bits & 15 <= 12 and 2 <= (bits >> 4) & 15 <= 12, 'Unexpected settled wager state')
    else:
        require(after == {314: 10, 315: 8 if final == 'path' else 0, 316: 100 << 9},
                'Changed Harold purse or quest progress before the wager')
    return dict(initial=before, checkpoint=after)

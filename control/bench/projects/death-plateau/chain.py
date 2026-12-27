"""Start at the first legal journal state for each major route."""
import dt_campaign as dt
from suite import require

MAP = 3104
PURSE = 3450


def seed(stage):
    stock = [(995, PURSE), 1905, 2028]
    if stage == 'equipment':
        return dt.fixture(2898, 3557, dt.items(MAP, *stock), [], varps={314: 10, 315: 8})
    # At Denulth's tent, before speaking or immediately after accepting.
    start = {} if stage == 'supplies' else {314: 10}
    return dt.fixture(2896, 3528, dt.items(2351, *([2309, 333] * 10), *stock), [], varps=start)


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
        require(bag[995] == PURSE + sum(e['coinsChanged'] for e in rolls)
                and not any(bag[i] for i in (1905, 2028, 3103)), 'Unexpected purse, drinks or IOU')
        proof.update(route=stages, wagers=rolls, coins=bag[995])
    return proof

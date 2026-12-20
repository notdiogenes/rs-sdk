"""Check observed Smithing awards and conservation of the parent recipe after reload."""
from suite import require


def check(result, trace):
    def named(name):
        return [row for row in trace if row['name'] == name]

    loaders = named('smithing-iron-load')
    smelts = named('smithing-iron-smelt')
    batches = named('smithing-training-progress')
    furnace = [e['action'] for e in named('falador-furnace') if e['kind'] == 'intent']
    providers = [e['work']['task'] for e in named('production-prerequisite')]
    successful = [e for e in smelts if e['outcome'] == 'bar']
    losses = [e for e in smelts if e['outcome'] == 'impure']
    mined = sum(e['amount'] for e in loaders if e['source'] == 'mine')
    result.update(providers=providers, loads=loaders, smelts=smelts, progress=batches, furnace=furnace,
                  ironBars=len(successful), impure=len(losses), mined=mined)
    require(loaders and loaders[0]['source'] == 'bank', 'Expected banked ore first')
    require(all(e['reserveIron'] == 1 for e in loaders), 'Missing steel reserve')
    require(smelts and len(smelts) == len(successful) + len(losses), 'Unconfirmed smelting outcome')
    require(all(e['before'] == e['remaining'] + 1 for e in smelts), 'Incorrect ore consumption')
    require(all(e['bars'] == 1 and e['xp'] > 0 for e in successful), 'Unverified iron XP')
    require(all(e['bars'] == e['xp'] == 0 for e in losses), 'Credited an impure ore')
    require(sum(e['xp'] for e in successful) == sum(e['after'] - e['before'] for e in batches
                                                   if e['metal'] == 'iron'), 'XP mismatch')
    require(batches[-1]['level'] == 35 and result['after']['Smithing'][0] >= 35, 'Smithing goal not saved')
    initial = {i['id']: i['count'] for i in result['seed']['bank']}
    bank = result['bank']
    if result['case'] == 'planned':
        bag = result['bag']
        require(not providers and not furnace and result['after']['Smithing'][0] == 35, 'Trainer did not stop at 35')
        require(bank[440] >= 1 and bank[453] == 2 and bank[4] == 1, 'Parent ingredients were spent')
        require(bank[440] + bag[440] == initial[440] + mined - len(smelts), 'Unexpected ore count')
        require(bank[2351] + bag[2351] == len(successful), 'Unexpected bar count')
        return
    require(providers == ['train-smithing'] and furnace == ['steel', 'cast'], 'Unexpected production path')
    require(not result['bag'] and not result['worn'], 'Final kit was not banked')
    require(bank[2] == 4 and bank[4] == 1 and not bank[453] and not bank[2353], 'Missing output or unused fuel')
    require(bank[440] == initial[440] + mined - len(smelts) - 1 and bank[2351] == len(successful),
            'Iron balance does not reconcile with the last steel recipe')
    if result['case'] == 'through-35':
        require(result['before']['Smithing'] == [1, 0] and batches[0]['metal'] == 'bronze', 'Missing bronze start')
        require(bank[2349] == 12 and not bank[436] and not bank[438], 'Unaccounted bronze materials')
        require(losses, 'No impure ore in this run')
    else:
        require(loaders[0]['amount'] == 1 and mined and bank[1265] == 1, 'No pickaxe or no mined replacement')
        require(result['after']['Mining'][1] > result['before']['Mining'][1], 'Mining XP not saved')

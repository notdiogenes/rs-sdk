"""Reconcile gameplay against both logout saves. Do not infer a gain from a mining click."""
from collections import Counter
from types import SimpleNamespace
import json

from resolver_probe import events, require, saved, write
from local_game import digest
from support import stock


def verify(directory):
    result = json.loads((directory / 'result.json').read_text())
    require(result['env'] == {'RS_ACTIVITY_BANK_TARGET': '4'}, 'Wrong goal')
    require(saved(directory / 'initial.sav') == ({4: 1}, {}, {}), 'Unexpected supplies')
    require(result['before'] == {'Mining': [1, 0], 'Smithing': [1, 0]}, 'Unexpected starting XP')
    game = SimpleNamespace(directory=directory)
    first, repeat = result['runs']
    require([r['log'] for r in result['runs']] == ['task.log', 'repeat.log'], 'Missing rerun')
    for trial in (first, repeat):
        log = trial['log']
        cp = directory / (log + '.sav')
        require(trial['exit'] == 0 and digest(cp) == trial['saveSHA256'] and
                digest(directory / log) == trial['auditSHA256'], 'Incomplete run or mismatched evidence')
        bag, worn, bank = saved(cp)
        require((bag, worn, bank) == tuple(stock(trial[k]) for k in ('bag', 'worn', 'bank')), 'Save changed')
        require(not bag and not worn and bank[2] == 4 and bank[4] == bank[1265] == 1, 'Final kit or output')
        trace = events(game, log)
        finish = [e for e in trace if e['name'] == 'falador-finish']
        require(len(finish) == 1 and finish[0]['target'] == finish[0]['banked'] == 4, 'Goal not met')
        require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in trace), 'Exit')
    require(all(first[k] == repeat[k] for k in ('after', 'bag', 'worn', 'bank')), 'Rerun changed XP or stock')
    forbidden = {'production-prerequisite', 'gather-ore', 'smithing-training-progress', 'falador-source',
                 'falador-furnace', 'falador-deposit', 'pickupItem', 'bankDeposit', 'bankWithdraw', 'useItemOnLoc'}
    require(not any(e['name'] in forbidden or e.get('option') == 'Mine' for e in trace), 'Rerun repeated work')
    result['repeatActions'] = [e['name'] for e in trace if e['kind'] == 'action']
    trace = events(game)
    def named(name):
        return [e for e in trace if e['name'] == name]

    require([e['work']['task'] for e in named('production-prerequisite')] == ['train-smithing'],
            'Unexpected training task')
    require(any(e.get('source') == 'pickaxe-spawn' and e.get('outcome') == 'satisfied'
                for e in named('requirement-source-outcome')), 'No verified pickaxe')
    gains = named('gather-ore-mined')
    ores = Counter()
    for event in gains:
        ores[event['id']] += event['carried']
    batches = named('smithing-training-progress')
    require(batches[0]['before'] == 0 and batches[-1]['level'] == 35 and
            all(a['after'] == b['before'] for a, b in zip(batches, batches[1:])), 'Training XP gap')
    attempts = []
    for e in trace:
        if e['name'] == 'smithing-iron-smelt':
            attempts.append(e)
        elif e['name'] == 'smithing-training-progress':
            delta = e['after'] - e['before']
            if e['metal'] == 'iron':
                require(attempts and delta == sum(a['xp'] for a in attempts), 'Batch XP mismatch')
                if not delta:
                    require(all(a['outcome'] == 'impure' for a in attempts), 'Unexplained loss')
                attempts.clear()
            else:
                require(delta > 0 and not attempts, 'Bronze training did not advance')
    require(not attempts, 'Unaccounted iron attempts')
    require(first['after']['Smithing'][1] == batches[-1]['after'] + 1375, 'Production XP gap')
    require(first['after']['Mining'][0] >= 30, 'Missing Mining prerequisite')
    # mine.dbrow stores tenths of a point. The disposable world awards 25x.
    mining_xp = (175 * (ores[436] + ores[438]) + 350 * ores[440] + 500 * ores[453]) * 25 // 10
    require(first['after']['Mining'][1] == mining_xp, 'Mining XP does not match acquired ore')
    bronze = bank[2349]
    if 'made' in batches[0]:  # Earlier comparison runs predate measured batches.
        require(bronze == 12 and [e['made'] for e in batches if e['metal'] == 'bronze'] == [9, 3],
                'Expected two measured bronze batches')
    require(ores[436] == bronze + bank[436] and ores[438] == bronze + bank[438] and bronze > 0,
            'Bronze balance')
    smelts = named('smithing-iron-smelt')
    bars = [e for e in smelts if e['outcome'] == 'bar']
    losses = [e for e in smelts if e['outcome'] == 'impure']
    require(bars and len(smelts) == len(bars) + len(losses), 'Unknown smelt')
    require(all(e['before'] - e['remaining'] == 1 for e in smelts), 'Spent more than one ore')
    require(all(e['bars'] == 1 and e['xp'] > 0 for e in bars) and
            all(e['bars'] == e['xp'] == 0 for e in losses), 'Incorrect smelt credit')
    require(sum(e['xp'] for e in bars) == sum(e['after'] - e['before'] for e in batches
            if e['metal'] == 'iron'), 'Training iron XP')
    require(bank[2351] == len(bars) and ores[440] == len(smelts) + 1 + bank[440], 'Iron balance')
    require(ores[453] == 2 and not bank[453] and not bank[2353], 'Coal or steel balance')
    coal = [e for e in named('falador-source') if e['id'] == 453 and e['source'] == 'mine']
    require(len(coal) == 1 and coal[0]['count'] == 2, 'No observed coal acquisition')
    steel, = named('falador-steel')
    cast, = named('falador-cast')
    require(steel['before'] == {'4': 1, '440': 1, '453': 2} and
            steel['after'] == cast['before'] == {'4': 1, '2353': 1} and
            cast['after'] == {'4': 1, '2': 4}, 'Wrong recipe')
    deposit, = [e for e in named('falador-deposit') if e['id'] == 2]
    require(trace.index(batches[-1]) < trace.index(coal[0]) < trace.index(steel) <
            trace.index(cast) < trace.index(deposit) < trace.index(named('falador-finish')[0]), 'Wrong order')
    result.update(outcome='pass', gains=gains, batches=batches, ironLoads=named('smithing-iron-load'),
                  ironBars=len(bars), impure=len(losses), steel=steel, cast=cast, deposited=deposit,
                  coal=coal[0], finish=named('falador-finish')[0],
                  resumes=[{'life': e['lifeId'], 'tick': e['state']['tick']} for e in named('falador-resume')],
                  sources=[{'ore': e['ore'], 'x': e['x'], 'z': e['z']} for e in named('gather-ore')])
    write(directory / 'checked.json', result)
    print('Verified saved bank, ore balance, XP, casting and satisfied repeat')
    return result

"""Two-account handoffs immediately before and after each Heroes exchange."""
from copy import deepcopy

import black_arm_cases as arm
import gang_cases as gang

COHORTS = ('charlie--side-key', 'side-key--side-room', 'grip--receive-candle',
           'receive-candle--phoenix-return', 'misc-key--give-key', 'give-key--cupboard',
           'chest--share-candle', 'share-candle--black-arm-return')
STEPS = tuple(k.split('--') for k in COHORTS)
# A real first handoff supplies the next step. No second save is installed.
OTHER_START = {'charlie': [2788,3190,0], 'grip': [2781,3197,0],
               'misc-key': [2774,3188,0], 'chest': [2766,3198,0]}


def trade_step(steps):
    trade, = [s for s in steps if s in gang.PEER]
    return trade


def fixture(first, second, resumed=False):
    trade = trade_step([first, second])
    f = gang.fixture(trade, resumed and first == trade)
    f['group'] = 'gang-transfer'
    if first == 'grip':
        f.update(stage=4, start=[2780,3198,0], peerStage=11, peerStart=[2775,3197,0])
    elif first != trade:
        initial = gang.fixture(first) if first == 'charlie' else arm.fixture(first)
        f.update(stage=initial['stage'], start=initial['start'])
    if second == 'cupboard':
        f['peerStep'] = 'cupboard'  # Phoenix observes the same lure at the window.
    if resumed and first != trade:
        f['start'] = OTHER_START[first][:]
    return f


def seed(case, *, peer=False):
    steps, f = case['steps'], case['fixture']
    if steps not in STEPS or f.get('group') != 'gang-transfer':
        raise ValueError('Pending transfer pair probe ' + case['id'])
    first, second = steps
    trade = trade_step(steps)
    role = gang.TRADE[trade][0]
    assert case['outcome'] == 'pass' and case['values']['gang'] == role
    assert case['scenarios'] in ([], ['Q01'], ['I02'])
    assert f == fixture(first, second, 'Q01' in case['scenarios'])
    if 'I02' in case['scenarios']:
        target = case['supplyTarget']
        if second == 'side-key':
            assert target == dict(id=1586, source='partner', count=1)
        else:
            assert second.endswith('-return') and target == dict(id=995, source='inventory', count=30)
    if first == 'grip':
        # Both start before the fight. Black Arm must pick up 1588, enter the
        # treasure room and take the two candlesticks before offering one.
        base = dict(case, steps=['keyring'], fixture=arm.fixture('keyring'), values={'gang':'black-arm'})
        cfg = gang.make_gang_seed(base, 'black-arm' if peer else 'phoenix')
    elif peer or first == trade:
        base = dict(case, steps=[trade], fixture=gang.fixture(trade))
        cfg = gang.make_gang_seed(base, gang.TRADE[gang.PEER[trade]][0] if peer else role)
    elif first == 'charlie':
        cfg = gang.make_gang_seed(dict(case, steps=[first], fixture=gang.fixture(first)))
    else:
        cfg = arm.seed(dict(case, steps=[first], fixture=arm.fixture(first)))
    assert cfg['varps'][188] == f['peerStage' if peer else 'stage']
    cfg['position'] = dict(zip(('x','z','level'), f['peerStart' if peer else 'start'], strict=True))
    return cfg


def build(suite):
    helpers = {'transfer_cases.py','heroes_transfers.py','heroes_partner.py','gang_cases.py','gang_solo.py',
               'black_arm_solo.py','black_arm_cases.py','ice_bench.py','ice_dialog.py','ice_death.py',
               'ice_lair.py','rockslide.py','heroes_grip.py','grip_cases.py','heroes_phoenix_pairs.py','phoenix_pairs.py',
               'heroes_arm_pairs.py','arm_pairs.py'}
    suite['adapterFiles'].extend(sorted(helpers.difference(suite['adapterFiles'])))
    groups = suite['dependencyScopes']['groups']
    groups['gang-transfer'] = sorted(helpers.union(groups.get('gang-transfer', [])))
    for first, second in STEPS:
        key = first + '--' + second
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == [first,second]
        role = gang.TRADE[trade_step(cohort['steps'])][0]
        cases = cohort['cases'] = []

        def add(name, f, *codes, source=None):
            checks = ['handoff-1', 'handoff-2', 'both-balances']
            if source:
                checks += ['source-' + source, 'required-items']
            cases.append(dict(id=name, fixture=f, scenarios=list(codes), outcome='pass', checks=checks,
                              dimensions=dict(gang=[role]), reloadChecks=['saved-checkpoint']))

        add('clean', fixture(first,second))
        add('resumed', fixture(first,second,True), 'Q01')
        coverage = cohort['coverage']
        for code in ('H01','H02','V01','S01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['R01'] = dict(inapplicable='Both adjacent handoffs require one invocation on each account. '
                                             'Restart checks belong to the individual checkpoints.')
        if first in ('side-key','chest'):
            coverage['D01'] = dict(inapplicable='The doors, chest and two-screen exchange have no NPC dialogue choices.')
        contracts = [c for c in suite['itemFallbacks'] if c['cohort'] == key]
        if not contracts:
            contracts = [dict(deepcopy(c), cohort=key) for c in suite['itemFallbacks'] if c['cohort'] == second]
            suite['itemFallbacks'].extend(contracts)
        if not contracts:
            coverage['I02'] = dict(inapplicable='The second step acquires no separate supply. '
                                                 'The first handoff verifies the required transfer or source.')
        else:
            coverage['I02'] = 'apply'
            for contract in contracts:
                for src in contract['sources']:
                    source = src['id']
                    supported = (second == 'side-key' and source == 'partner' or
                                 second.endswith('-return') and source == 'inventory')
                    f = fixture(first,second) if supported else dict(group='gang-pending', probe='I02',
                                                                   itemId=contract['itemId'], source=source)
                    add(src['case'], f, 'I02', source=source)
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                if not any(code in row['scenarios'] for row in cases):
                    add('pending-' + code.lower(), dict(group='gang-pending', probe=code), code)
    return suite

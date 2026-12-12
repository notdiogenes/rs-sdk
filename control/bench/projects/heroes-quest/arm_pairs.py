"""Single-invocation Black Arm transitions, including a live Phoenix at the window."""
from copy import deepcopy

import black_arm_cases as arm
from gang_cases import make_gang_seed


COHORTS = (
    'black-arm--disguise', 'disguise--black-arm-outbound', 'black-arm-outbound--grubor',
    'grubor--papers', 'papers--garv', 'garv--present-papers', 'present-papers--misc-key',
    'keyring--treasure', 'treasure--chest', 'black-arm-return--katrine',
)
STEPS = tuple(key.split('--') for key in COHORTS)


def fixture(first):
    # A source case is selected by both the incoming edge and the ranked
    # source. Keep unreachable later journal states out of this start.
    if isinstance(first, tuple):
        step, item, source = first
        f = dict(fixture(step), itemId=item, source=source)
        if step == 'black-arm' and item in arm.ARMOUR and source == 'held':
            f['lookalikes'] = arm.fixture('disguise',item,source)['lookalikes']
        elif first == ('disguise',995,'inventory'):
            f['coins'] = 60
        elif first not in (('grubor',1584,'trobert'), ('present-papers',1586,'grip'),
                           ('treasure',1577,'search'), ('black-arm-return',1577,'held'),
                           ('black-arm-return',1579,'exchange')):
            return None
        return f
    base = arm.fixture(first)
    return dict(base, group='arm-grip-adjacent' if first == 'keyring' else 'arm-adjacent')


def seed(case, *, peer=False):
    if case['id'] == 'brimhaven-ashore':
        assert case['steps'] == ['black-arm-outbound','grubor'] and not peer
        f = arm.fixture('black-arm-outbound', source='ashore')
        assert case['fixture'] == dict(f, group='arm-adjacent')
        return arm.seed(dict(case, steps=['black-arm-outbound'], fixture=f))
    if case['steps'] not in STEPS or case['outcome'] != 'pass' or case['fixture'].get('group') == 'arm-pending':
        raise ValueError('Pending Black Arm pair probe ' + case['id'])
    first, second = case['steps']
    assert case['values']['gang'] == 'black-arm' and arm.STAGES[first][2] == second
    if 'supplyTarget' in case:
        target = case['supplyTarget']
        item, source = target['id'], target['source']
        assert case['scenarios'] == ['I02'] and case['fixture'] == fixture((first,item,source))
        assert case['id'] == ('i995-inventory' if item == 995 else f'{second}-{item}-{source}')
        assert target['count'] == {'chest':2,'black-arm-outbound':60}.get(second,1)
    else:
        assert case['id'] == 'clean' and not case['scenarios'] and case['fixture'] == fixture(first)
    base = dict(case, steps=[first], fixture=arm.fixture(first))
    # The selected acquisition belongs to the second stage.
    base.pop('supplyTarget',None)
    if peer:
        assert first == 'keyring'
        return make_gang_seed(base, 'phoenix')
    cfg = arm.seed(base)
    if first == 'black-arm':
        # Proof of the second stage requires an observed change into each piece.
        cfg['inventory'].extend(dict(id=item,count=1) for item in case['fixture'].get('lookalikes',[]))
        cfg['inventory'].extend(dict(id=item, count=1) for item in arm.ARMOUR)
    elif first == 'disguise' and 'coins' in case['fixture']:
        next(i for i in cfg['inventory'] if i['id'] == 995)['count'] = case['fixture']['coins']
    return cfg


def build(suite):
    helpers = {'arm_pairs.py','heroes_arm_pairs.py','black_arm_cases.py','black_arm_solo.py',
               'gang_cases.py','ice_dialog.py','ice_death.py','ice_lair.py','ice_bench.py','rockslide.py'}
    scopes = suite['dependencyScopes']['groups']
    scopes['arm-adjacent'] = sorted(helpers | {'gang_solo.py','heroes_phoenix_pairs.py','phoenix_pairs.py'})
    scopes['arm-grip-adjacent'] = sorted(helpers | {'heroes_partner.py'})
    files = set(scopes['arm-adjacent']) | set(scopes['arm-grip-adjacent'])
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    for first, second in STEPS:
        key = first + '--' + second
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == [first,second]
        checks = ['handoff-1','handoff-2']
        cases = cohort['cases'] = []

        def add(name, f, codes, extra=()):
            cases.append(dict(id=name, outcome='pass', dimensions=dict(gang=['black-arm']),
                              fixture=f, scenarios=codes, checks=checks+list(extra),
                              reloadChecks=['saved-checkpoint']))

        add('clean', fixture(first), [])
        if first == 'black-arm-outbound':
            add('brimhaven-ashore', dict(arm.fixture(first, source='ashore'), group='arm-adjacent'), ['Q01'])
        coverage = cohort['coverage']
        for code in ('H01','H02','V01','S01'):
            coverage[code] = deepcopy(suite['cohorts'][first]['coverage'][code])
        coverage['R01'] = dict(inapplicable='Both adjacent checkpoints are observed in one controller process. '
                                            'Interruption and relaunch are covered on the individual steps.')
        # Keep incomplete probes visible and reject their selection before either account logs in.
        contracts = [c for c in suite['itemFallbacks'] if c['cohort'] == key]
        if not contracts:
            contracts = [dict(deepcopy(c), cohort=key) for c in suite['itemFallbacks'] if c['cohort'] == second]
            suite['itemFallbacks'].extend(contracts)
        if not contracts:
            coverage['I02'] = dict(inapplicable='The second checkpoint has no separate item acquisition. '
                                                 'Its carried inputs are verified at both handoffs.')
        else:
            coverage['I02'] = 'apply'
            for contract in contracts:
                for source in contract['sources']:
                    f = fixture((first,contract['itemId'],source['id']))
                    if f is None:
                        f = dict(group='arm-pending', item=contract['itemId'], force=source['id'])
                    add(source['case'], f, ['I02'], ['source-'+source['id'],'required-items'])
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                if not any(code in row['scenarios'] for row in cases):
                    add('pending-'+code.lower(), dict(group='arm-pending', probe=code), [code])
    return suite

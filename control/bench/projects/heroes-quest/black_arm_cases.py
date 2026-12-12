"""Black Arm solo checkpoints and the shared Phoenix/Black Arm Grip encounter."""
from copy import deepcopy

from gang_cases import make_gang_seed

ARMOUR = {1165: 0, 1125: 4, 1077: 7}
TRAVEL = ('black-arm-outbound', 'black-arm-return')
GRIP = 'cupboard--keyring'
# Initial heroquest, position, successor and required final heroquest.
STAGES = {
    'black-arm': (1, [3186,3385,0], 'disguise', 7),
    'disguise': (7, [3186,3385,0], 'black-arm-outbound', 7),
    'black-arm-outbound': (7, [3186,3385,0], 'grubor', 7),
    'grubor': (7, [2810,3170,0], 'papers', 8),
    'papers': (8, [2811,3170,0], 'garv', 9),
    'garv': (9, [2806,3174,0], 'present-papers', 10),
    'present-papers': (10, [2774,3188,0], 'misc-key', 11),
    'misc-key': (11, [2774,3192,0], 'give-key', 11),
    'cupboard': (11, [2784,3185,0], 'keyring', 11),
    'keyring': (11, [2775,3197,0], 'treasure', 11),
    'treasure': (11, [2777,3198,0], 'chest', 11),
    'chest': (11, [2764,3197,0], 'share-candle', 12),
    'black-arm-return': (12, [2793,3188,0], 'katrine', 12),
    'katrine': (12, [3186,3385,0], 'reward', 13),
}
# A cupboard-only stop cannot finish the reciprocal defeat acknowledgement.
COHORTS = tuple(s for s in STAGES if s != 'cupboard') + (GRIP,)
STEPS = tuple(k.split('--') for k in COHORTS)
BANK = [3253,3420,0]
SHILO = [2852,2953,0]


def fixture(key, item=None, source=None):
    stage, start, _, _ = STAGES[key.split('--')[0]]
    f = dict(group='black-arm', stage=stage, start=start[:])
    if key == GRIP or key == 'keyring' and source in (None, 'drop', 'retry'):
        f.update(group='grip-pair', peerStep='grip', paired=True)
    if not source:
        return f
    if key == 'black-arm-outbound' and item is None and source == 'ashore':
        return dict(f, start=[2772,3234,0], resumed=True, ashore=True)
    if key in TRAVEL and (item, source) == (995, 'inventory'):
        pass
    elif key == 'disguise' and item == 995 and source in ('inventory','bank'):
        # Valaine stocks one plain full helm at 1,372 gp. Budget for
        # both ferry crossings in addition to the price of the helm.
        f.update(purchase=1165, price=1372, fares=60)
        if source == 'bank':
            f.update(start=BANK[:])
    elif key == 'disguise' and item in ARMOUR and source in ('held','worn','bank',
            {1165:'valaine', 1125:'horvik', 1077:'louie'}[item]):
        if source == 'bank':
            f.update(start=BANK[:])
        if source == 'held':
            f.update(lookalikes={1165:[2587,2595],1125:[2583,2591],1077:[2585,2593]}[item])
    elif key == 'papers' and source in ('held','bank','trobert','spare'):
        if source != 'trobert':
            f.update(stage=9)
    elif key == 'misc-key' and source in ('held','bank','grip','reissue'):
        pass
    elif key == 'keyring' and source in ('held','bank','drop','retry'):
        if source == 'bank':
            f.update(start=SHILO[:])
        if source == 'retry':
            f.update(runes=110)
    elif key == 'chest' and item == 1577 and source in ('held','bank','search','repeat'):
        if source != 'search':
            f.update(stage=12)
        if source == 'bank':
            f.update(start=SHILO[:])
    elif key == 'katrine' and ((item == 1577 and source in ('held','bank')) or
                              (item == 1579 and source in ('held','bank','spare','exchange'))):
        if item == 1579 and source != 'exchange':
            f.update(stage=13)
        if source == 'bank':
            f.update(start=BANK[:])
    else:
        return None
    return dict(f, itemId=item, source=source)


def seed(case):
    key = '--'.join(case['steps'])
    f = case['fixture']
    if key not in COHORTS or not f or f.get('group') not in ('black-arm','grip-pair'):
        raise ValueError('Pending Black Arm scenario ' + case['id'])
    assert case['values']['gang'] == 'black-arm'
    item, source = f.get('itemId'), f.get('source')
    if 'supplyTarget' in case:
        assert f == fixture(key, item, source)
        amount = {TRAVEL[0]:60, TRAVEL[1]:30, 'chest':2}.get(key,f.get('price',1))
        assert case['supplyTarget'] == dict(id=item, count=amount, source=source)
    cfg = make_gang_seed(case, 'black-arm')
    if case['id'] == 'brimhaven-ashore' or f.get('ashore'):
        # Reproduce the first full J7 arrival at the Brimhaven gangplank.
        # The ferry has already taken 30 coins. Grubor has not been addressed.
        assert key == 'black-arm-outbound' and f == fixture(key, source='ashore')
        assert case['id'] == 'brimhaven-ashore' and case['outcome'] == 'pass'
        assert case['scenarios'] == ['Q01'] and 'supplyTarget' not in case
        bag = [(1583,1),(229,1),(1585,1),(1591,1),(313,9),(995,90)] + [(379,1)]*12 + [(1590,1),(2149,1)]
        cfg['inventory'] = [dict(id=item,count=count) for item,count in bag]
        cfg['equipment'] = [dict(slot=slot,id=item,count=1) for slot,item in
                            ((0,1165),(4,1125),(5,1540),(7,1077),(9,1580))]
        cfg['skills'].update(Attack=99, Strength=99, Defence=99, Hitpoints=99, Prayer=99, Magic=99)
        return cfg
    if f['group'] == 'grip-pair':
        assert key in (GRIP,'keyring') and f['paired'] and f['peerStep'] == 'grip'
        return cfg
    bag, bank = cfg['inventory'], cfg['bank']

    def add(i, count=1):
        bag.extend(dict(id=i, count=1) for _ in range(count))

    if key == 'disguise' and item == 995:
        bag.remove(next(i for i in bag if i['id'] == 995))
        (bank if source == 'bank' else bag).append(dict(id=995,count=f['price']+f['fares']))
    elif source == 'bank':
        bank.append(dict(id=item, count=2 if key == 'chest' else 1))
        if key in ('papers','misc-key','keyring','chest'):
            # Fight Arena and Shilo Village are each worth two points.
            del cfg['varps'][17]
            cfg['varps'][116] = 15
    if key != 'black-arm':
        for armor, position in ARMOUR.items():
            if key == 'disguise' and armor == f.get('purchase'):
                continue
            if key == 'disguise' and (not item or armor == item and source != 'worn'):
                if not item or source == 'held':
                    for decoy in f.get('lookalikes',[]):
                        add(decoy)
                    add(armor)
            else:
                cfg['equipment'].append(dict(slot=position, id=armor, count=1))
    if key == 'disguise' and source in ('valaine','horvik','louie'):
        next(i for i in bag if i['id'] == 995)['count'] = 10000
    if key == 'papers' and source == 'held' or key in ('garv','present-papers') and f['stage'] < 11:
        add(1584)
    if key == 'misc-key' and source == 'held':
        add(1586)
    if key in ('treasure','chest') or key == 'keyring' and source == 'held':
        add(1588)
    if key == 'chest' and source == 'held':
        add(1577, 2)
    if key == 'black-arm-return' or key == 'katrine' and f['stage'] == 12 and source != 'bank':
        add(1577)
    if key == 'katrine' and item == 1579 and source == 'held':
        add(1579)
    if 'slots' in f:
        add(1511, 28 - f['slots'] - len(bag))
        assert len(bag) == 28 - f['slots']
    return cfg


def wire_black_arm_cases(suite):
    scopes = suite['dependencyScopes']['stages']
    for name in ('black-arm','black-arm-disguise','black-arm-rooms','black-arm-loot','gang-journal',
                 'gang-partner-sync','gang-travel','phoenix-grip','phoenix-routes','phoenix','eel-kit','quest-credit'):
        path = 'control/tasks/quests/heroes-quest/' + name + '.ts'
        if path not in suite['checksumFiles']:
            suite['checksumFiles'].append(path)
    for step in STAGES:
        files = {'black_arm_cases.py','black_arm_solo.py','gang_cases.py','ice_dialog.py',
                 'ice_death.py','ice_lair.py','ice_bench.py'}
        if step in TRAVEL:
            files.update(('gang_solo.py','rockslide.py'))
        if step in ('cupboard','keyring'):
            files.add('heroes_partner.py')
        if step == 'misc-key':
            files.add('misc-key-loss.ts')
        if step == 'keyring':
            files.add('keyring-expiry.ts')
        scopes[step] = sorted(files | set(scopes.get(step, ())))
        suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    for key in COHORTS:
        cohort = suite['cohorts'][key]
        assert key.split('--') == cohort['steps']
        prior = {row['id']:row for row in cohort['cases']}
        cases = cohort['cases'] = []

        def add(name, f, *scenarios):
            checks = ['handoff-' + str(i+1) for i in range(len(cohort['steps']))]
            if 'I02' in scenarios:
                checks += ['source-' + f['source'],'required-items']
            cases.append(dict(id=name, fixture=f, checks=checks, outcome='pass', scenarios=list(scenarios),
                              dimensions=dict(gang=['black-arm']), reloadChecks=['saved-checkpoint']))

        base = fixture(key)
        add('clean', base)
        if key in ('black-arm','grubor','garv','present-papers'):
            alt = [2774,3187,0] if key == 'garv' else base['start']
            add('already-briefed', dict(base, stage=STAGES[key][3], start=alt, resumed=True), 'Q01')
        elif key in TRAVEL:
            start = [2683,3272,0] if key == TRAVEL[0] else [2772,3232,0]
            add('at-dock', dict(base, start=start, resumed=True), 'Q01')
            if key == 'black-arm-outbound':
                add('brimhaven-ashore', fixture(key, source='ashore'), 'Q01')
        elif key == 'treasure':
            add('inside', dict(base, start=[2764,3197,0], resumed=True), 'Q01')
        elif key in ('papers','misc-key','chest'):
            add('last-room', dict(base, slots=2 if key == 'chest' else 1), 'I01')
        for contract in suite['itemFallbacks']:
            if contract['cohort'] != key:
                continue
            if key not in TRAVEL and contract['itemId'] != 995:
                contract['resolver'] = 'control/tasks/quests/heroes-quest/' + (
                    'black-arm-disguise.ts#prepareHeroesDisguise' if key == 'disguise' else 'black-arm.ts#continueHeroesBlackArm')
            for src in contract['sources']:
                name = src['case']
                f = fixture(key, contract['itemId'], src['id'])
                if f is None:
                    cases.append(prior[name])
                else:
                    add(name, f, 'I02')
        coverage = cohort['coverage']
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        if not any('I02' in row['scenarios'] for row in cases):
            coverage['I02'] = dict(inapplicable='This handoff acquires no items. Its prerequisites are verified upstream.')
        if key == 'treasure':
            coverage['D01'] = dict(inapplicable='The treasure door uses Grip’s keyring without NPC dialogue.')
        # Leave unimplemented probes visible and fail closed before account startup.
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                if not any(code in row['scenarios'] for row in cases):
                    add('pending-' + code.lower(), dict(group='gang-pending', probe=code), code)
    return suite

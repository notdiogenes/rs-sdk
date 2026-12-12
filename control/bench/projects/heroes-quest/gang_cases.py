"""Local Heroes' Quest saves for the Phoenix route and named two-account exchanges."""
from copy import deepcopy

from heroes_seeds import make_seed

# Stage, starting tile, successor and verified journal at the next handoff.
SOLO = {
    'phoenix': (1, [3244, 3382, 0], 'phoenix-outbound', 2),
    'phoenix-outbound': (2, [3246, 9781, 0], 'alfonse', 2),
    'alfonse': (2, [2793, 3188, 0], 'charlie', 3),
    'charlie': (3, [2788, 3189, 0], 'side-key', 4),
    'side-room': (4, [2793, 3188, 0], 'grip', 4),
    'phoenix-return': (5, [2772, 3232, 0], 'straven', 5),
    'straven': (5, [3246, 9781, 0], 'reward', 6),
}
SOLO_STEPS = tuple(SOLO)
PEER = {'side-key': 'give-key', 'give-key': 'side-key',
        'receive-candle': 'share-candle', 'share-candle': 'receive-candle'}
PAIR_STEPS = tuple(PEER)
TRADE = {
    'side-key': ('phoenix', 4, [2788, 3190, 0], 1586),
    'give-key': ('black-arm', 11, [2774, 3192, 0], 1586),
    'receive-candle': ('phoenix', 5, [2780, 3198, 0], 1577),
    'share-candle': ('black-arm', 12, [2766, 3198, 0], 1577),
}
OUTSIDE = {'phoenix': [2785, 3185, 0], 'black-arm': [2784, 3185, 0]}
BANK = [3253, 3420, 0]


def make_gang_seed(case, role=None):
    f = case['fixture']
    primary = case['values'].get('gang')
    role = role or primary
    group = f.get('group')
    if group not in ('phoenix', 'black-arm', 'gang-pair', 'grip-pair'):
        raise ValueError('Pending gang fixture: ' + case['id'])
    stage, start = f['stage'], f['start']
    step = case['steps'][0]
    if group == 'grip-pair':
        if role == 'phoenix':
            step, stage, start = 'grip', 4, [2780,3198,0]
        else:
            assert role == 'black-arm' and stage == 11
    elif group == 'gang-pair':
        assert f['paired'] and f['peerStep'] == PEER[step]
        assert (primary, stage, f['itemId']) == (TRADE[step][0], TRADE[step][1], TRADE[step][3])
        if role != primary:
            stage, start, step = f['peerStage'], f['peerStart'], f['peerStep']
        assert (role, stage) == TRADE[step][:2]
    else:
        assert group == primary == role
    cfg = make_seed(role)
    cfg['varps'][188] = stage
    cfg['position'] = dict(zip(('x', 'z', 'level'), start, strict=True))
    if group == 'gang-pair' and f.get('fault') == 'key-reply':
        # Preserve the stock carried off the ferry on the full route. At
        # this handoff Black Arm has exchanged the papers for Grip's key.
        assert step in ('side-key', 'give-key') and case['scenarios'] == ['C01']
        bag = [(1583,1),(229,1),(1585,1),(1591,1),(313,9),(995,90)] + [(379,1)]*12 + [(1590,1),(2149,1)]
        bag += [(556,55),(558,55)] if role == 'phoenix' else [(1586,1)]
        worn = [(5,1540),(9,1580)]
        if role == 'black-arm':
            worn.extend([(0,1165),(4,1125),(7,1077)])
        cfg['inventory'] = [dict(id=item,count=count) for item,count in bag]
        cfg['equipment'] = [dict(slot=slot,id=item,count=1) for slot,item in sorted(worn)]
        cfg['skills'].update(Attack=99, Strength=99, Defence=99, Hitpoints=99, Prayer=99, Magic=99)
        return cfg
    bag = cfg['inventory']

    def add(item, count=1):
        bag.append(dict(id=item, count=count))

    add(1583)
    add(2149)
    if group == 'black-arm':
        add(995, 120)
        return cfg  # Black Arm solo provides its own stage stock.
    if step != 'straven':
        add(995, f.get('coins', 60 if step in ('phoenix', 'phoenix-outbound') else 30))
    if role == 'black-arm':
        cfg['equipment'] = [dict(slot=slot, id=item, count=1) for slot, item in ((0,1165), (4,1125), (7,1077))]
        if step == 'give-key':
            add(1586)
        elif step == 'share-candle':
            add(1588)
            add(1577)
            add(1577)
    else:
        for item in (556, 558):
            if f.get('purchase') == item:
                continue
            if f.get('source') == 'bank' and f['itemId'] == item:
                cfg['bank'].append(dict(id=item, count=55))
            else:
                add(item, 55)
        for _ in range(8):
            add(379)
        if step in ('side-room', 'grip', 'receive-candle', 'phoenix-return', 'straven'):
            add(1586)
        if step == 'phoenix-return' or step == 'straven' and stage == 5:
            add(1577)
        if step == 'straven' and stage == 6:
            if f['source'] == 'held':
                add(1579)
            elif f['source'] == 'bank':
                cfg['bank'].append(dict(id=1579, count=1))
            else:
                assert f['source'] == 'spare'
    return cfg


def fixture(step, outside=False):
    if step in SOLO:
        stage, start, _, _ = SOLO[step]
        return dict(group='phoenix', stage=stage, start=start[:])
    gang, stage, start, item = TRADE[step]
    peer, other, destination, _ = TRADE[PEER[step]]
    return dict(group='gang-pair', stage=stage, start=(OUTSIDE[gang] if outside else start)[:],
                paired=True, peerStep=PEER[step], itemId=item, peerStage=other,
                peerStart=(OUTSIDE[peer] if outside else destination)[:])


def supply(step, item, source):
    f = fixture(step)
    if step in ('side-key', 'receive-candle') and source == 'partner':
        assert item == f['itemId']
    elif step == 'phoenix' and item in (556,558) and source in ('held','bank'):
        if source == 'bank':
            f.update(start=BANK[:], firstWithdrawal=10)
    elif step == 'phoenix' and ((item in (556,558) and source in ('aubury','betty')) or (item,source) == (995,'inventory')):
        f.update(start=BANK[:], coins=1000, purchase=item if item != 995 else 556)
    elif step in ('phoenix-outbound', 'phoenix-return') and (item, source) == (995, 'inventory'):
        pass
    elif step == 'straven' and item == 1579 and source in ('held','bank','spare','exchange'):
        if source != 'exchange':
            f.update(stage=6)
        if source == 'bank':
            f.update(start=BANK[:])
    else:
        return None
    return dict(f, source=source, itemId=item)


def dependencies(suite):
    task = 'control/tasks/quests/heroes-quest/'
    for file in ('phoenix', 'phoenix-grip', 'phoenix-routes', 'phoenix-supplies', 'gang-route',
                 'gang-journal', 'gang-partner', 'gang-partner-sync', 'gang-partner-trade', 'gang-travel'):
        path = task + file + '.ts'
        if path not in suite['checksumFiles']:
            suite['checksumFiles'].append(path)
    stages = suite['dependencyScopes']['stages']
    for step in (*SOLO_STEPS, *PAIR_STEPS):
        files = {'gang_cases.py', 'ice_bench.py'}
        if step in PAIR_STEPS:
            files.add('heroes_partner.py')
        else:
            files.update({'gang_solo.py', 'ice_dialog.py', 'ice_death.py', 'rockslide.py'})
        if step == 'phoenix':
            files.update({'phoenix-rune-stock.ts', 'phoenix-rune-bank.ts'})
        if step in ('side-key', 'give-key'):
            files.add('key-reply.ts')
        stages[step] = sorted(files.union(stages.get(step, [])))
        suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))


def wire_gang_cases(suite):
    dependencies(suite)
    for step in (*SOLO_STEPS, *PAIR_STEPS):
        cohort = suite['cohorts'][step]
        assert cohort['steps'] == [step]
        pair = step in PAIR_STEPS
        role = TRADE[step][0] if pair else 'phoenix'
        cases = cohort['cases']
        prior = {row['id']: row for row in cases}
        cases.clear()

        def add(name, f, *scenarios):
            checks = ['handoff-1']
            if pair:
                checks.append('both-balances')
            if f.get('fault') == 'key-reply':
                checks.append('renewed-key-reply')
            if 'I02' in scenarios:
                checks += ['source-' + f['source'], 'required-items']
            cases.append(dict(id=name, outcome='pass', scenarios=list(scenarios), dimensions={'gang': [role]},
                              fixture=f, checks=checks, reloadChecks=['saved-checkpoint']))

        add('clean', fixture(step))
        if pair:
            add('outside', fixture(step, True), 'Q01')
        elif step in ('phoenix', 'alfonse', 'charlie'):
            start = {'phoenix': [3246,9781,0], 'alfonse': [2792,3188,0], 'charlie': [2788,3190,0]}[step]
            add('already-inside', dict(fixture(step), start=start, resumed=True), 'Q01')
        elif step == 'side-room':
            add('inside-kitchen', dict(fixture(step), start=[2788,3190,0], resumed=True), 'Q01')
        elif step == 'straven':
            add('lost-armband', dict(fixture(step), stage=6, source='spare', resumed=True), 'Q01')
        else:
            # Depart from an alternate shore position, still pay the same fare.
            start = [2683,3272,0] if step == 'phoenix-outbound' else [2793,3188,0]
            add('alternate-departure', dict(fixture(step), start=start, resumed=True), 'Q01')

        for item in suite['itemFallbacks']:
            if item['cohort'] != step:
                continue
            for src in item['sources']:
                name = src['case']
                f = supply(step, item['itemId'], src['id'])
                if f is None:
                    cases.append(prior[name])
                else:
                    add(name, f, 'I02')

        coverage = cohort['coverage']
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        if not any('I02' in row['scenarios'] for row in cases):
            coverage['I02'] = dict(inapplicable='No separate supply acquisition on this step. The prerequisite item handoff has its own source cases.')
        if pair or step == 'side-room':
            coverage['D01'] = dict(inapplicable='No NPC dialogue choice in this crossing or exchange.')
        # The planner requires every applicable scenario to be listed, even
        # for a targeted replay. Unimplemented probes must fail before login.
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                if code == 'C01' and step in ('side-key', 'give-key'):
                    add('delayed-key-reply', dict(fixture(step), fault='key-reply'), code)
                elif not any(code in row['scenarios'] for row in cases):
                    add('pending-' + code.lower(), dict(group='gang-pending', probe=code), code)
    return suite

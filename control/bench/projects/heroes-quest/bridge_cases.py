"""J1 bridges from the dragon-side rod to fishing and from eel to gang."""
from copy import deepcopy

from black_arm_cases import STAGES
from eel_cases import KIT, PORT, ROD
from eel_finish_cases import CAST, COOK, FISH, RANGE, SPOT, WEST
from gang_cases import SOLO, make_gang_seed
from heroes_seeds import make_seed

GANGS = {'phoenix': SOLO['phoenix'], 'black-arm': STAGES['black-arm']}
ASSIGNMENTS = tuple([first, gang] for first in (KIT, COOK) for gang in GANGS)
STEPS = (*ASSIGNMENTS, [ROD, FISH])
COHORTS = tuple('--'.join(steps) for steps in STEPS)
HELD = {'556-held': (556, 55), '558-held': (558, 55)}


def fixture(first, gang, alternate=False):
    from eel_finish_cases import FIRE
    # Use the same exact fixture contract to build and to validate each
    # plan row. A string selects a named probe, True selects the resume.
    start = (RANGE if first == COOK else GANGS[gang][1]) if alternate is True else PORT
    entry = dict(group='eel-gang', stage=1, start=start[:], alternate=alternate is True)
    if not isinstance(alternate, str):
        return entry
    if alternate == 'eel-2149-bank' and first == KIT:
        entry.update(itemId=2149, source='bank', fault='kit-bank')
    elif alternate == 'eel-2149-held' and first == KIT:
        entry.update(itemId=2149, source='held')
    elif alternate == 'eel-2149-range' and first == COOK:
        entry.update(itemId=2149, source='range')
    elif alternate == 'eel-2149-fire' and first == COOK:
        entry.update(itemId=2149, source='fire', start=FIRE[:])
    elif alternate == 'eel-2149-recook' and first == COOK:
        entry.update(itemId=2149, source='recook', start=RANGE[:], fault='cook-loss')
    elif alternate in ('movement', 'stale'):
        entry['fault'] = 'kit-walk' if alternate == 'movement' else 'kit-stale'
    elif gang == 'phoenix' and alternate in HELD:
        entry.update(itemId=HELD[alternate][0], source='held')
    elif gang == 'phoenix' and alternate in ('556-bank', '558-bank'):
        entry.update(itemId=int(alternate[:3]), source='bank', firstWithdrawal=10)
    elif gang == 'phoenix' and alternate in ('556-aubury','558-aubury','556-betty','558-betty','i995-inventory'):
        item, source = alternate.split('-')
        entry.update(itemId=995 if source=='inventory' else int(item), source=source, coins=1000,
                     purchase=556 if source=='inventory' else int(item))
    else:
        return None
    return entry


def seed(case):
    if case['steps'] == [ROD, FISH]:
        return fishing_seed(case)
    if case['steps'] not in STEPS or (case.get('fixture') or {}).get('group') != 'eel-gang':
        raise ValueError('Pending Heroes’ Quest bridge: ' + case['id'])
    first, gang = case['steps']
    assert case['values']['gang'] == gang and case['outcome'] == 'pass'
    name = case['id']
    entry = fixture(first, gang, {'clean':False, 'resume':True}.get(name, name))
    assert entry and case['fixture'] == entry
    scenarios = {'clean':[], 'resume':['Q01'], 'movement':['N02'], 'stale':['R02']}
    assert case['scenarios'] == scenarios.get(name, ['I02'])
    if 'itemId' in entry:
        item = entry['itemId']
        assert case['supplyTarget'] == dict(id=item, count=55 if item in (556,558) else 1, source=entry['source'])
    else:
        assert 'supplyTarget' not in case
    # Reuse the genuine solo supplies, with no J2/J7 credit. Cooking
    # enters with only the raw eel and must make its own cooked eel.
    cfg = make_gang_seed(dict(case, steps=[gang], fixture=dict(case['fixture'], group=gang)))
    eel, = [i for i in cfg['inventory'] if i['id'] == 2149]
    if entry.get('source') == 'bank' and entry['itemId'] == 2149:
        cfg['inventory'].remove(eel)
        cfg['bank'].append(eel)
    elif first == COOK:
        eel['id'] = 2148
        if entry.get('source') == 'recook':
            cfg['inventory'].append(eel.copy())
    return cfg


def fishing_seed(case):
    f = case['fixture']
    assert case['steps'] == [ROD, FISH] and case['outcome'] == 'pass'
    assert f['group'] == 'eel-coating' and f['start'] == (WEST if case['id'] == 'fish-walk' else SPOT)
    if 'supplyTarget' in case:
        assert case['scenarios'] == ['I02'] and case['id'] == f"eel-{f['itemId']}-{f['source']}"
        assert case['supplyTarget'] == dict(id=f['itemId'], count=1, source=f['source'])
        assert (f['itemId'], f['source']) in ((1585, 'held'), (1585, 'coat'), (2148, 'taverley'))
    else:
        assert 'source' not in f and 'itemId' not in f
    cfg = make_seed(case['values']['gang'])
    cfg['varps'][188] = 1
    cfg['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    cfg['skills']['Prayer'] = 99
    cfg['equipment'] = [dict(slot=5, id=1540, count=1)]
    # Local coating replaces two slots with two products. One final bait
    # leaves the slot for the eel even when no other slot is free.
    bag = [1583, 1590] + [379] * 8 + ([1585] if f.get('source') == 'held' else [1582, 307])
    if 'slots' in f:
        bag.extend([1511] * (27 - len(bag) - f['slots']))
    cfg['inventory'] = [dict(id=i, count=1) for i in bag] + [dict(id=313, count=f.get('bait', 1))]
    return cfg


def fishing_pair(suite):
    key = ROD + '--' + FISH
    pair = suite['cohorts'][key]
    assert pair['steps'] == [ROD, FISH]
    # Both starts are already west of the gate. Use the same fault and
    # catch contracts as the gate-to-fishing pair after the first handoff.
    parent = suite['cohorts'][CAST]
    pair['coverage'] = deepcopy(parent['coverage'])
    pair['cases'] = deepcopy(parent['cases'])
    for case in pair['cases']:
        f = case['fixture']
        f.update(group='eel-coating', start=(WEST if case['id'] == 'fish-walk' else SPOT)[:])
    items = suite['itemFallbacks']
    rod = deepcopy(next(r for r in items if r['cohort'] == ROD and r['itemId'] == 1585))
    rod.update(cohort=key, resolver='control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod',
               limits='West of gate 2623 with worn shield, bait and either a rod or both coating inputs. '
                      'Bank retrieval requires leaving the dungeon and returning through eel-entry.')
    rod['sources'] = [s for s in rod['sources'] if s['id'] in ('held', 'coat')]
    fish = deepcopy(next(r for r in items if r['cohort'] == CAST and r['itemId'] == 2148))
    fish['cohort'] = key
    for row in (rod, fish):
        existing = [r for r in items if r['cohort'] == key and r['itemId'] == row['itemId']]
        if existing:
            assert existing == [row], 'Review existing rod-to-fishing fallback'
        else:
            # The lair and rockslide generators keep their source rows at the end.
            index = next((i for i, item in enumerate(items) if item['cohort'] in ('ice-lair', 'rockslide')), len(items))
            items.insert(index, row)
    for source in rod['sources']:
        pair['cases'].append(dict(id=source['case'], outcome='pass', scenarios=['I02'],
                                  fixture=dict(group='eel-coating', start=SPOT[:], itemId=1585, source=source['id']),
                                  dimensions={'gang': ['black-arm']},
                                  checks=['handoff-1', 'handoff-2', 'source-' + source['id'], 'required-items'],
                                  reloadChecks=['saved-checkpoint']))


def contracts(suite, key, first, gang):
    # A stocked 2149 goes straight from kit to gang. Only a raw start
    # exercises cooking before the gang assignment. Preserve all ranked
    # Phoenix supplies, including unimplemented sources.
    items = suite['itemFallbacks']
    rows = [deepcopy(r) for r in items if r['cohort'] == gang]
    eel = deepcopy(next(r for r in items if r['cohort'] == COOK and r['itemId'] == 2149))
    sources = ('held', 'bank') if first == KIT else ('range', 'fire', 'recook')
    eel['sources'] = [s for s in eel['sources'] if s['id'] in sources]
    if first == KIT:
        eel.update(resolver='control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit',
                   limits='Direct J1 handoff requires a cooked eel in the pack or bank.')
    rows.insert(0, eel)
    for row in rows:
        row['cohort'] = key
        if row['itemId'] in (556, 558):
            row['resolver'] = 'control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes'
        prior = next((i for i in items if i['cohort'] == key and i['itemId'] == row['itemId']), None)
        if prior is None:
            items.append(row)
        else:
            assert prior == row, 'Review the existing bridge supply contract for ' + key
    return rows


def build(suite):
    files = {'bridge_cases.py', 'heroes_bridges.py'}
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    suite['dependencyScopes']['groups']['eel-gang'] = sorted(files | {
        'gang_cases.py', 'gang_solo.py', 'black_arm_cases.py', 'black_arm_solo.py',
        'eel_finish_cases.py', 'heroes_eel_finish.py', 'eel_finish_probes.py', 'eel_probes.py',
        'eel-kit-faults.ts', 'eel-finish-faults.ts', 'stale.ts',
    })
    suite['dependencyScopes']['groups']['eel-coating'] = sorted(files)
    fishing_pair(suite)
    for first, gang in ASSIGNMENTS:
        key = first + '--' + gang
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == [first, gang]
        cases = cohort['cases']
        cases.clear()

        def add(name, entry, *scenarios):
            checks = ['handoff-1', 'handoff-2']
            if 'I02' in scenarios:
                checks.extend(['source-' + entry['source'], 'required-items'])
            cases.append(dict(id=name, outcome='pass', scenarios=list(scenarios), fixture=entry,
                              dimensions={'gang': [gang]}, checks=checks,
                              reloadChecks=['saved-checkpoint']))

        add('clean', fixture(first, gang))
        add('resume', fixture(first, gang, True), 'Q01')
        for row in contracts(suite, key, first, gang):
            for source in row['sources']:
                name, method = source['case'], source['id']
                f = fixture(first, gang, name)
                if not f:
                    f = dict(fixture(first, gang), itemId=row['itemId'], source=method,
                             group='bridge-pending', disableEarlier=True)
                add(name, f, 'I02')
        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['I02'] = 'apply'
        # Pending faults remain visible in the plan and fail before login.
        for code, status in coverage.items():
            if status is None or status == 'apply':
                coverage[code] = 'apply'
                if code in ('N02', 'R02'):
                    probe = 'movement' if code == 'N02' else 'stale'
                    add(probe, fixture(first, gang, probe), code)
                elif code not in ('Q01', 'I02'):
                    add('pending-' + code.lower(), dict(group='bridge-pending', probe=code), code)
    return suite

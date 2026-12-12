"""Clean J1 handoffs from the eel objective to the first gang assignment.

The J0 entry to accept cannot start with a legally obtained 1583. A rod
currently hands off to eel-entry, including after coating. Leave these
two proposed edges untouched until there is an adjacent production route.
"""
from copy import deepcopy

from black_arm_cases import STAGES
from eel_cases import KIT, PORT
from eel_finish_cases import COOK, RANGE
from gang_cases import SOLO, make_gang_seed

GANGS = {'phoenix': SOLO['phoenix'], 'black-arm': STAGES['black-arm']}
STEPS = tuple([first, gang] for first in (KIT, COOK) for gang in GANGS)
COHORTS = tuple('--'.join(steps) for steps in STEPS)
HELD = {'556-held': (556, 55), '558-held': (558, 55)}


def fixture(first, gang, alternate=False):
    # A stocked mainland player can resume next to the corresponding
    # hideout or at the range, as well as on the Port Sarim dock.
    start = (RANGE if first == COOK else GANGS[gang][1]) if alternate else PORT
    return dict(group='eel-gang', stage=1, start=start[:], alternate=alternate)


def seed(case):
    if case['steps'] not in STEPS or (case.get('fixture') or {}).get('group') != 'eel-gang':
        raise ValueError('Pending Heroes’ Quest bridge: ' + case['id'])
    first, gang = case['steps']
    alternate = case['id'] == 'resume'
    assert case['values']['gang'] == gang and case['outcome'] == 'pass'
    entry = fixture(first, gang, alternate)
    if 'supplyTarget' in case:
        source = 'held' if first == KIT else 'range'
        item, count = 2149, 1
        if case['id'] in HELD:
            assert gang == 'phoenix'
            item, count = HELD[case['id']]
            source = 'held'
        else:
            assert case['id'] == 'eel-2149-' + source
        assert case['supplyTarget'] == dict(id=item, count=count, source=source)
        assert case['scenarios'] == ['I02']
        entry.update(itemId=item, source=source)
    else:
        assert case['id'] in ('clean', 'resume')
        assert case['scenarios'] == (['Q01'] if alternate else [])
    assert case['fixture'] == entry
    # Reuse the genuine solo supplies, with no J2/J7 credit. Cooking
    # enters with only the raw eel and must make its own cooked eel.
    cfg = make_gang_seed(dict(case, steps=[gang], fixture=dict(case['fixture'], group=gang)))
    if first == COOK:
        eel, = [i for i in cfg['inventory'] if i['id'] == 2149]
        eel['id'] = 2148
    return cfg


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
        'eel_finish_cases.py', 'heroes_eel_finish.py',
    })
    for first, gang in STEPS:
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
                f = dict(fixture(first, gang), itemId=row['itemId'], source=method)
                if name not in HELD and name not in ('eel-2149-held', 'eel-2149-range'):
                    f.update(group='bridge-pending', disableEarlier=True)
                add(name, f, 'I02')
        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['I02'] = 'apply'
        # Pending faults remain visible in the plan and fail before login.
        for code, status in coverage.items():
            if status is None or status == 'apply':
                coverage[code] = 'apply'
                if code not in ('Q01', 'I02'):
                    add('pending-' + code.lower(), dict(group='bridge-pending', probe=code), code)
    return suite

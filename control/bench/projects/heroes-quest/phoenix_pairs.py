"""Consecutive solo Phoenix journeys. Always start at the first checkpoint."""
from copy import deepcopy

from gang_cases import SOLO, make_gang_seed

COHORTS = ('phoenix--phoenix-outbound', 'phoenix-outbound--alfonse',
           'alfonse--charlie', 'phoenix-return--straven')
STEPS = tuple(key.split('--') for key in COHORTS)
GROUP = 'phoenix-pair'
RUNNABLE = {(556, 'held'), (558, 'held'), (995, 'inventory'), (1579, 'exchange')}


def seed(case):
    f = case['fixture']
    if case['steps'] not in STEPS or f.get('group') != GROUP or f.get('pending'):
        raise ValueError('Pending Phoenix transition probe: ' + case['id'])
    first, second = case['steps']
    assert case['values']['gang'] == 'phoenix' and f['stage'] == SOLO[first][0] and SOLO[first][2] == second
    assert case['outcome'] == 'pass' and set(case['scenarios']) <= {'Q01','I02'}
    assert ('Q01' in case['scenarios']) == bool(f.get('resumed'))
    if 'I02' in case['scenarios']:
        target = case['supplyTarget']
        assert (target['id'],target['source']) == (f['itemId'],f['source']) in RUNNABLE
    return make_gang_seed(dict(case, steps=[first], fixture=dict(f, group='phoenix')))


def contracts(suite, key, steps):
    # Preserve ranked solo sources, including routes still awaiting a probe.
    # For shared coins reserve the larger of the two requirements.
    items = suite['itemFallbacks']
    specs = {}
    for item in items:
        if item['cohort'] in steps and item['count'] > specs.get(item['itemId'],{}).get('count',0):
            specs[item['itemId']] = item
    for item_id, spec in specs.items():
        row = dict(deepcopy(spec), cohort=key)
        if item_id in (556,558):
            row['resolver'] = 'control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes'
        elif item_id == 1579:
            row['resolver'] = 'control/tasks/quests/heroes-quest/phoenix.ts#continueHeroesPhoenix'
            # J6 reissues cannot also prove a J5 return followed by the first exchange.
            row['sources'] = [s for s in row['sources'] if s['id'] == 'exchange']
        old = next((x for x in items if x['cohort'] == key and x['itemId'] == item_id),None)
        if old is None:
            items.append(row)
        else:
            old.update(row)
        yield row


def build(suite):
    files = {'heroes_phoenix_pairs.py','phoenix_pairs.py'}
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    suite['dependencyScopes']['groups'][GROUP] = sorted(files)
    for key, steps in zip(COHORTS,STEPS):
        pair = suite['cohorts'][key]
        assert pair['steps'] == steps
        first = suite['cohorts'][steps[0]]
        cases = pair['cases'] = []
        coverage = pair['coverage']

        def add(name, f, *scenarios):
            checks = ['handoff-1','handoff-2','continuous']
            if 'I02' in scenarios:
                checks += ['source-' + f['source'],'required-items']
            cases.append(dict(id=name, outcome='pass', scenarios=list(scenarios), dimensions={'gang':['phoenix']},
                              fixture=dict(deepcopy(f),group=GROUP), checks=checks, reloadChecks=['saved-checkpoint']))

        clean = next(c['fixture'] for c in first['cases'] if c['id']=='clean')
        alternate = next(c for c in first['cases'] if c['fixture'].get('resumed') and c['scenarios']==['Q01'])
        add('clean',clean)
        add(alternate['id'],alternate['fixture'],'Q01')
        for item in contracts(suite,key,steps):
            for source in item['sources']:
                item_id, name = item['itemId'], source['id']
                f = dict(clean,itemId=item_id,source=name)
                if (item_id,name) not in RUNNABLE:
                    f.update(pending=True,disableEarlier=True)
                add(source['case'],f,'I02')
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(first['coverage'][code])
        if not any('I02' in row['scenarios'] for row in cases):
            coverage['I02'] = dict(inapplicable='These two dialogues require no new purchase or item transfer.')
        coverage['R01'] = dict(inapplicable='Both consecutive checkpoints must run in one invocation. Exercise relaunch on the individual stages.')
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                if not any(code in row['scenarios'] for row in cases):
                    add('pending-' + code.lower(), dict(pending=True,probe=code), code)
    return suite

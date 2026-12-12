"""Rebuild the ice-kit rows from the declared fallback IDs. Keep pending cases visible."""
from copy import deepcopy
from ice_death import cases as death_cases
from ice_restart import case as restart_case
from ice_dialog import case as dialogue_case
from meal_cases import meal_cases, NPCS
from pickaxe_cases import pickaxe_cases


def core(pair=False):
    meals = [379,333,329,361,373,385,2142,2140]
    gear = [1265, *meals, 2149, 1584]
    def row(id, pack, *, scenarios=(), worn=(), bank=(), role='phoenix', next='rockslide',
            source=None, skills=None, reason=None, fault=None):
        return dict(id=id, outcome='block' if reason else 'pass',
                    fixture=dict(group='core', pack=pack, bank=list(bank), worn=list(worn),
                                 next=next, source=source, skills=skills or {}, fault=fault),
                    dimensions=dict(gang=[role]), scenarios=list(scenarios),
                    checks=['blocked'] if reason else ['handoff-1','handoff-2'] if pair else ['handoff-1'],
                    reloadChecks=['saved-checkpoint'], **({'reason':reason} if reason else {}))
    cases = [
        row('clean', gear, scenarios=['Q01']),
        row('stale-worn', meals, scenarios=['R02'], role='black-arm', worn=[(3,1275)]),
        row('room-zero', gear+[1925]*17, scenarios=['I01']),
        row('room-one', gear+[1925]*16, role='black-arm'),
        row('room-two', gear+[1925]*15),
        row('gloves-carried', [1580,2149], next='entrana', source='pack', role='black-arm'),
        row('gloves-worn', [2149], worn=[(9,1580)], next='entrana', source='worn'),
        row('gloves-banked', [2149], bank=[1580], next='entrana', source='bank', role='black-arm'),
        row('feather-carried', [1583,2149], next='eel-kit', source='pack'),
        row('feather-banked', [1580], bank=[1583], next='eel-kit', source='bank', role='black-arm'),
        row('withdraw-zero', [2149], bank=[1580], next='entrana', source='bank',
            scenarios=['A01'], fault='withdraw-zero'),
        row('withdraw-rejected', [2149], bank=[1580], next='entrana', source='bank',
            scenarios=['A01'], fault='withdraw-rejected', role='black-arm'),
        row('approach', gear, fault='movement', scenarios=['N01','N02']),
    ]
    if not pair:
        cases += [
            restart_case(), dialogue_case(),
            row('mining-49', gear, skills={'Mining':49}, scenarios=['Q01'], reason='50 current Mining'),
            row('prayer-42', gear, skills={'Prayer':42}, scenarios=['Q01'], reason='Prayer 43'),
        ]
    else:
        cases.extend([
            row('reacquire', gear, scenarios=['T01'], fault='target'),
            row('stale-choice', gear, scenarios=['D01'], fault='dialog', role='black-arm'),
        ])
        for recovery in death_cases():
            recovery['checks'] = ['handoff-1','handoff-2']
            cases.append(recovery)
    return cases


def build(suite):
    tools, meals = pickaxe_cases(suite), meal_cases(suite)
    assert len({c['id'] for c in tools+meals}) == len(tools)+len(meals)
    required = {s['case'] for r in suite['itemFallbacks'] if r['cohort']=='ice-kit' for s in r['sources']}
    assert required == {c['id'] for c in tools+meals}
    for c in tools+meals:
        if c['fixture']['group']=='coins' and c['fixture']['source'] in NPCS:
            c['scenarios'] = list(dict.fromkeys([*c['scenarios'], 'T01']))
        c['checks'] = list(dict.fromkeys(['handoff-1', *c['checks']]))
    suite['cohorts']['ice-kit']['cases'] = core() + death_cases() + tools + meals
    suite['cohorts']['accept--ice-kit']['cases'] = core(pair=True)
    for name in ('ice-kit','accept--ice-kit'):
        cohort = suite['cohorts'][name]
        exercised = {t for c in cohort['cases'] for t in c['scenarios']}
        for code in exercised:
            cohort['coverage'][code] = 'apply'
        for code in ('H01','H02','V01'):
            cohort['coverage'][code] = deepcopy(suite['cohorts']['accept']['coverage'][code])
    paired = suite['cohorts']['accept--ice-kit']
    paired['coverage']['R01'] = deepcopy(suite['cohorts']['preflight--accept']['coverage']['R01'])
    # This pair must preserve pre-existing objectives across application.
    # Full source-by-source recovery is independently tested by ice-kit.
    key = 'accept--ice-kit'
    suite['itemFallbacks'] = [r for r in suite['itemFallbacks'] if r['cohort'] != key]
    rows = {row['id']: row for row in paired['cases']}
    for item_id, item, forms, handoff in [
        (1580, 'Ice gloves', ['carried','worn','banked'], 'entrana'),
        (1583, 'Fire feather', ['carried','banked'], 'eel-kit'),
    ]:
        prefix = 'gloves' if item_id == 1580 else 'feather'
        sources = []
        for form in forms:
            row = rows[prefix+'-'+form]
            origin = row['fixture']['source']
            row['scenarios'].append('I02')
            row['checks'].extend(['source-'+origin, 'required-items'])
            sources.append(dict(id=origin, case=row['id'],
                                requires=f'One {form} {item}. Verify after the application.',
                                fault='No matching item in earlier locations. Preserve the other quest items.'))
        suite['itemFallbacks'].append(dict(cohort=key, itemId=item_id, item=item, count=1,
            resolver='control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit',
            limits='Already-owned objective or equipment at admission. Missing-item acquisition in ice-kit.',
            handoff='Confirm J1, 55 points and route to '+handoff, sources=sources))
    return suite

"""Rebuild the ice-kit rows from the declared fallback IDs. Keep pending cases visible."""
from copy import deepcopy
from ice_death import cases as death_cases
from ice_restart import case as restart_case
from ice_dialog import case as dialogue_case
from meal_cases import meal_cases, NPCS
from pickaxe_cases import pickaxe_cases


def core(pair=False):
    meals = [379,333,329,361,373,385,2142,2140]
    # ID papers advance the gang journal to J9. Keep the slot pressure with
    # a vial of water, and use the ordinary fishing rod until admission.
    supply = 307 if pair else 2149
    gear = [1265, *meals, supply, 227]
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
        row('gloves-carried', [1580,supply], next='entrana', source='pack', role='black-arm'),
        row('gloves-worn', [supply], worn=[(9,1580)], next='entrana', source='worn'),
        row('gloves-banked', [supply], bank=[1580], next='entrana', source='bank', role='black-arm'),
    ]
    # fire_feather.rs2 prevents a J0 pickup. Only the J1 resume can own it.
    if not pair:
        cases.extend([
            row('feather-carried', [1583,2149], next='eel-kit', source='pack'),
            row('feather-banked', [1580], bank=[1583], next='eel-kit', source='bank', role='black-arm'),
        ])
    cases.extend([
        row('withdraw-zero', [supply], bank=[1580], next='entrana', source='bank',
            scenarios=['A01'], fault='withdraw-zero'),
        row('withdraw-rejected', [supply], bank=[1580], next='entrana', source='bank',
            scenarios=['A01'], fault='withdraw-rejected', role='black-arm'),
        row('approach', gear, fault='movement', scenarios=['N01','N02']),
    ])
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
        from pickaxe_cases import PICKS
        for pick in PICKS:
            cases.extend([
                row(f'i{pick}-pack', [pick, *meals], source='pack'),
                row(f'i{pick}-worn', meals, worn=[[3, pick]], source='worn', role='black-arm'),
                row(f'i{pick}-bank', meals, bank=[pick], source='bank'),
            ])
    return cases


def build(suite):
    from pickaxe_cases import PICKS
    # Regenerate the pre-owned sources in place without moving unrelated cohorts.
    def owned(r):
        return r['cohort'] == 'accept--ice-kit' or (r['cohort'] == 'ice-kit' and r['itemId'] == 1583)

    fallbacks = suite['itemFallbacks']
    start = next((i for i, r in enumerate(fallbacks) if owned(r)), len(fallbacks))
    suite['itemFallbacks'] = [r for r in fallbacks if not owned(r)]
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
    additions = []
    kit = 'control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit'

    def declare(key, item_id, name, cases, handoff, resolver=kit):
        rows = {row['id']: row for row in suite['cohorts'][key]['cases']}
        sources = []
        for case_id in cases:
            case = rows[case_id]
            f = case['fixture']
            source = f['source']
            f.update(itemId=item_id, force=source, disableEarlier=True, unproven=[],
                     earlier=[s['id'] for s in sources])
            case['scenarios'].append('I02')
            case['checks'].extend(['source-' + source, 'required-items'])
            sources.append(dict(id=source, case=case_id,
                                requires=f'One {name} in {source}. Verify it at the J1 handoff.',
                                fault='Leave earlier sources empty. Preserve the other quest supplies.'))
        additions.append(dict(cohort=key, itemId=item_id, item=name, count=1, resolver=resolver,
            limits='Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.',
            handoff='Confirm J1, 55 points and route to ' + handoff, sources=sources))

    pair = 'accept--ice-kit'
    declare(pair, 1580, 'Ice gloves', ['gloves-worn', 'gloves-carried', 'gloves-banked'], 'entrana')
    declare('ice-kit', 1583, 'Fire feather', ['feather-carried', 'feather-banked'], 'eel-kit')
    for row in suite['itemFallbacks']:
        if row['cohort'] == 'ice-kit' and row['itemId'] in PICKS:
            locations = [s['id'] for s in row['sources'][:3]]
            assert locations == ['pack', 'worn', 'bank']
            declare(pair, row['itemId'], row['item'], [f"i{row['itemId']}-{s}" for s in locations],
                    'rockslide', 'control/tasks/mining-pickaxes.ts#ensureUsablePickaxe')
    suite['itemFallbacks'][start:start] = additions
    return suite

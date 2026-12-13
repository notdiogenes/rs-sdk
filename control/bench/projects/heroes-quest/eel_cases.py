"""J1 eel preparation controls and reachable adjacent pairs.

accept--eel-kit is not adjacent. suite.json requires J0 at acceptance, but
quest_hero/scripts/objs/fire_feather.rs2:1-5 rejects J0 pickup, hot_feather
is untradeable (quest_hero/configs/quest_hero.obj:71-85) and telegrab.rs2:35
excludes it. quest-development.md:21-24 requires the first stage's entry.
"""
from copy import deepcopy
import json
from pathlib import Path

import feather_cases
from heroes_seeds import make_seed
from ice_death import cases as losses

KIT, OIL, ROD = 'eel-kit', 'eel-oil', 'eel-rod'
RETURN, MIX, SKIP, COAT = 'sarim-return--eel-kit', 'eel-kit--eel-oil', 'eel-kit--eel-rod', 'eel-oil--eel-rod'
COHORTS = (KIT, OIL, ROD, RETURN, MIX, SKIP, COAT)
STEPS = tuple(key.split('--') for key in COHORTS)
PORT, SHORE = feather_cases.PORT, feather_cases.SHORE
CANIFIS = [3496, 3497, 0]  # m54_54 0 40 41, adjacent to 1024
LOW = 'Need Herblore 25 or safe access to Canifis with Wolfbane.'
FULL = 'Need 1 free inventory slots for this quest step; the carried quest items fill the backpack'
TASK = 'control/tasks/quests/heroes-quest/'
RESOLVERS = {KIT: TASK+'eel-kit.ts#prepareHeroesEelKit', OIL: TASK+'eel-oil.ts#prepareHeroesEelOil',
             ROD: TASK+'eel-rod.ts#prepareHeroesEelRod'}
# Each value describes the stock before the FIRST checkpoint. 1583 is common.
BASE = {KIT: (), OIL: (1581, 255, 227), ROD: (1582, 307, 313), RETURN: (),
        MIX: (255, 227), SKIP: (1582, 307, 313), COAT: (1581, 255, 227, 307, 313)}
DEATH = {KIT: (), OIL: (1581, 97), ROD: (1582, 307, 313), RETURN: (),
         MIX: (97,), SKIP: (1582, 307, 313), COAT: (1581, 97, 307, 313)}
# Pair sources cover only the requested edge. A preceding kit that already
# finds 1582 must hand off to the rod directly, never to oil production.
PAIR_SOURCES = {RETURN: {1581: ('held', 'bank', 'gerrant', 'gerrant-reissue')},
                MIX: {1582: ('brew',)}, SKIP: {1585: ('coat',), 307: ('shop-fishingshop',)},
                COAT: {1585: ('coat',), 307: ('shop-fishingshop',)}}


def return_case(case):
    """Reuse the actual P0 Entrana start. The return checkpoint requires 1583."""
    assert case['steps'] == ['sarim-return', KIT] and case['fixture']['start'] == SHORE
    return dict(id=case['id'], steps=['sarim-return'], values=case['values'].copy(), seed=case['seed'],
                fixture=dict(group='feather', start=SHORE[:]), scenarios=[], outcome='pass',
                checks=['handoff-1'], reloadChecks=['saved-checkpoint'])


def stops_at_recovery_funding(case):
    f = case['fixture']
    return (case['steps'] == [OIL] and f.get('fault') == 'oil-death'
            and f.get('deaths') == 1 and not f.get('banked'))


def seed(case):
    f = case['fixture']
    key = '--'.join(case['steps'])
    assert key in COHORTS
    if f.get('group') != 'eel':
        # These are the original I02 registrations. Do not pass them to the
        # clean control or substitute a different resolver for their named one.
        raise ValueError(f"{key}/{case['id']} remains pending: no isolated {f['force']} fixture for {f['item']}")
    if 'supplyTarget' in case:
        assert case['supplyTarget'] == dict(id=f['itemId'], count=1, source=f['source'])
        assert case['id'] == f"eel-{f['itemId']}-{f['source']}"
        settings = source_entry(key, f['itemId'], f['source'])
        if settings and f.get('fault') != 'oil-glider':
            assert f == dict(group='eel', start=SHORE if key == RETURN else PORT, **settings)
    if key == RETURN:
        cfg = feather_cases.seed(return_case(case))
        # Remove unrelated objective controls. 2149 would skip preparation.
        cfg['inventory'] = [i for i in cfg['inventory'] if i['id'] not in (2149, 1584)]
    else:
        cfg = make_seed(case['values'].get('gang', 'phoenix'))
        cfg['varps'][188] = 1
        cfg['skills']['Prayer'] = 99
        cfg['inventory'] = [dict(id=1583, count=1)]
    expected_start = SHORE if key == RETURN else CANIFIS if f.get('source') == 'canifis' else PORT
    if f.get('fault') == 'oil-glider':
        assert key == OIL and f['source'] == 'fill' and f['pack'] == [1581, 255, 229]
        expected_start = [2896,3428,0]
    assert f['start'] == expected_start
    cfg['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    if f.get('herblore'):
        cfg['skills']['Herblore'] = f['herblore']
    if f['start'] == CANIFIS:
        # Replace Cook's Assistant with Priest in Peril, both worth one point
        # (general/configs/quest.constant). Leave the login recount intact.
        del cfg['varps'][29]
        cfg['varps'][302] = 60
        cfg['equipment'] = [dict(id=2952, count=1, slot=3)]
    if f.get('deaths'):
        bag = list(DEATH[key])
        if key != RETURN:
            bag += [379] * 8
        if f['banked']:
            assert key in (KIT, OIL, ROD)
            cfg['bank'] = [dict(id=i, count=f['deaths']) for i in (1583, *DEATH[key])]
    else:
        bag = list(f.get('pack', BASE[key]))
        cfg['bank'] = [dict(id=i, count=1) for i in f.get('bank', [])]
    if f.get('coins') or 'slots' in f and not f.get('protected'):
        cfg['inventory'].append(dict(id=995, count=f.get('coins', 12)))
    if 'slots' in f:
        bag.extend([307 if f.get('protected') else 1511] * (28 - len(cfg['inventory']) - len(bag) - f['slots']))
    if f.get('fault') in ('oil-pile', 'oil-pile-second', 'oil-jatix'):
        bag.extend([556, 563])
    cfg['inventory'].extend(dict(id=i, count=1) for i in bag)
    assert len(cfg['inventory']) <= 28
    if 'slots' in f:
        assert len(cfg['inventory']) == 28 - f['slots']
    return cfg


def pending(suite):
    """Registered source cases that still lack a live, isolated resolver probe."""
    return {key: [c['id'] for c in suite['cohorts'][key]['cases'] if c['fixture'].get('group') != 'eel']
            for key in COHORTS}


def dependencies(suite):
    # Also include the prerequisite verifiers used after a native loss. The
    # stage scope must cover recovery even on a short stocked control.
    stages = suite['dependencyScopes']['stages']
    helpers = set(stages['sarim-return']) | {
        'eel_cases.py', 'heroes_eel.py', 'eel_probes.py', 'eel-kit-faults.ts', 'eel-faults.ts', 'eel-engine.ts',
    }
    for key in (KIT, OIL, ROD):
        file = TASK + key + '.ts'
        if file not in suite['checksumFiles']:
            suite['checksumFiles'].append(file)
        stages[key] = sorted(set(stages.get(key, ())) | helpers)
    for name in ('route', 'shield', 'entry', 'jail', 'key', 'gate', 'fish', 'cook'):
        file = TASK + 'eel-' + name + '.ts'
        if file not in suite['checksumFiles']:
            suite['checksumFiles'].append(file)
    suite['adapterFiles'].extend(sorted(helpers.difference(suite['adapterFiles'])))


def contracts(suite):
    """Derive each pair's item checks from its solo contract without copying unrelated routes."""
    items = suite['itemFallbacks']
    definitions = {(r['cohort'], r['itemId']): r for r in items if r['cohort'] in (KIT, OIL, ROD)}
    # Keep unrelated contracts, pending sources, ordering and stable case IDs.
    for pair, targets in PAIR_SOURCES.items():
        stage = pair.split('--')[-1]
        for item, sources in targets.items():
            spec = deepcopy(definitions[stage, item])
            spec.update(cohort=pair, resolver=RESOLVERS[stage])
            spec['sources'] = [r for r in spec['sources'] if r['id'] in sources]
            assert {r['id'] for r in spec['sources']} == set(sources)
            old = next((r for r in items if (r['cohort'], r['itemId']) == (pair, item)), None)
            if old is None:
                # Append each adjacent pair beside its solo contract. Other
                # builders keep their original relative order and insertion points.
                i = max(i for i, r in enumerate(items) if r['cohort'] == pair.split('--')[1])
                items.insert(i + 1, spec)
            else:
                old.update(spec)


def source_entry(key, item, source):
    """Supply prerequisites only. Do not pre-seed a product the recipe must make."""
    stage = key.split('--')[-1]
    base = list(BASE[key])
    fields = dict(itemId=item, source=source)
    inputs = {
        1581: [], 1582: [], 97: [1581], 255: [1581, 227], 205: [1581, 227],
        227: [1581, 255], 229: [1581, 255], 1585: [313], 307: [1582, 313], 313: [1585],
    }
    if item in inputs and source in ('held', 'bank'):
        fields['pack'] = inputs[item][:]
        if source == 'held':
            fields['pack'].append(item)
        else:
            fields.update(bank=[item], fault=stage[4:]+'-bank')
    elif (item, source) == (1581, 'gerrant-reissue'):
        fields.update(fault=source)
    elif (item, source) == (1581, 'gerrant'):
        pass
    elif (item, source) == (1582, 'brew'):
        fields['pack'] = [97] if key == MIX else [1581, 97]
    elif (item, source) in ((97, 'mix'), (1585, 'coat')):
        pass
    elif (item, source) == (255, 'identify'):
        fields['pack'] = [1581, 205, 227]
    elif item == 229 and source in ('spawn-m43-52-0-56-15', 'spawn-m43-52-0-57-14', 'shop-herbloreshop'):
        fields['pack'] = inputs[item][:]
        if source == 'shop-herbloreshop':
            fields.update(fault='oil-jatix', coins=100)
        else:
            fields['fault'] = 'oil-pile' if source.endswith('-56-15') else 'oil-pile-second'
    elif (item, source) in ((227, 'fill'), (227, 'shop-adventurershop')):
        fields['pack'] = [1581, 255, 229]
        if source != 'fill':
            fields.update(fault='oil-target', coins=100)
    elif (item, source) == (1585, 'recoat'):
        fields.update(pack=[1582, 307, 1582, 307], bank=[313], fault='rod-recoat')
    elif item in (307, 313) and source == 'shop-fishingshop2':
        fields.update(fault='rod-harry', coins=100, pack=inputs[item][:])
    elif (item, source) in ((307, 'spawn-m44-52-0-44-7'), (307, 'shop-fishingshop')):
        base.remove(307)
        fields['pack'] = base
        if source == 'shop-fishingshop':
            fields.update(fault='rod-target', coins=100)
        else:
            fields['fault'] = 'rod-pile'
    elif (item, source) == (313, 'shop-fishingshop'):
        fields.update(pack=[1585], coins=100)
    else:
        return None
    return fields


def build(suite):
    dependencies(suite)
    contracts(suite)
    for key, steps in zip(COHORTS, STEPS):
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == steps
        pair = len(steps) == 2
        stage = steps[-1]
        prefix = stage[4:]
        start = SHORE if key == RETURN else PORT
        handoffs = ['handoff-1', 'handoff-2'] if pair else ['handoff-1']
        prior = {r['id']: r for r in cohort['cases']}
        cases = cohort['cases'] = []

        def add(name, *scenarios, gang='phoenix', reason=None, **fields):
            entry = dict(group='eel', start=start[:])
            entry.update(fields)
            row = dict(id=name, outcome='pass', scenarios=list(scenarios), dimensions={'gang': [gang]},
                       fixture=entry, checks=handoffs[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(outcome='block', reason=reason, checks=['blocked'])
            cases.append(row)
            return row

        add('clean')
        for contract in suite['itemFallbacks']:
            if contract['cohort'] != key:
                continue
            item = contract['itemId']
            for src in contract['sources']:
                name = src['case']
                fields = source_entry(key, item, src['id'])
                if fields is None:
                    # Keep the full declaration and original case. The absence
                    # of a scoped fixture is an outstanding dependency.
                    old = prior[name]
                    assert old['fixture']['item'] == item and old['fixture']['force'] == src['id']
                    cases.append(old)
                    continue
                codes = ['I02']
                if fields.get('fault', '').endswith('-target'):
                    codes.append('T01')
                row = add(name, *codes, gang='black-arm' if src['id'] in ('bank', 'gerrant-reissue') else 'phoenix',
                          **fields)
                row['checks'].extend(['source-'+src['id'], 'required-items'])

        if stage == KIT:
            add('kit-clue', 'Q01', gang='black-arm', pack=[2778])
            if not pair:
                add('kit-no-route', 'Q01', herblore=24, reason=LOW)
                add('kit-canifis', 'Q01', start=CANIFIS[:], itemId=1582, source='canifis', herblore=24)
                add('kit-protected', 'I01', slots=0, protected=True, reason=FULL)
                for item in (1582, 1585, 2148, 2149):
                    add(f'kit-{item}-held', 'Q01', itemId=item, source='held',
                        pack=[item, 313] if item == 1585 else [item])
                    add(f'kit-{item}-bank', 'Q01', itemId=item, source='bank', gang='black-arm',
                        bank=[item], pack=[1581])
        elif stage == OIL:
            add('oil-priority', 'Q01', pack=[255, 227] if key == MIX else [1581, 255, 227],
                bank=[97], gang='black-arm')
        elif key == SKIP:
            add('rod-no-bait', 'Q01', pack=[1585], bank=[313], gang='black-arm')
            add('rod-oil-bank', 'Q01', pack=[1581, 307, 313], bank=[1582])
        elif key == COAT:
            add('rod-identify', 'Q01', pack=[1581, 205, 227, 307, 313], gang='black-arm')
        else:
            add('rod-priority', 'Q01', bank=[1585], gang='black-arm')

        # Always stop on the second handoff. Pair probes never stop between stages.
        for mode, code in [('zero', 'A01'), ('rejected', 'A01'), ('stale', 'R02')]:
            fault = prefix+'-'+mode
            add(fault, code, fault=fault, gang='black-arm' if mode == 'rejected' else 'phoenix')
        if not pair:
            add(prefix+'-restart', 'R01', fault=prefix+'-restart')
        if KIT in steps and key != SKIP:
            add('kit-dialog', 'D01', fault='kit-dialog', gang='black-arm')
            add('kit-target', 'T01', fault='kit-target')
        walk = 'kit-walk' if stage == KIT or key == MIX else prefix+'-walk'
        add(walk, 'N01', 'N02', fault=walk)
        for free in (0, 1, 2):
            add('eel-room-'+str(free), 'I01', slots=free, gang='black-arm')

        for loss in losses():
            f = loss['fixture']
            if pair and (f['skull'] or f['banked']):
                continue
            mode = prefix+'-death'
            add(loss['id'].replace('ice-death', mode), 'C01', 'I02', fault=mode,
                gang=loss['dimensions']['gang'][0], deaths=f['deaths'], skull=f['skull'], banked=f['banked'])

        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['S01'] = dict(inapplicable='One quest prerequisite with no configured output target or repeat cycle.')
        if pair:
            coverage['R01'] = dict(inapplicable='Both handoffs require one invocation. Interrupt the solo stage separately.')
        if KIT not in steps or key == SKIP:
            coverage['D01'] = dict(inapplicable='The recipe and stock handoffs require no dialogue choice.')
        for case in cases:
            for code in case['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

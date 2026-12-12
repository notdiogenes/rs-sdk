"""J1 fire bird and Port Sarim return fixtures, including both adjacent pairs."""
from copy import deepcopy
import json
from pathlib import Path

import entrana_cases
from heroes_seeds import make_seed
from ice_death import cases as losses

COHORTS = ('fire-feather', 'sarim-return', 'entrana--fire-feather', 'fire-feather--sarim-return')
STEPS = tuple(key.split('--') for key in COHORTS)
WEST, SHORE = entrana_cases.WEST, entrana_cases.SHORE
# m44_52: spawn 139 is at (31,58). The square directly south contains bush 1124.
BIRD = [2846, 3386, 0]
DECK, PORT = [3048, 3231, 1], [3048, 3234, 0]
BIRD_SCRIPT = 'control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather'
RETURN_SCRIPT = 'control/tasks/quests/heroes-quest/sarim-return.ts#continueHeroesSarimReturn'


def entrana_case(case):
    """The inbound pair starts on the mainland before preparing the kit."""
    f = case['fixture']
    assert case['steps'] == ['entrana', 'fire-feather'] and f['start'] == WEST
    entry = dict(group='entrana', start=WEST[:])
    if 'restricted' in f:
        entry['restricted'] = f['restricted']
    if 'slots' in f:
        entry.update(slots=f['slots'], worn=True)
    if f.get('deaths'):
        # Start with just the gloves and meals. Death is injected at the bird.
        entry.update(deaths=f['deaths'], worn=True, banked=False)
    return dict(id=case['id'], steps=['entrana'], values=case['values'].copy(), seed=case['seed'],
                outcome='pass', fixture=entry, checks=['handoff-1'], reloadChecks=['saved-checkpoint'],
                scenarios=['I01'] if 'slots' in f else [])


def seed(case):
    f = case['fixture']
    assert case['steps'] in STEPS and f['group'] == 'feather'
    first = case['steps'][0]
    if first == 'entrana':
        return entrana_cases.seed(entrana_case(case))
    returning = first == 'sarim-return'
    assert f['start'] in ((SHORE, BIRD, DECK, PORT, entrana_cases.DECK) if returning else (SHORE, BIRD))
    cfg = make_seed(case['values']['gang'])
    cfg['varps'][188] = 1
    cfg['skills']['Prayer'] = 99
    cfg['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    if not f.get('missingGloves'):
        cfg['equipment'] = [dict(id=1580, count=1, slot=9)]
    bag = [1583] if returning else []
    if f.get('deaths'):
        # Unskulled deaths retain three lobsters, all worth more than either
        # quest item. A skull removes that protection on each requested life.
        bag += [379] * 8
        if f['banked']:
            cfg['bank'] = [dict(id=f['bankItem'], count=f['deaths'])]
    elif f.get('protected'):
        bag += [2149] * (28 - len(bag))
    else:
        bag += [379] * 8 + [2149, 1584]
        if 'slots' in f:
            cfg['inventory'].append(dict(id=995, count=12))
            bag += [1511] * (27 - len(bag) - f['slots'])
    cfg['inventory'].extend(dict(id=item, count=1) for item in bag)
    assert len(cfg['inventory']) <= 28
    if 'slots' in f:
        assert len(cfg['inventory']) == 28 - f['slots']
    return cfg


def build(suite):
    """Replace these four plans without changing the other cohorts' case order."""
    stages = suite['dependencyScopes']['stages']
    helpers = ['feather-engine.ts', 'feather-faults.ts', 'feather_cases.py',
               'feather_probes.py', 'heroes_feather.py']
    for name in helpers:
        if name not in suite['adapterFiles']:
            suite['adapterFiles'].append(name)
    for stage in ['fire-feather', 'sarim-return']:
        stages[stage] = sorted(set(stages['entrana'] + helpers))
    for name in ['fire-feather', 'sarim-return', 'quest-credit']:
        path = 'control/tasks/quests/heroes-quest/' + name + '.ts'
        if path not in suite['checksumFiles']:
            suite['checksumFiles'].append(path)
    items = suite['itemFallbacks']
    insert = next(i for i, item in enumerate(items) if item['cohort'] == 'fire-feather' and item['itemId'] == 1583)
    items[:] = [item for item in items if not (item['cohort'] in COHORTS and item['itemId'] == 1583)]
    for index, key in enumerate(COHORTS):
        cohort = suite['cohorts'][key]
        steps = cohort['steps']
        assert steps == STEPS[index]
        pair = len(steps) == 2
        inward = steps[0] == 'entrana'
        bird = 'fire-feather' in steps
        returning = 'sarim-return' in steps
        entry = WEST if inward else BIRD if bird else SHORE
        handoffs = ['handoff-1', 'handoff-2'] if pair else ['handoff-1']
        cases = cohort['cases'] = []
        sources = []

        def add(name, *scenarios, start=None, gang='phoenix', reason=None, **fields):
            row = dict(id=name, outcome='pass', dimensions={'gang': [gang]}, scenarios=list(scenarios),
                       fixture=dict(group='feather', start=(start or entry)[:], **fields),
                       checks=handoffs[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(outcome='block', reason=reason, checks=['blocked'])
            cases.append(row)
            return row

        def supply(row, source, requires, fault):
            row['fixture']['source'] = source
            row['checks'].extend(['source-' + source, 'required-items'])
            sources.append(dict(id=source, case=row['id'], requires=requires, fault=fault))

        add('clean')
        if bird:
            supply(add('i1583-fire-bird', 'I02', 'T01', fault='bird-absent'), 'fire-bird',
                   'Wear 1580, obtain credit for NPC 139 and collect one fire feather.',
                   'No stored feather. Wait for the missing fire bird to respawn.')
            supply(add('i1583-replace-feather', 'I02', fault='replace-feather', gang='black-arm'), 'replace-feather',
                   'Collect one credited drop with gloves equipped.',
                   'Lose that feather and let the first replacement drop expire. Verify the next pickup.')
            add('bird-zero', 'A01', fault='bird-zero')
            add('bird-rejected', 'A01', fault='bird-rejected', gang='black-arm')
            add('bird-walk', 'N01', 'N02', start=WEST if inward else SHORE, fault='bird-walk')
            add('bird-stale', 'R02', fault='bird-stale', gang='black-arm')
            if inward:
                add('entry-dialog', 'D01', fault='entry-dialog')
                add('entry-armour', 'Q01', gang='black-arm', restricted='worn')
            else:
                add('bird-from-shore', 'Q01', start=SHORE, gang='black-arm')
            if not pair:
                add('bird-restart', 'R01', fault='bird-restart')
                add('bird-no-gloves', 'Q01', missingGloves=True, reason='Missing equipped ice gloves on Entrana.')
                add('bird-protected', 'I01', slots=0, protected=True, reason='Need one free slot for the fire feather.')

        if returning:
            add('return-zero', 'A01', fault='return-zero')
            add('return-rejected', 'A01', fault='return-rejected', gang='black-arm')
            add('return-target', 'T01', start=BIRD, fault='return-target')
            add('return-dialog', 'D01', fault='return-dialog', gang='black-arm')
            add('return-plank', 'N01', 'N02', fault='return-plank')
            add('return-stale', 'R02', fault='return-stale', gang='black-arm')
            if not pair:
                add('return-restart', 'R01', fault='return-restart')
                add('return-from-bird', 'Q01', start=BIRD)
                add('return-deck', 'Q01', start=DECK, gang='black-arm')
                add('return-shore', 'Q01', start=PORT)
                add('return-inbound-deck', 'Q01', start=entrana_cases.DECK,
                    reason='Unexpected location for the Port Sarim return.')
                add('return-protected', 'I01', slots=0, protected=True)
                supply(add('i1583-held', 'I02'), 'held', 'Carry one fire feather on Entrana.',
                       'No spare in the bank. Keep the original feather through both crossings.')

        for slots in (0, 1, 2):
            # Landing with no room is a direct bird block. The inbound pair
            # can still bank on the mainland. Returning requires no spare slot.
            if slots == 0 and steps[0] == 'fire-feather' and pair:
                continue
            reason = 'Need one free slot for the fire feather.' if not slots and key == 'fire-feather' else None
            add('feather-room-' + str(slots), 'I01', slots=slots, reason=reason, gang='black-arm')

        for loss in losses():
            f = loss['fixture']
            if pair and (f['skull'] or f['banked']):
                continue
            # On the return leg a banked feather ends the voyage on the mainland.
            # For repeated deaths, stock gloves instead and recover the bird each time.
            bank_feather = not bird and f['banked'] and not f['skull']
            stock = (1583 if bank_feather else 1580) if f['banked'] else None
            mode = 'bird-death' if bird else 'return-death'
            name = loss['id'].replace('ice-death', mode)
            row = add(name, 'C01', 'I02', gang=loss['dimensions']['gang'][0], fault=mode,
                      deaths=f['deaths'], skull=f['skull'], banked=f['banked'], bankItem=stock)
            if bank_feather:
                supply(row, 'bank', 'One banked fire feather after a death at the return monk.',
                       'Lose the carried feather. Withdraw one replacement and reach Port Sarim on the mainland.')
        if not bird:
            supply(add('i1583-return-loss', 'I02', fault='return-loss', gang='black-arm'), 'fire-bird',
                   'Wear 1580 on Entrana with a free slot after losing the feather.',
                   'Lose the feather before talking to monk 658. No banked spare. Fight the bird again.')

        items.insert(insert + index, dict(cohort=key, itemId=1583, count=1, item='Fire feather',
            resolver=BIRD_SCRIPT if bird else RETURN_SCRIPT,
            limits='J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.',
            handoff=('Retain 1583 at Port Sarim and verify J1 after reload.' if returning else
                     'Confirm one feather, the journal possession line and J1 after reload.'),
            sources=sources))

        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['S01'] = dict(inapplicable='The fire bird and ship passage have no production cycle.')
        if not pair and bird:
            coverage['D01'] = dict(inapplicable='The bird encounter and pickup have no dialogue choices.')
        if pair:
            coverage['R01'] = dict(inapplicable='Both handoffs require one invocation. Exercise restarts in the solo stages.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

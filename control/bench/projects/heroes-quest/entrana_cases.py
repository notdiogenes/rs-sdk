"""Entrana at J1 after either the Ice Queen or an already-owned pair of gloves."""
from copy import deepcopy
import json
from pathlib import Path

from heroes_seeds import make_seed
from ice_death import cases as losses

COHORTS = ('entrana', 'ice-gloves--entrana', 'ice-kit--entrana')
STEPS = tuple(key.split('--') for key in COHORTS)
KIT_START = [2904, 3510, 0]
WEST, CAVERN = [2837, 3518, 0], [2866, 9954, 0]
DECK, SHORE = [2834, 3331, 1], [2834, 3335, 0]
ICE_KIT = 'control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit'
KIT = 'control/tasks/quests/heroes-quest/entrana-kit.ts#prepareEntranaKit'
QUEEN = 'control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves'
MAINLAND = 'Entrana preparation requires a mainland bank.'


def glove_case(case):
    """Reuse the actual cavern seed. Crossing faults start after the west return."""
    f = case['fixture']
    assert case['steps'] == STEPS[1] and f['group'] == 'entrana' and f['start'] == CAVERN
    fixture = dict(group='gloves', start=CAVERN[:])
    if 'slots' in f:
        fixture['slots'] = f['slots']
    return dict(id=case['id'], steps=['ice-gloves'], values=case['values'].copy(), seed=case['seed'],
                outcome='pass', fixture=fixture, checks=['handoff-1'], reloadChecks=['saved-checkpoint'],
                scenarios=['I01'] if 'slots' in f else [])


def seed(case):
    f = case['fixture']
    assert case['steps'] in STEPS and f['group'] == 'entrana'
    if case['steps'] == STEPS[1]:
        from ice_gloves import seed as queen_seed
        data = queen_seed(glove_case(case))
        if f.get('deaths'):
            # Lose the travel kit, without also losing unrelated quest objectives.
            data['inventory'] = [r for r in data['inventory'] if r['id'] not in (2149, 1584)]
        return data

    from_kit = case['steps'] == STEPS[2]
    assert f['start'] in ((KIT_START,) if from_kit else (WEST, DECK, SHORE))
    data = make_seed(case['values']['gang'])
    data['varps'][188] = 1
    data['position'] = dict(zip(('x', 'z', 'level'), f['start']))
    data['skills']['Prayer'] = 99
    # Worn gloves leave exactly the requested number of backpack slots free.
    if f.get('worn'):
        data['equipment'].append(dict(id=1580, count=1, slot=9))
    elif f.get('source') == 'bank':
        data['bank'].append(dict(id=1580, count=1))
    else:
        data['inventory'].append(dict(id=1580, count=1))

    if f.get('deaths'):
        # A mainland death can lose the gloves. No banked tool or meals on this
        # route, so an empty bank requires an actual rebuild after respawning.
        bag = [379] * 8
        if f['banked']:
            data['bank'].append(dict(id=1580, count=f['deaths']))
    elif from_kit and 'supplyTarget' in case:
        # Mirror the three existing glove-only ice-kit saves at the guild.
        # These short routes need no pickaxe, meal reserve or mountain visit.
        data['skills']['Prayer'] = 43
        bag = [2149]
    elif f.get('protected'):
        bag = [2149] * 28
    elif f['start'] in (DECK, SHORE):
        bag = [1265] if f.get('restricted') else []
        if 'slots' in f:
            bag = [1511] * (28 - f['slots'])
    elif 'slots' in f:
        data['inventory'].append(dict(id=995, count=12))
        bag = [2149, 1584] + [1511] * (25 - f['slots'])
    else:
        bag = [379] * 8 + [2149, 1584]
        if f.get('restricted') == 'worn':
            data['equipment'].extend(dict(id=item, count=1, slot=slot) for slot, item in
                                     ((0, 1165), (3, 1265), (4, 1125), (7, 1077)))
        else:
            bag.append(1265)
            if f.get('restricted') == 'pack':
                bag.extend([1165, 1125, 1077])
    data['inventory'].extend(dict(id=item, count=1) for item in bag)
    assert len(data['inventory']) <= 28
    if 'slots' in f:
        assert len(data['inventory']) == 28 - f['slots']
    return data


def build(suite):
    """Replace only the Entrana cohorts and their glove source rows."""
    items = suite['itemFallbacks']
    items[:] = [row for row in items if not (row['cohort'] in COHORTS and row['itemId'] == 1580)]
    insert = next(i for i, row in enumerate(items) if row['cohort'] == 'fire-feather')
    for index, key in enumerate(COHORTS):
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == STEPS[index]
        pair = len(cohort['steps']) == 2
        queen = cohort['steps'][0] == 'ice-gloves'
        from_kit = cohort['steps'][0] == 'ice-kit'
        entry = CAVERN if queen else KIT_START if from_kit else WEST
        cases = cohort['cases'] = []
        checks = ['handoff-1', 'handoff-2'] if pair else ['handoff-1']
        sources = []

        def add(name, *scenarios, start=None, gang='phoenix', reason=None, **fields):
            origin = start or entry
            if from_kit:
                fields['source'] = 'worn' if fields.get('worn') else 'pack'
            row = dict(id=name, outcome='pass', dimensions={'gang': [gang]}, scenarios=list(scenarios),
                       fixture=dict(group='entrana', start=origin[:], **fields),
                       checks=checks[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(outcome='block', reason=reason, checks=['blocked'])
            cases.append(row)
            return row

        def supply(row, name, requires, fault):
            row['fixture']['source'] = name
            row['checks'].extend(['source-' + name, 'required-items'])
            sources.append(dict(id=name, case=row['id'], requires=requires, fault=fault))

        add('clean')
        add('plank-zero', 'N01', 'N02', fault='plank', gang='black-arm')
        add('monk-zero', 'A01', fault='zero')
        add('monk-rejected', 'A01', fault='rejected', gang='black-arm')
        add('monk-hidden', 'T01', fault='target')
        add('monk-choice', 'D01', fault='dialog', gang='black-arm')
        add('crossing-stale', 'R02', fault='stale')
        for slots in (0, 1, 2):
            add('entrana-room-' + str(slots), 'I01', slots=slots, gang='black-arm',
                **({} if queen else {'worn': True}))

        if queen:
            supply(add('i1580-queen', 'I02', 'Q01'), 'queen',
                   'Enter the Queen cavern with a pickaxe, eight meals and no gloves or feather.',
                   'No banked pair. Carry the credited Queen drop across the slide and through the monk search.')
        else:
            supply(add('i1580-worn', 'I02', worn=True), 'worn',
                   'Wear one pair in slot 9.', 'No spare gloves in the pack or bank.')
            supply(add('i1580-pack', 'I02', gang='black-arm'), 'pack',
                   'Carry one pair.', 'Empty hands and no banked pair. Equip the carried gloves.')
            supply(add('i1580-bank', 'I02', gang='black-arm' if from_kit else 'phoenix'), 'bank',
                   'Store one pair in the bank.', 'No worn or carried pair. Withdraw and equip one.')
            add('entrana-armour-pack', 'Q01', restricted='pack')
            add('entrana-armour-worn', 'Q01', restricted='worn', gang='black-arm')
        if not pair:
            add('entrana-deck', 'Q01', start=DECK, worn=True)
            add('entrana-shore', 'Q01', start=SHORE, gang='black-arm', worn=True)
            add('entrana-restart', 'R01', fault='restart')
            add('entrana-protected', 'I01', slots=0, protected=True, worn=True,
                reason='No safe item to bank for the fire feather.')
            add('entrana-deck-restricted', 'Q01', start=DECK, worn=True, restricted='pack', reason=MAINLAND)
            add('entrana-shore-full', 'Q01', 'I01', start=SHORE, worn=True, slots=0, reason=MAINLAND)

        for loss in losses():
            f = loss['fixture']
            if pair and (f['banked'] or f['skull']):
                continue
            name = loss['id'].replace('ice-death-', 'entrana-death-')
            row = add(name, 'C01', 'I02', gang=loss['dimensions']['gang'][0], fault='death',
                      deaths=f['deaths'], skull=f['skull'], banked=f['banked'], worn=f['worn'])
            if not pair and f['skull'] and not f['banked']:
                supply(row, 'queen-again',
                       'Lose the equipped pair during the monk conversation and respawn at J1.',
                       'No banked gloves or combat kit. Rebuild, defeat the Queen and verify a fresh pair.')

        items.insert(insert + index, dict(cohort=key, itemId=1580, count=1, item='Ice gloves',
            resolver=QUEEN if queen else ICE_KIT if from_kit else KIT,
            limits='One pair required. Recover a lost pair through the Ice Queen when the bank has none.',
            handoff='Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.',
            sources=sources))

        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['S01'] = dict(inapplicable='The monk voyage and plank crossing have no production cycle.')
        if pair:
            coverage['R01'] = dict(inapplicable='The pair requires one invocation. Restart on deck in the solo stage.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

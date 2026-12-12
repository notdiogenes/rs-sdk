"""Rebuild the two Ice Queen cohorts without changing other stages' seeds."""
from copy import deepcopy
import json
from pathlib import Path

from ice_death import cases as losses

COHORTS = ('ice-gloves', 'ice-lair--ice-gloves')
CONTROLLER = 'control/tasks/quests/heroes-quest-gloves.ts'
CAVERN, EAST = [2866, 9954, 0], [2840, 3516, 0]


def build(suite):
    for key, files in (
        ('checksumFiles', (CONTROLLER,)),
        ('adapterFiles', ('ice_gloves_cases.py', 'ice_gloves.py', 'gloves-engine.ts', 'gloves-faults.ts')),
    ):
        for name in files:
            if name not in suite[key]:
                suite[key].append(name)

    items = suite['itemFallbacks']
    insert = next(i for i, item in enumerate(items) if item['cohort'] == COHORTS[0] and item['itemId'] == 1580)
    items[:] = [item for item in items if not (item['cohort'] in COHORTS and item['itemId'] == 1580)]
    for index, key in enumerate(COHORTS):
        cohort = suite['cohorts'][key]
        cases = cohort['cases'] = []
        handoffs = ['handoff-1', 'handoff-2'] if index else ['handoff-1']
        entry = EAST if index else CAVERN

        def add(name, *scenarios, gang='phoenix', reason=None, **fields):
            row = dict(id=name, outcome='pass', dimensions={'gang': [gang]},
                       fixture=dict(group='gloves', start=entry[:], **fields), scenarios=list(scenarios),
                       checks=handoffs[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(outcome='block', reason=reason, checks=['blocked'])
            cases.append(row)
            return row

        add('clean')
        add('queen-minimum-prayer', 'Q01', prayer=43, gang='black-arm')
        add('queen-mixed-meals', 'Q01', mixed=True)
        add('queen-return-zero', 'N01', 'N02', fault='ladder', gang='black-arm')
        add('queen-attack-zero', 'A01', fault='zero')
        add('queen-attack-rejected', 'A01', fault='rejected', gang='black-arm')
        add('queen-stale-return', 'R02', fault='stale')
        for slots in (0, 1, 2):
            add('queen-room-' + str(slots), 'I01', slots=slots, gang='black-arm')
        if not index:
            add('queen-restart', 'R01', fault='restart')
            add('queen-untrained', 'Q01', prayer=42, reason='Need Mining 50 and Prayer 43')
            add('queen-no-exit', 'Q01', noPick=True, reason='No reachable pickaxe or usable teleport')
            add('queen-protected', 'I01', slots=0, protected=True, reason='carried quest items fill the backpack')

        sources = []
        for source, mode, gang, requires, fault in (
            ('queen', 'rival', 'phoenix', 'Defeat 795 with a free slot and no gloves available.',
             'A second client defeats the first Queen and claims its private drop. Wait for the Queen to respawn and win the next pair.'),
            ('queen-again', 'loss', 'black-arm', 'Collect the first pair from 795 and start the return route.',
             'Drop that pair at the first return ladder. No stored pair. Defeat 795 again and take the new drop.'),
        ):
            row = add('i1580-' + source, 'I02', *(['T01'] if mode == 'rival' else []),
                      fault=mode, source=source, gang=gang)
            row['checks'].extend(['source-' + source, 'required-items'])
            sources.append(dict(id=source, requires=requires, fault=fault, case=row['id']))
        items.insert(insert+index, dict(cohort=key, itemId=1580, count=1, item='Ice gloves',
            resolver=CONTROLLER+'#continueHeroesIceGloves',
            limits='No gloves or feather in inventory, equipment or bank. Pair each pickup to its own credited Queen.',
            handoff='Retain one pair through all five return ladders, west crossing, journal read and reload at J1.',
            sources=sources))

        for row in losses():
            row['id'] = row['id'].replace('ice-death-', 'queen-death-')
            row['fixture'].update(group='gloves', fault='death', start=entry[:])
            row['checks'] = handoffs[:]
            cases.append(row)
        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['D01'] = dict(inapplicable='The Queen encounter and return route have no dialogue choices.')
        coverage['S01'] = dict(inapplicable='The Queen encounter has no production cycle.')
        if index:
            coverage['R01'] = dict(inapplicable='The pair requires one invocation. Test interruption during the solo fight.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

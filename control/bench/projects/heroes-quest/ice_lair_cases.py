"""Generate standalone and adjacent J1 ladder fixtures in the Heroes manifest."""
from copy import deepcopy
import json
from pathlib import Path

from ice_death import cases as losses


COHORTS = ('ice-lair', 'rockslide--ice-lair')
EAST, WEST = (2840, 3516, 0), (2837, 3517, 0)
# Ladders offset the player's tile. Stand on the east face of each object.
LANDINGS = ((2849, 9913), (2825, 3507), (2828, 9910), (2858, 3517), (2860, 9919))
BRANCHES = ((2846, 9916), (2849, 9919), (2824, 9913))


def build(suite):
    for key, files in (
        ('checksumFiles', ('control/tasks/quests/heroes-quest/ice-lair.ts', 'sdk/navgrid/travel-capabilities.ts', 'sdk/types.ts')),
        ('adapterFiles', ('ice_lair_cases.py', 'ice_lair.py', 'lair-faults.ts')),
    ):
        for name in files:
            if name not in suite[key]:
                suite[key].append(name)

    # rockslide_cases rebuilds its two source rows at the end of the list.
    # Keep both generators stable when either is run on the resulting manifest.
    items = [row for row in suite['itemFallbacks'] if row['cohort'] not in COHORTS]
    insert = next((i for i, row in enumerate(items) if row['cohort'] == 'rockslide'), len(items))
    declarations = []
    for key in COHORTS:
        pair = key == 'rockslide--ice-lair'
        start = WEST if pair else EAST
        handoffs = ['handoff-1', 'handoff-2'] if pair else ['handoff-1']
        cohort = suite['cohorts'][key]
        cases = cohort['cases'] = []
        sources = []

        def add(name, *scenarios, pick=1265, origin=start, gang='phoenix', reason=None, **fields):
            fixture = dict(group='lair', pick=pick, start=list(origin), **fields)
            row = dict(id=name, outcome='pass', dimensions=dict(gang=[gang]), fixture=fixture,
                       scenarios=list(scenarios), checks=handoffs[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(reason=reason, outcome='block', checks=['blocked'])
            cases.append(row)
            return row

        def tool(source, requires, fault, *scenarios, origin=start, gang='phoenix'):
            name = 'lair-' + source
            case = add(name, 'I02', *scenarios, pick=1275, source=source, origin=origin, gang=gang)
            case['checks'].extend(['source-' + source, 'required-items'])
            sources.append(dict(id=source, case=name, requires=requires, fault=fault))

        add('clean')
        tool('pack', 'One rune pickaxe in inventory.', 'No worn or banked pickaxe.', 'Q01')
        tool('worn', 'One rune pickaxe in slot 3.', 'No carried or banked pickaxe.', gang='black-arm')
        tool('bank', 'One banked rune pickaxe west of the slide.', 'No carried or worn pickaxe.', origin=WEST)
        if not pair:
            tool('ground', 'Drop a rune pickaxe east of the slide before starting the controller.',
                 'No held, worn or banked pickaxe. Recover the dropped tool.')
            tool('teleport-bank', 'One banked rune pickaxe and one Falador teleport with Magic 70, '
                 'one water rune (555), three air runes (556) and one law rune (563).',
                 'Start underground without a held, worn or reachable pickaxe. Escape and withdraw the tool.',
                 origin=(*LANDINGS[2], 0))
        add('ladder-hidden', 'T01', fault='hidden')
        add('ladder-stale', 'R02', fault='stale', gang='black-arm')
        add('ladder-no-effect', 'A01', 'N02', fault='zero')
        add('ladder-rejected', 'A01', fault='rejected', gang='black-arm')
        add('late-ladder', 'Q01', fault='late')
        add('lair-approach', 'N01', 'N02', fault='movement')
        for slots in (0, 1, 2):
            add('lair-room-' + str(slots), 'I01', slots=slots, gang='black-arm')
        if not pair:
            for x, z in LANDINGS:
                add(f'saved-{x}-{z}', 'N01', 'Q01', origin=(x, z, 0))
            for x, z in BRANCHES:
                add(f'saved-{x}-{z}', 'N01', origin=(x, z, 0), gang='black-arm')
            add('room-zero-underground', 'I01', 'N01', slots=0, origin=(*LANDINGS[2], 0))
            add('restart-on-landing', 'R01', fault='restart')
            add('lair-mining-49', 'Q01', fault='low', reason='Need Mining 50 and Prayer 43')
            add('lair-prayer-42', 'Q01', fault='prayer', reason='Need Mining 50 and Prayer 43')
            add('lair-protected', 'I01', slots=0, fault='protected', origin=WEST,
                reason='carried quest items fill the backpack')
            add('lair-no-exit', 'I02', pick=None, fault='no-pick',
                reason='No reachable pickaxe or usable teleport')
        for row in losses():
            row['id'] = row['id'].replace('ice-death-', 'lair-death-')
            row['fixture']['start'] = list(start)
            row['checks'] = handoffs[:]
            cases.append(row)

        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['D01'] = dict(inapplicable='Mining the slide and climbing the ladders have no dialogue choices.')
        coverage['S01'] = dict(inapplicable='The ice lair traversal has no production cycle.')
        if pair:
            coverage['R01'] = dict(inapplicable='The pair requires one invocation. Test a stopped ladder landing in ice-lair.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'

        declarations.append(dict(cohort=key, itemId=1275, item='Rune pickaxe', count=1,
            resolver='control/tasks/quests/heroes-quest/ice-lair.ts#continueHeroesIceLair',
            limits='Owned tools on entry and recovery inside the mountain. The ice-kit cohort covers acquisition before crossing.',
            handoff='Retain the pickaxe and eight meals at (2866,9954) on plane 0 at J1 and on reload.',
            sources=sources))
    items[insert:insert] = declarations
    suite['itemFallbacks'] = items
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

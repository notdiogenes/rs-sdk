"""Construct the two slide cohorts without changing the ice-kit fixtures."""
from copy import deepcopy
from ice_death import cases as losses


def build(suite):
    keys = ('rockslide', 'ice-kit--rockslide')
    suite['itemFallbacks'] = [row for row in suite['itemFallbacks'] if row['cohort'] not in keys]
    for key in keys:
        pair = key != 'rockslide'
        cohort = suite['cohorts'][key]
        checks = ['handoff-1', 'handoff-2'] if pair else ['handoff-1']
        cases = cohort['cases'] = []
        sources = []

        def add(name, pick, *scenarios, fault=None, source=None, slots=None, reason=None, gang='phoenix'):
            f = dict(group='slide', pick=pick)
            if fault:
                f['fault'] = fault
            if slots is not None:
                f['slots'] = slots
            row = dict(id=name, outcome='pass', dimensions=dict(gang=[gang]), fixture=f,
                       scenarios=list(scenarios), checks=checks[:], reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(reason=reason, outcome='block', checks=['blocked'])
            if source:
                f['source'] = source
                row['checks'] += ['source-' + source, 'required-items']
                sources.append(dict(id=source, case=name,
                    requires='One rune pickaxe in ' + source + '. Retain it across the slide.',
                    fault='No other tool. Leave higher priority locations empty.'))
            cases.append(row)

        add('clean', 1265)
        add('mine-pack', 1275, 'I02', 'Q01', source='pack')
        add('mine-worn', 1275, 'I02', source='worn', gang='black-arm')
        add('mine-bank', 1275, 'I02', source='bank')
        add('slide-hidden', 1267, 'T01', fault='hidden')
        add('slide-stale', 1269, 'R02', fault='stale', gang='black-arm')
        add('mine-no-effect', 1273, 'A01', 'N02', fault='zero')
        add('mine-rejected', 1271, 'A01', fault='rejected', gang='black-arm')
        add('late-mine', 1265, 'Q01', fault='late')
        for slots in (0, 1, 2):
            add('slide-room-' + str(slots), 1265, 'I01', slots=slots, gang='black-arm')
        if pair:
            add('slide-approach', 1265, 'N01', 'N02', fault='movement')
            add('slide-guild-menu', 1265, 'D01', fault='dialog')
        else:
            add('saved-east', 1265, 'N01', fault='east', gang='black-arm')
            add('restart-on-landing', 1265, 'R01', fault='restart')
            add('slide-mining-49', 1265, 'Q01', fault='low', reason='50 current Mining')
            add('slide-protected', 1265, 'I01', fault='protected', slots=0, reason='carried quest items fill the backpack')
        for row in losses():
            row['id'] = row['id'].replace('ice-death-', 'slide-death-')
            row['checks'] = checks[:]
            cases.append(row)

        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
        coverage['S01'] = dict(inapplicable='The rockslide crossing has no production cycle.')
        if pair:
            coverage['R01'] = dict(inapplicable='A pair needs one controller invocation. Exercise restart on landing in rockslide.')
        else:
            coverage['D01'] = dict(inapplicable='Mine has no dialogue choice. Exercise the inherited guild menu in ice-kit--rockslide.')
        suite['itemFallbacks'].append(dict(cohort=key, itemId=1275, item='Rune pickaxe', count=1,
            resolver='control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit',
            limits='Owned tool recovery at the crossing. The ice-kit cohort separately gates acquisition and replacements.',
            handoff='Retain the same pickaxe at (2840,3516) P0 on J1 and reload.', sources=sources))
    return suite

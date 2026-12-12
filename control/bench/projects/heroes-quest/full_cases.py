"""Two eligible accounts, no Heroes' Quest progress, and ordinary supplies."""
from heroes_seeds import make_seed
from suite import require


STEPS = ['completion']
OTHER = {'phoenix': 'black-arm', 'black-arm': 'phoenix'}
GUILD = [2904, 3510, 0]


def seed(case, *, peer=False):
    role = case['values']['gang']
    require(case['steps'] == STEPS and case['outcome'] == 'pass' and
            case['fixture'] == dict(group='full', peerStep='completion', start=GUILD) and
            (case['id'], role, case['scenarios']) in (
                ('clean', 'phoenix', []), ('other-gang', 'black-arm', ['Q01'])),
            'Expected two untouched accounts for Heroes’ Quest')
    cfg = make_seed(OTHER[role] if peer else role)
    cfg['skills'].update(Attack=99, Strength=99, Defence=99, Hitpoints=99, Prayer=99, Magic=99)
    # Do the mining, Queen, both voyages, Herblore, dungeon, fishing and
    # cooking. Neither account has a quest item in any container.
    pack = [(1265, 1), (255, 1), (227, 1), (307, 1), (313, 10), (995, 120)] + [(379, 1)] * 12
    bank = [(379, 24), (1540, 1)]
    if (OTHER[role] if peer else role) == 'phoenix':
        bank.extend([(556, 100), (558, 100)])
    else:
        bank.extend([(1165, 1), (1125, 1), (1077, 1)])
    cfg['inventory'] = [dict(id=i, count=n) for i, n in pack]
    cfg['bank'] = [dict(id=i, count=n) for i, n in bank]
    return cfg


def build(suite):
    """The local whole-route control is separate from each checkpoint's fault campaign."""
    cohort = suite['cohorts']['end-to-end']
    require(cohort['steps'] == STEPS, 'Expected the end-to-end completion boundary')
    require(not any(i['cohort'] == 'end-to-end' for i in suite['itemFallbacks']),
            'Implement declared whole-route supply cases before replacing this cohort')
    suite['dependencyScopes']['groups']['full'] = ['full_cases.py', 'heroes_full.py']
    helpers = {'full_cases.py', 'heroes_full.py', 'heroes_partner.py', 'heroes_reward.py'}
    suite['adapterFiles'].extend(sorted(helpers.difference(suite['adapterFiles'])))
    coverage = cohort['coverage']
    for code in ('H01', 'H02', 'V01', 'S01'):
        coverage[code] = dict(suite['cohorts']['reward']['coverage'][code])
    for code, probe in {
        'N01': 'navigation interruption', 'N02': 'route obstruction', 'T01': 'missing target',
        'I01': 'inventory boundary', 'I02': 'individual source', 'D01': 'dialogue change',
        'A01': 'dispatch failure', 'R01': 'mid-stage restart', 'R02': 'stale frame',
        'C01': 'death or partner disruption',
    }.items():
        coverage[code] = dict(inapplicable=f'Continuous two-account completion from J0. '
                              f'Exercise {probe} in the corresponding checkpoint and adjacent pair campaigns.')
    coverage['Q01'] = 'apply'
    cohort['cases'] = [
        dict(id=name, outcome='pass', dimensions=dict(gang=[role]), scenarios=scenarios,
             fixture=dict(group='full', peerStep='completion', start=GUILD[:]),
             checks=['handoff-1', 'both-trades', 'both-rewards', 'earned-reruns'],
             reloadChecks=['saved-checkpoint'])
        for name, role, scenarios in [('clean', 'phoenix', []), ('other-gang', 'black-arm', ['Q01'])]
    ]

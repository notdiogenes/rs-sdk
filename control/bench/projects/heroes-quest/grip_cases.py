"""Two real clients for the cupboard observation and the Phoenix window fight."""
from copy import deepcopy

COHORTS = ('cupboard', 'grip', 'side-room--grip')
STEPS = tuple(key.split('--') for key in COHORTS)
WINDOW = [2780, 3198, 0]
CUPBOARD = [2775, 3197, 0]


def fixture(key):
    if key == 'cupboard':
        return dict(group='grip', paired=True, stage=11, start=[2774,3192,0],
                    peerStep='cupboard', peerStage=4, peerStart=WINDOW[:])
    assert key in ('grip', 'side-room--grip')
    return dict(group='grip', paired=True, stage=4, start=WINDOW[:] if key == 'grip' else [2793,3188,0],
                peerStep='keyring', peerStage=11, peerStart=CUPBOARD[:])


def build(suite):
    stages = suite['dependencyScopes']['stages']
    files = {'grip_cases.py', 'heroes_grip.py', 'grip-faults.ts', 'stale.ts', 'black_arm_cases.py', 'black_arm_solo.py',
             'gang_cases.py', 'gang_solo.py', 'heroes_partner.py', 'ice_bench.py',
             'ice_dialog.py', 'ice_death.py', 'ice_lair.py', 'rockslide.py'}
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    for step in ('cupboard', 'grip'):
        stages[step] = sorted(files.union(stages.get(step, ())))
    for key in COHORTS:
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == key.split('--')
        coverage = cohort['coverage']
        for code in ('H01', 'H02', 'V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['I02'] = dict(inapplicable='The named partner supplies the key before the scene. '
                                'Phoenix prepares runes upstream. Black Arm collects the drop at keyring.')
        gang = 'black-arm' if key == 'cupboard' else 'phoenix'
        cases = cohort['cases'] = []

        def add(name, f, scenarios):
            cases.append(dict(id=name, fixture=f, dimensions=dict(gang=[gang]), outcome='pass',
                              scenarios=scenarios, checks=['handoff-' + str(i+1) for i in range(len(cohort['steps']))],
                              reloadChecks=['saved-checkpoint']))

        add('clean', fixture(key), [])
        step = cohort['steps'][-1]
        add('delayed-partner', fixture(key), ['C01'])
        add('quick-look-retry', dict(fixture(key), fault='choice', actor='cupboard' if key=='cupboard' else 'keyring'), ['D01'])
        for mode,code in (('target','T01'),('zero','A01'),('rejected','A01'),('stale','R02')):
            add(step+'-'+mode, dict(fixture(key), fault=mode, actor=step), [code])
        for free in (1,2):
            add('ring-room-'+str(free), dict(fixture(key), free=free), ['I01'])
        if key == 'cupboard':
            add('mansion-door', dict(fixture(key), start=[2774,3187,0], fault='door', actor=step), ['N01','N02'])
        else:
            add('phoenix-full', dict(fixture(key), free=1, full=True), ['I01'])
            if key == 'side-room--grip':
                add('side-door', dict(fixture(key), fault='door', actor=step), ['N01','N02'])
        covered = {code for row in cases for code in row['scenarios']}
        # Leave unimplemented fault probes visible and reject them before login.
        for code, value in coverage.items():
            if value is None or value == 'apply':
                coverage[code] = 'apply'
                # Keep Black Arm clutter recovery, protected-pack blocking,
                # and client reattachment pending alongside narrower probes.
                if code in covered and code not in ('I01','R02'):
                    continue
                add('pending-' + code.lower(), dict(group='gang-pending', probe=code), [code])
    return suite

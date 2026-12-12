"""The immediate Straven and Katrine exchanges into one earned reward."""
from copy import deepcopy

import black_arm_cases
import gang_cases
from suite import require


ROLES = {'straven': 'phoenix', 'katrine': 'black-arm'}
STEPS = tuple([leader, 'reward'] for leader in ROLES)


def entry(leader):
    return gang_cases.fixture(leader) if leader == 'straven' else black_arm_cases.fixture(leader)


def seed(case):
    steps, f = case['steps'], case['fixture']
    require(steps in STEPS and case['values']['gang'] == ROLES[steps[0]] and
            f['group'] == 'reward-pair' and case['outcome'] == 'pass', 'Wrong gang or handoff')
    leader = steps[0]
    origin = entry(leader)
    require(f['stage'] == origin['stage'] and f['start'] == origin['start'], 'Expected an actual leader exchange')
    first = dict(case, steps=[leader], fixture=origin)
    cfg = gang_cases.make_gang_seed(first) if leader == 'straven' else black_arm_cases.seed(first)
    if 'slots' in f:
        require(f['slots'] in (0, 1, 2), 'Unexpected backpack boundary')
        pack = cfg['inventory']
        pack.extend(dict(id=1511, count=1) for _ in range(28 - f['slots'] - len(pack)))
    return cfg


def build(suite):
    helpers = ['heroes_reward_pairs.py', 'reward_pairs.py']
    suite['adapterFiles'].extend(name for name in helpers if name not in suite['adapterFiles'])
    suite['dependencyScopes']['groups']['reward-pair'] = sorted(helpers + ['black_arm_cases.py', 'gang_cases.py'])
    for steps in STEPS:
        key = '--'.join(steps)
        leader = steps[0]
        cohort = suite['cohorts'][key]
        require(steps == cohort['steps'], 'Wrong leader edge')
        require(not any(item['cohort'] == key for item in suite['itemFallbacks']),
                'Add newly declared supply cases before rebuilding ' + key)
        cases = cohort['cases'] = []
        coverage = cohort['coverage'] = deepcopy(suite['cohorts']['reward']['coverage'])
        coverage['I02'] = dict(inapplicable='The leader exchanges the carried candlestick. Test replacement sources '
                               'in the individual leader and reward cohorts.')
        coverage['R01'] = dict(inapplicable='One invocation must cross both checkpoints. Interrupt the scroll '
                               'in the individual reward cohort and test post-credit death here.')

        def add(name, *codes, **kwargs):
            fixture = dict(entry(leader), group='reward-pair', **kwargs)
            cases.append(dict(id=name, outcome='pass', fixture=fixture, dimensions=dict(gang=[ROLES[leader]]),
                              scenarios=list(codes), checks=['handoff-1', 'handoff-2'],
                              reloadChecks=['saved-checkpoint']))

        add('clean')
        for free in (0, 1, 2):
            add(f'room-{free}', 'I01', 'Q01', slots=free)
        for mode, codes in [('approach', ('N01', 'N02')), ('zero', ('A01',)), ('rejected', ('A01',)),
                            ('target', ('T01',)), ('dialog', ('D01',)), ('stale', ('R02',))]:
            add(mode, *codes, fault=mode)
        add('death-after-credit', 'C01', fault='after', deaths=1, skull=False, banked=False)
    return suite

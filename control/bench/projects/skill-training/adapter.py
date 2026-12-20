"""Short level-boundary checks for #216. Controller selection is tested in Bun."""

from suite import require

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)
SEEDS = {
    # x, z, initial base level, backpack, bank
    'Prayer': (3185, 3436, 1, [], {532: 2}),
    'Herblore': (3185, 3436, 3, [91, 221], {}),
    'Magic': (3235, 3295, 1, [556, 558], {}),
    'Firemaking': (3225, 3237, 1, [590, 1511, 1511, 1511], {}),
    'Slayer': (3153, 9578, 1, [4155], {1305: 1, 1127: 1, 1079: 1, 1201: 1, 385: 30}),
}


def skill_for(case):
    skill = case['fixture']['skill']
    require(skill in SEEDS and case['steps'] == [skill.lower()] and not case['scenarios'],
            'Only the five isolated level checks have gameplay fixtures.')
    return skill


def seed_config(case):
    skill = skill_for(case)
    x, z, start, items, bank = SEEDS[skill]
    config = dict(position=dict(x=x, z=z, level=0), skills={**MELEE, skill: start},
                  inventory=[dict(id=i, count=20 if skill == 'Magic' else 1) for i in items],
                  bank=[dict(id=i, count=n) for i, n in bank.items()])
    if skill == 'Herblore':
        config['varps'] = {80: 4}
    if skill == 'Slayer':
        config['varps'] = {394: 2, 395: 55, 147: 6, 176: 10}
        config['skills']['Prayer'] = 99
    return config


def stat(state, skill):
    return next(s for s in state['skills'] if s['name'] == skill)


def exercise(game, case, initial):
    skill = skill_for(case)
    start = case['fixture'].get('start', SEEDS[skill][2])
    require(all(stat(initial, key)['baseLevel'] == 99 for key in MELEE)
            and initial['player']['hp'] == 99, 'Expected healthy maxed melee')
    require(stat(initial, skill)['baseLevel'] == start, 'Unexpected starting level')
    env = dict(RS_PLANNED='1', RS_ACTIVITY='train-' + skill.lower(), RS_ACTIVITY_SKILL=skill,
               RS_ACTIVITY_TRAINING_LEVEL=str(start + 1))
    worker = game.start_script('control/tasks/train-skill.ts', env=env)
    require(worker.wait() == 0, 'Trainer failed. See task.log')
    state = game.state()
    require(state['player']['lifeId'] == initial['player']['lifeId'], 'Unexpected change of life')
    after = stat(state, skill)
    require(after['baseLevel'] > start and after['experience'] > stat(initial, skill)['experience'],
            'Trainer ended before the required effect')
    if skill in ('Magic', 'Slayer'):
        # Logout is unavailable immediately following a hit.
        game.wait_for_state(lambda s: s['tick'] >= state['tick'] + 35 and not s['player']['combat']['inCombat'])
    return dict(outcome='pass', checks={'handoff-1': True}, before=stat(initial, skill), after=after,
                handoffs=[dict(step=skill.lower(), tick=state['tick'], evidence=after)])


def verify_reload(game, case, live, reloaded):
    skill = skill_for(case)
    observed = stat(reloaded, skill)
    expected = stat(live, skill)
    return {'saved-checkpoint': observed['baseLevel'] >= expected['baseLevel']
            and observed['experience'] >= expected['experience']}

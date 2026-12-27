"""The Tourist Trap. Verify the reward against the saved skill and journal."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

SCRIPT = 'control/tasks/quests/tourist-trap.ts'
JOURNAL = 7379
SKILLS = dict(Fletching=10, Smithing=20)


def prepare_game(game, case):
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    f = case['fixture']
    mode = f['mode']
    if mode == 'complete':
        pack = dt.items((995, 1 + case['seed'] % 500), *([385] * 27)) if f.get('full') else []
        return dt.fixture(3253, 3420, pack, dt.items((314, 20)), dict(SKILLS, Agility=77), {197: 30})
    if mode == 'irena':
        skills = dict(SKILLS, Agility=70 if f['stage'] == 28 else 1)
        return dt.fixture(3303 + case['seed'] % 2, 3113, dt.items(1823), [], skills, {197: f['stage']})
    if mode == 'empty':
        return dt.fixture(3303, 3119, [], [], SKILLS)
    require(mode == 'stocked', 'Unsupported Tourist Trap fixture')
    return dt.fixture(3303, 3119, dt.items((995, 2000), 1854, 1833, 1835, 1837, 1333, 2349,
                      2349, 2349, (314, 50), 2347, 1823, 1823, 1265, *([385] * 6)),
                      dt.items((2349, 15), (314, 150), (385, 20), (995, 3000)), dict(SKILLS, Thieving=53))


def exercise(game, case, initial):
    config = seed_config(case)
    f = case['fixture']
    if f['mode'] == 'complete':
        return terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 2)
    stage = f.get('stage', 0)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress' if stage else 'not-started', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 2)
    choices = [e['before']['tick'] for e in rows if e['name'] == 'clickDialogOption'
               and e.get('option', '').lower().rstrip('.') == 'agility']
    irena = [e['before']['tick'] for e in rows if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 835]
    required = 1 if stage == 28 else 2
    xp = lambda state: next(s['experience'] for s in state['skills'] if s['name'] == 'Agility')
    gained = xp(final) - xp(initial)
    require(len(choices) == required and irena and irena[-1] < choices[0] and
            choices == sorted(set(choices)) and gained == 116250 * required,
            'Expected only the outstanding Agility choices and exact reward XP')
    x, z, level = dt.tile(final)
    require(level == 0 and 3295 <= x <= 3311 and 3105 <= z <= 3116, 'Expected a safe Irena exit')
    proof = dict(irena=irena, choices=choices, agilityXp=gained, points=final['questPoints'], tile=dt.tile(final))
    return dict(outcome='pass', checks=dict(entry=dict(stage=stage, tick=initial['tick']), clock=terminal.clock(game),
                                            observed=proof),
                faults={'Q01': proof} if 'Q01' in case['scenarios'] else {},
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    if case['fixture']['mode'] == 'complete':
        return terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}

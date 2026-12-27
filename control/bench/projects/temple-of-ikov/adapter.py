"""Temple of Ikov. Keep the two endings and their item receipts distinct."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
from suite import require

SCRIPT = 'control/tasks/quests/temple-of-ikov.ts'
JOURNAL = 7378
SKILLS = dict(Thieving=42, Ranged=40, Prayer=43)


def prepare_game(game, case):
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    f = case['fixture']
    mode = f['mode']
    if mode == 'complete':
        pack = dt.items((995, 1 + case['seed'] % 500), *([385] * 27)) if f.get('full') else []
        return dt.fixture(3253, 3420, pack, dt.items(85), dict(SKILLS, Ranged=80, Fletching=75),
                          {26: f['stage'], 27: 1, 28: -1})
    if mode in ('staff', 'armadyl'):
        stage, item = (60, 84) if mode == 'staff' else (70, 87)
        bank = bool(f.get('bank'))
        x, z = (3253, 3420) if bank else (3175 + case['seed'] % 2, 3476)
        return dt.fixture(x, z, [] if bank else dt.items(item), dt.items(item) if bank else [],
                          SKILLS, {26: stage, 27: 1, 28: -1})
    if mode == 'empty':
        return dt.fixture(2574, 3320, [], [], dict(Thieving=42, Ranged=1), {28: -1})
    require(mode == 'stocked', 'Unsupported Temple of Ikov fixture')
    return dt.fixture(2574, 3320, dt.items(857, 33, 946, 385, 385, 385),
                      dt.items((225, 20), (385, 30), (995, 2000)), dict(SKILLS, Thieving=53), {28: -1})


def exercise(game, case, initial):
    config = seed_config(case)
    mode = case['fixture']['mode']
    if mode == 'complete':
        return terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 1)
    resume = mode in ('staff', 'armadyl')
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress' if resume else 'not-started', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1)
    held = dt.counts(final['inventory'] + final['equipment'])
    skill = lambda state, name: next(s['experience'] for s in state['skills'] if s['name'] == name)
    xp = {k: skill(final, k) - skill(initial, k) for k in ('Ranged', 'Fletching')}
    require(xp['Ranged'] >= 262500 and xp['Fletching'] >= 200000, 'Missing Ikov reward experience')
    if resume:
        require(xp == dict(Ranged=262500, Fletching=200000), 'Duplicate reward experience')
    x, z, level = dt.tile(final)
    require(level == 0 and 3173 <= x <= 3180 and 3473 <= z <= 3480, 'Expected the Lucien house exit')
    side = mode if resume else 'armadyl'
    if side == 'staff':
        choices = [e['before']['tick'] for e in rows if e['name'] == 'clickDialogOption'
                   and e.get('option', '').lower().startswith('yes! here it is')]
        require(len(choices) == 1 and held[84] == 0, 'Expected one staff delivery and no retained staff')
    else:
        attacks = [e for e in rows if e['name'] == 'ikov-attack' and e['id'] == 272 and e['attack']['success']]
        require(attacks and dt.counts(final['equipment'])[87] == 1, 'Expected the Guardian pendant and Lucien fight')
    proof = dict(side=side, xp=xp, tile=dt.tile(final), points=final['questPoints'])
    checks = dict(entry=dict(mode=mode, tick=initial['tick']), clock=terminal.clock(game), observed=proof)
    faults = {'Q01': proof} if 'Q01' in case['scenarios'] else {}
    if case['fixture'].get('bank'):
        item = 84 if side == 'staff' else 87
        restored = [e for e in rows if e['name'] == 'ikov-journal-item' and e['id'] == item]
        require(len(restored) == 1 and restored[0]['banked'] == 1 and restored[0]['restored']
                and restored[0]['held'] == 1, 'Expected exact banked item restoration')
        faults['I02'] = checks['source-bank'] = restored[0]
        checks['required-items'] = dict(id=item, count=restored[0]['held'])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    if case['fixture']['mode'] == 'complete':
        return terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}

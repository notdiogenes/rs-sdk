"""Temple of Ikov. Keep the two endings and their item receipts distinct."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
import dt_realtime_loss as native
from suite import require

SCRIPT = 'control/tasks/quests/temple-of-ikov.ts'
JOURNAL = 7378
SKILLS = dict(Thieving=42, Ranged=40, Prayer=43)


RESUME = {'staff': (60, 84), 'lucien': (60, 86), 'armadyl': (70, 87)}


def loss_plan(case):
    stage, item = RESUME[case['fixture']['mode']]
    return dict(varp=26, value=stage, item=item, walking=True, deaths=2)


def restored_tokens(game, rows, case, checks, faults):
    f = case['fixture']
    token = RESUME[f['mode']][1]
    stored = f['bank']
    source = 'bank' if stored else 'lucien' if token == 86 else 'guardian'
    require(not any(e['name'] == 'temple-of-ikov-fire-warrior' or
                    (e['name'] == 'ikov-winelda-landing' and (e['before'] or e['after'])) for e in rows),
            'Repeated already completed Warrior or root handoff')
    if stored:
        starts = [0]
    else:
        checks['resumed'] = faults['C01'] = native.verify(game, rows, loss_plan(case))
        starts = [i for i, e in enumerate(rows) if e['name'] == 'quest-resumed']
        require(len(starts) == 2, 'Missing second pendant recovery')
    copies = []
    for start, stop in zip(starts, starts[1:] + [len(rows)]):
        life = rows[start:stop]
        bank = [e for e in life if e['name'] == 'ikov-journal-item' and e['id'] == token]
        require(len(bank) == 1 and bank[0]['banked'] == int(stored) and bank[0]['restored'] == stored,
                'Expected exactly one storage check per resumed journal')
        npc_ids = {86: (273,), 87: (274, 275), 84: ()}[token]
        talks = [e['id'] for e in life if e['name'] == 'ikov-talk' and e['id'] in npc_ids and e['success']]
        require(len(talks) == int(not stored), 'Unexpected replacement dialogue count')
        owned = bank if stored else [e for e in life if e['name'] == 'ikov-pendant-received' and e['id'] == token]
        require(len(owned) == 1 and owned[0]['held'] == 1 and owned[0]['tick'] >= bank[0]['tick'],
                'Expected one journal item after storage check')
        copies.append(dict(check=bank[0], npc=talks, held=owned[0]['held'], tick=owned[0]['tick']))
    faults['I02'] = checks['source-' + source] = dict(tick=copies[-1]['tick'], receipts=copies)
    checks['required-items'] = dict(id=token, count=copies[-1]['held'], counts=[e['held'] for e in copies])


def prepare_game(game, case):
    if case["fixture"].get("loss"):
        return native.prepare_game(game, Path(__file__).with_name("engine-loss.mjs"), loss_plan(case))
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    f = case['fixture']
    mode = f['mode']
    if mode == 'complete':
        pack = dt.items((995, 1 + case['seed'] % 500), *([385] * 27)) if f.get('full') else []
        return dt.fixture(3253, 3420, pack, dt.items(85), dict(SKILLS, Ranged=80, Fletching=75),
                          {26: f['stage'], 27: 1, 28: -1})
    if mode in RESUME:
        stage, item = RESUME[mode]
        bank = bool(f.get('bank'))
        trip = f.get('loss') or bank
        x, z = (3253, 3420) if trip else (3175 + case['seed'] % 2, 3476)
        stored = dt.items(item, (385, 4)) if bank else dt.items((385, 12)) if trip else []
        return dt.fixture(x, z, [] if bank else dt.items(item), stored, SKILLS, {26: stage, 27: 1, 28: -1})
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
    resume = mode in RESUME
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress' if resume else 'not-started', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1)
    held = dt.counts(final['inventory'] + final['equipment'])
    skill = lambda state, name: next(s['experience'] for s in state['skills'] if s['name'] == name)
    xp = {k: skill(final, k) - skill(initial, k) for k in ('Ranged', 'Fletching')}
    require(xp['Ranged'] >= 262500 and xp['Fletching'] >= 200000, 'Missing Ikov reward experience')
    if resume:
        require(xp == dict(Ranged=262500, Fletching=200000), 'Duplicate reward experience')
    x, z, level = dt.tile(final)
    # Enclosed floor of m49_54, including the west edge reached during dialogue.
    require(level == 0 and 3172 <= x <= 3181 and 3474 <= z <= 3480, 'Expected the Lucien house exit')
    side = 'staff' if mode == 'staff' else 'armadyl'
    if side == 'staff':
        attempts = [e for e in rows if e['name'] == 'clickDialogOption'
                    and e.get('option', '').lower().startswith('yes! here it is')]
        # A stale option rejected before dispatch cannot consume the reward.
        stale = [e['before']['tick'] for e in attempts if e.get('outcome') == 'failed'
                 and e.get('resultPhase') == 'validation' and e.get('reason') == 'stale_dialog']
        choices = [e['before']['tick'] for e in attempts if e.get('outcome') == 'dispatched']
        require(len(choices) + len(stale) == len(attempts), 'Unexpected dialogue failure')
        require(len(choices) == 1 and held[84] == 0, 'Expected one staff delivery and no retained staff')
    else:
        attacks = [e for e in rows if e['name'] == 'ikov-attack' and e['id'] == 272 and e['attack']['success']]
        require(attacks and dt.counts(final['equipment'])[87] == 1, 'Expected the Guardian pendant and Lucien fight')
    proof = dict(side=side, xp=xp, tile=dt.tile(final), points=final['questPoints'])
    if side == 'staff':
        proof.update(choices=choices, stale=stale)
    checks = dict(entry=dict(mode=mode, tick=initial['tick']), clock=terminal.clock(game), observed=proof)
    faults = {'Q01': proof} if 'Q01' in case['scenarios'] else {}
    if 'I02' in case['scenarios']:
        restored_tokens(game, rows, case, checks, faults)
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    if case['fixture']['mode'] == 'complete':
        return terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}

"""The Tourist Trap. Verify the reward against the saved skill and journal."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal as terminal
import dt_realtime_loss as native
from suite import require

SCRIPT = 'control/tasks/quests/tourist-trap.ts'
JOURNAL = 7379
SKILLS = dict(Fletching=10, Smithing=20)


LOSS = dict(varp=197, value=27, item=1854, walking=True, deaths=2)


def replacement_passes(game, rows, case, checks, faults):
    loss = native.verify(game, rows, LOSS)
    checks['resumed'] = faults['C01'] = loss
    starts = [i for i, e in enumerate(rows) if e['name'] == 'quest-resumed']
    require(len(starts) == 2, 'Missing second pass recovery')
    stored = case['fixture']['bank']
    source = 'bank' if stored else 'shantay'
    copies = []
    for start, stop in zip(starts, starts[1:] + [len(rows)]):
        life = rows[start:stop]
        withdrawn = [i['carried'] for e in life if e['name'] == 'quest-bank-loadout'
                     and e['outcome'] == 'complete' for i in e.get('supplies', []) if i['id'] == 1854]
        bought = [e for e in life if e['name'] == 'supply-shop-purchase' and e['itemId'] == 1854]
        if stored:
            require(withdrawn == [1] and not bought, 'Expected exactly one pass withdrawn on each life')
            actions = [e for e in life if e['name'] == 'bankWithdraw' and e['outcome'] == 'dispatched']
            require(len(actions) == 1 and actions[0]['parameters']['amount'] == 1, 'Unexpected withdrawal')
            copies.append(dict(source=source, acquired=withdrawn[0], tick=actions[0]['before']['tick']))
        else:
            funding = [e['source'] for e in life if e['name'] == 'requirement-source-outcome'
                       and e.get('itemId') == 995 and e.get('acquired', 0) > 0 and e['source'] != 'bank']
            require(not withdrawn and funding and len(bought) == 1 and bought[0]['source'] == source
                    and bought[0]['before'] == 0 and bought[0]['requested'] == bought[0]['acquired'] == 1
                    and bought[0]['coinsSpent'] > 0, 'Expected a newly funded, single pass purchase')
            copies.append(dict(source=source, acquired=bought[0]['acquired'], funding=funding,
                               coinsSpent=bought[0]['coinsSpent'], tick=bought[0]['state']['tick']))
    faults['I02'] = checks['source-' + source] = dict(tick=copies[-1]['tick'], receipts=copies)
    checks['required-items'] = dict(id=1854, count=copies[-1]['acquired'], counts=[e['acquired'] for e in copies])


def prepare_game(game, case):
    if case["fixture"].get("loss"):
        return native.prepare_game(game, Path(__file__).with_name("engine-loss.mjs"), LOSS)
    return terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def seed_config(case):
    f = case['fixture']
    mode = f['mode']
    if mode == 'complete':
        pack = dt.items((995, 1 + case['seed'] % 500), *([385] * 27)) if f.get('full') else []
        return dt.fixture(3253, 3420, pack, dt.items((314, 20)), dict(SKILLS, Agility=77), {197: 30})
    if mode == 'pass':
        return dt.fixture(3253, 3420, dt.items(1854, 1823, 1823, 1265),
                          dt.items((1854, 2)) if f['bank'] else [], SKILLS, {197: 27})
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
    attempts = [e for e in rows if e['name'] == 'clickDialogOption'
                and e.get('option', '').lower().rstrip('.') == 'agility']
    # A stale option rejected before dispatch cannot consume the reward.
    stale = [e['before']['tick'] for e in attempts if e.get('outcome') == 'failed'
             and e.get('resultPhase') == 'validation' and e.get('reason') == 'stale_dialog']
    choices = [e['before']['tick'] for e in attempts if e.get('outcome') == 'dispatched']
    require(len(choices) + len(stale) == len(attempts), 'Unexpected dialogue failure')
    irena = [e['before']['tick'] for e in rows if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 835]
    required = 1 if stage == 28 else 2
    xp = lambda state: next(s['experience'] for s in state['skills'] if s['name'] == 'Agility')
    gained = xp(final) - xp(initial)
    require(len(choices) == required and irena and irena[-1] < choices[0] and
            choices == sorted(set(choices)) and gained == 116250 * required,
            'Expected only the outstanding Agility choices and exact reward XP')
    x, z, level = dt.tile(final)
    require(level == 0 and 3295 <= x <= 3311 and 3105 <= z <= 3116, 'Expected a safe Irena exit')
    proof = dict(irena=irena, choices=choices, stale=stale, agilityXp=gained, points=final['questPoints'], tile=dt.tile(final))
    checks = dict(entry=dict(stage=stage, tick=initial['tick']), clock=terminal.clock(game), observed=proof)
    faults = {'Q01': proof} if 'Q01' in case['scenarios'] else {}
    if f.get('loss'):
        replacement_passes(game, rows, case, checks, faults)
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=case['steps'][-1], tick=final['tick'], evidence=proof)])


def verify_reload(game, case, live, reloaded):
    if case['fixture']['mode'] == 'complete':
        return terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    return {'saved-checkpoint': dt.reload_check(live, reloaded, JOURNAL)}

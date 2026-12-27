"""Submit both documents, save, load and rerun on exactly that player."""
from hashlib import sha256
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[3]))
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL = 8438
MAP, COMBINATION, CLAWS = 3104, 3102, 3097
REWARD = {MAP: 0, COMBINATION: 0, CLAWS: 1}


def seed_config(case):
    bag = dt.items(MAP, COMBINATION)
    if case['fixture']['full']:
        bag += dt.items(*([333, 2309] * 10), (995, 3600), 2351, 309, (314, 40), 1905, 2028)
    return dt.fixture(2896, 3528, bag, dt.items((385, 3), (556, 7)),
                      varps={314: 70, 315: 8, 316: 0x03000193}, equipment=[dict(id=1101, count=1, slot=4)])


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def stores(case):
    cfg = seed_config(case)
    return (dt.counts(cfg['inventory'][2:] + dt.items(CLAWS)),
            dt.counts(cfg['equipment']), dt.counts(cfg['bank']))


def xp(state):
    return {s['name']: s['experience'] for s in state['skills']}


def checkpoint(game, case, live, reloaded):
    expected = stores(case)
    path = game.directory / 'checkpoint.sav'
    proof = dt.reload_check(live, reloaded, JOURNAL, REWARD)
    require(dt.saved(path) == expected, 'Saved inventory, equipment or bank changed')
    require(dt.counts(reloaded['inventory']) == expected[0] and dt.counts(reloaded['equipment']) == expected[1],
            'Reloaded stock differs from reward')
    return dict(**proof, bank=expected[2], tick=reloaded['tick'], attack=xp(reloaded)['Attack'],
                saveSha256=sha256(path.read_bytes()).hexdigest())


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, JOURNAL, 'in-progress', 0)
    require(len(initial['inventory']) == (28 if case['fixture']['full'] else 2), 'Wrong backpack capacity')
    live, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1, REWARD)
    require(not any(e['name'] in ('death-plateau-document', 'bankDeposit', 'bankWithdraw', 'dropItem') for e in rows),
            'Unnecessary replacement, storage or drop')
    expected = stores(case)
    require(dt.counts(live['inventory']) == expected[0] and dt.counts(live['equipment']) == expected[1]
            and len(live['inventory']) == len(initial['inventory']) - 1, 'Unexpected hand-in or reward items')
    x, z, plane = dt.tile(live)
    require(plane == 0 and abs(x - 2898) <= 6 and abs(z - 3529) <= 6, 'Unexpected reward tile')
    after = xp(initial)
    after['Attack'] += 75000  # stat_advance(attack, 30000), 25x bench rate, displayed in whole XP.
    require(xp(live) == after, 'Wrong Attack reward or unrelated XP')
    reward = dict(tick=live['tick'], tile=dt.tile(live), points=live['questPoints'],
                  attackBefore=xp(initial)['Attack'], attackAfter=after['Attack'],
                  inventory=dt.counts(live['inventory']), equipment=dt.counts(live['equipment']))
    # Keep both actual saves. LocalGame opens fresh logout and reload logs exclusively.
    loaded = game.reload()
    first = checkpoint(game, case, live, loaded)
    for name in ('checkpoint.sav', 'logout.log', 'reload-lite.log'):
        (game.directory / name).rename(game.directory / ('reward-' + name))
    env = {game.scope['env']: game.scope['stop']} if game.scope else None
    require(game.start_script(SCRIPT, env=env, log='repeat.log').wait() == 0, 'Saved-account rerun failed')
    rerun = dt.events(game, 'repeat.log')
    require([e['name'] for e in rerun if e['kind'] == 'phase'] == ['quest-journal-preflight']
            and not any(e['kind'] == 'action' for e in rerun), 'Gameplay during completed rerun')
    require(any(e['name'] == 'script-finish' and e.get('outcome') == 'complete' for e in rerun),
            'No completed rerun exit')
    markers = [json.loads(line.split('] ', 1)[1]) for line in (game.directory / 'repeat.log').read_text().splitlines()
               if line.startswith('[pickpocket-demo] {')]
    marker, = [m for m in markers if m.get('stage') == 'quest-already-complete' and m.get('quest') == 'Death Plateau']
    final = game.wait_for_state(lambda s: s['tick'] > loaded['tick'])
    repeat = dt.reload_check(loaded, final, JOURNAL, REWARD)
    repeat.update(tick=final['tick'], attack=xp(final)['Attack'], marker=marker, actions=0)
    checks = {'reward': reward, 'first-save': first, 'rerun': repeat, 'clock': dt_terminal.clock(game)}
    faults = {}
    if case['fixture']['full']:
        faults = dict(I01=dict(freeBefore=0, freeAfter=1), Q01=dict(reloadsBeforeRerun=1, rerunActions=0))
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step='report', tick=live['tick'], evidence=reward)])


def verify_reload(game, case, live, reloaded):
    return {'saved-checkpoint': checkpoint(game, case, live, reloaded)}

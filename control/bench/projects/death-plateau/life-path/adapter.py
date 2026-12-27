"""Observe two native deaths with two legitimately banked ordinary supply kits."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
sys.path.insert(0, str(HERE.parent))
import dt_campaign as dt
import dt_terminal
import dt_realtime_loss as loss
from chain import saved_progress
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL = 8438
KIT = {995: 3510, 2351: 1, 2309: 10, 333: 10}


def seed_config(case):
    # Before Tenzing issues climbing boots. All replacement items are ordinary
    # supplies, not impossible duplicate issued quest documents or boots.
    bag = dt.items((995, KIT[995]), 2351, *([2309, 333] * 10))
    stock = dt.items(*[(item, qty * case['fixture']['loss']['deaths']) for item, qty in KIT.items()])
    return dt.fixture(2809, 3441, bag, stock, varps={314: 10, 315: 1, 316: 100 << 9})


def prepare_game(game, case):
    return loss.prepare_game(game, HERE / 'engine.mjs', case['fixture']['loss'])


def verify_kits(rows, proof):
    kits = [e for e in rows if e['name'] == 'plateau-path-kit']
    require(len(kits) == 3 and len({e['lifeId'] for e in kits}) == 3, 'Missing one exact kit per life')
    require(all(e['hp'] > 0 and not e['isDead'] and e['points'] == 0 and e['journal'] == 'in-progress'
                and dt.counts(e['inventory']) == KIT and not e['equipment'] for e in kits),
            'Changed kit before Tenzing or premature advance')
    for i, (death, recovery) in enumerate(zip(proof['deaths'], proof['recovery'])):
        # Independent engine and SDK tick origins: compare each within its own clock.
        require(dt.counts(dict(id=item,count=qty) for item, qty in death['inventory']) == KIT and not death['equipment'], 'Death did not remove the full kit')
        require(kits[i]['lifeId'] == recovery['before']['life'] and kits[i+1]['lifeId'] == recovery['resumed']['life']
                and kits[i]['tick'] < recovery['before']['tick'] < recovery['resumed']['tick'] <= kits[i+1]['tick'],
                'Wrong life/recovery ordering')
    return kits


def bank_sources(rows, kits, proof, bank_before):
    require(bank_before == {item: qty * 2 for item, qty in KIT.items()}, 'Wrong replacement stock')
    withdrawals = [e for e in rows if e['name'] == 'bankWithdraw' and e.get('outcome') == 'dispatched']
    require(len(withdrawals) == 8, 'Expected four exact withdrawals per replacement kit')
    batches = []
    for i, recovery in enumerate(proof['recovery']):
        batch = withdrawals[4*i:4*i+4]
        require(sorted((e['parameters']['slot'], e['parameters']['amount']) for e in batch)
                == [(0, KIT[995]), (1, 1), (2, 10), (3, 10)]
                and all(recovery['resumed']['tick'] <= e['before']['tick'] <= kits[i+1]['tick'] for e in batch),
                'Wrong quantity or order during replacement bank withdrawals')
        batches.append([dict(tick=e['before']['tick'], **e['parameters']) for e in batch])
    # The final observed exact restored kit proves the supplied trout count,
    # after the second bank transaction and before the scouting handoff.
    return dict(tick=kits[-1]['tick'], bankBefore=dict(bank_before), kits=kits, withdrawals=batches)


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, JOURNAL, 'in-progress', 0)
    require(saved_progress(game.directory / 'initial.sav') == cfg['varps'], 'Wrong persisted opening path')
    task = game.start_script(SCRIPT, env={'RS_DT_STOP': 'path'}, preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Controller did not reach the planned scouting boundary')
    rows = dt.events(game)
    proof = loss.verify(game, rows, case['fixture']['loss'])
    kits = verify_kits(rows, proof)
    mark, = [e for e in rows if e['name'] == 'plateau-handoff' and e['step'] == 'path']
    scout, = [e for e in rows if e['name'] == 'death-plateau-scouted']
    exchanges = [e for e in rows if e['name'] == 'death-plateau-exchange']
    require(len(exchanges) == 1 and exchanges[0]['itemId'] == 3107 and exchanges[0]['source'] == 'Dunstan'
            and exchanges[0]['carried'] == 1, 'Unexpected repetition of boot trade')
    bag = dt.counts(mark['inventory'])
    require(mark['lifeId'] == kits[-1]['lifeId'] and mark['hp'] > 0 and mark['points'] == 0
            and mark['journal'] == 'in-progress' and bag == {995: KIT[995], 3104: 1}
            and scout['map'] == 1 and scout['tick'] == mark['tick'] > exchanges[0]['tick'],
            'Missing exact path handoff or unexpected consumption')
    require(dt.counts(game.state()['inventory']) == bag and dt.tile(game.state()) == mark['player'],
            'State changed after planned boundary')
    bank_before = dt.saved(game.directory / 'initial.sav')[2]
    source = bank_sources(rows, kits, proof, bank_before)
    return dict(outcome='pass', checks={'clock': dt_terminal.clock(game), 'recovery': proof, 'handoff': mark,
        'exchange': exchanges[0], 'source-bank': source, 'required-items': dict(id=333,count=10)},
        faults={'C01': proof, 'I02': source}, handoffs=[dict(step='path', tick=mark['tick'], evidence=mark)],
        plannedStops={'1': dict(step='path', exit=86, tick=mark['tick'])})


def verify_reload(game, case, live, reloaded):
    require(reloaded['inGame'] and not reloaded['player']['isDead'] and reloaded['player']['hp'] > 0
            and live['questJournal'][str(JOURNAL)] == reloaded['questJournal'][str(JOURNAL)] == 'in-progress'
            and live['questPoints'] == reloaded['questPoints'] == 0 and dt.tile(live) == dt.tile(reloaded)
            and not reloaded['modalOpen'] and not reloaded['dialog']['isOpen'], 'Changed journal, life, position or UI')
    for key in ('inventory', 'equipment'):
        require(dt.counts(live[key]) == dt.counts(reloaded[key]), f'Changed {key} on reload')
    require(not dt.saved(game.directory / 'checkpoint.sav')[2], 'Replacement bank was not exhausted exactly')
    progress = saved_progress(game.directory / 'checkpoint.sav')
    require(progress == {314: 10, 315: 8, 316: 100 << 9}, 'Wrong persisted path or purse')
    return {'saved-checkpoint': dict(tile=dt.tile(reloaded), inventory=dt.counts(reloaded['inventory']),
                                     points=0, bankEmpty=True, progress=progress)}

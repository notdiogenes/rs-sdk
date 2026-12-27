"""Observe Troll Stronghold's ordinary departure through the west arena gate."""
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from struct import unpack_from
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

# Same two quest journals and four saved variables as the prison checkpoint.
spec = spec_from_file_location('troll_prison', HERE.parent / 'godric/adapter.py')
prison = module_from_spec(spec)
spec.loader.exec_module(prison)
pair = prison.pair
BOOTS = 3105
KIT = {3: 1333, 4: 1101, 10: BOOTS}
BAG = {995: 200, 2434: 1, 385: 20}
ARENA = [2897, 3618, 0]
REGIONS = ['south', 'plateau', 'band', 'mid', 'east', 'arena']
CROSSINGS = [(3730, 2817, 3562), (3748, 2856, 3612), (3790, 2859, 3626),
             (3791, 2878, 3622), (3782, 2897, 3618)]
AFTER = {314: 80, 315: 8, 317: 10, 318: 16}  # told at the gate, challenge still pending


def seed_config(case):
    require(case['steps'] == ['departure'], 'Only the pre-Dad departure checkpoint is supported')
    if case['fixture']['banked']:
        # troll-branches.py before Denulth, without the engine-side dialogue delay.
        return dt.fixture(2809, 3441, dt.items((995, 200), 1333, *([385] * 16)),
                          dt.items((385, 30), BOOTS, 2434, 1101), dict(Agility=15, Prayer=43, Thieving=1),
                          {314: 80, 315: 8})
    # troll-climb-loss.py empty-bank control, without an induced death.
    return dt.fixture(2896, 3528, dt.items((995, 200), 2434, *([385] * 20)),
                      [], dict(Agility=15, Prayer=43), {314: 80, 315: 8, 317: 10}, equipment=pair.KIT)


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def check_kit(items, equipment):
    require(dt.counts(items) == BAG and dt.counts(equipment) == prison.KIT
            and {i['slot']: i['id'] for i in equipment} == KIT, 'Wrong food, potion, coins or equipped kit')


def passage(rows, start, end, crossing):
    loc, x, z = crossing
    attempts = [e for e in rows[start + 1:end] if e['name'] == 'interactLoc' and
                e['parameters'] == dict(x=x, z=z, locId=loc, optionIndex=1)]
    require(attempts and attempts[-1]['outcome'] == 'dispatched', f'Missing crossing at {loc}')
    return dict(loc=loc, attempts=len(attempts), tick=attempts[-1]['before']['tick'])


def supply(rows, case, stock):
    """Reconcile actual slots and bank actions before considering the final kit."""
    witnesses = [e for e in rows if e['name'] == 'departure-bank-slot']
    draws = [e for e in rows if e['name'] == 'bankWithdraw']
    wear = [e for e in rows if e['name'] == 'useInventoryItem']
    talks = [e for e in rows if e['name'] == 'talkToNpc']
    require(not any(e['name'] in ('bankDeposit', 'interactNpc', 'pickupItem', 'buyShopItem',
                                  'troll-stronghold-resupply') for e in rows), 'Unexpected resupply or combat')
    if not case['fixture']['banked']:
        require(not witnesses and not draws and not wear and not talks and not case.get('supplyTarget'),
                'Reacquired carried supplies or repeated Denulth')
        return {}, {}
    require(case['supplyTarget'] == dict(id=BOOTS, count=1, source='bank-boots'), 'Unexpected fallback')
    denulth, = talks
    require(denulth['target']['id'] == 1060 and denulth['outcome'] == 'dispatched'
            and rows.index(denulth) < rows.index(stock), 'Expected one Denulth acceptance')
    require(len(witnesses) == len(draws) == 4 and
            {e['id']: e['amount'] for e in witnesses} == {BOOTS: 1, 385: 4, 2434: 1, 1101: 1},
            'Wrong bank withdrawals')
    for witness, draw in zip(witnesses, draws):
        require(witness['open'] and not witness['notes'] and witness['stock'] >= witness['amount']
                and draw['parameters'] == dict(slot=witness['slot'], amount=witness['amount'])
                and draw['outcome'] == 'dispatched' and witness['tick'] == draw['before']['tick']
                and rows.index(witness) < rows.index(draw) < rows.index(denulth), 'Unconfirmed bank slot')
    require(sorted(e['item']['id'] for e in wear) == sorted(KIT.values()) and
            all(e['parameters']['optionIndex'] == 2 and e['outcome'] == 'dispatched'
                and rows.index(e) < rows.index(denulth) for e in wear), 'Missing weapon, boots or armour equip')
    carried, = [e for e in rows if e['name'] == 'requirement-satisfied' and e.get('itemId') == BOOTS]
    boots = next(e for e in witnesses if e['id'] == BOOTS)
    equipped = next(e for e in wear if e['item']['id'] == BOOTS)
    require(carried['carried'] == 1 and carried['remaining'] == 0 and
            rows.index(draws[witnesses.index(boots)]) < rows.index(carried) < rows.index(equipped),
            'Boots were not observed between withdrawal and equip')
    return {'source-bank-boots': dict(tick=stock['tick'], withdrawals=witnesses, accepted=denulth['before']['tick']),
            'required-items': dict(id=BOOTS, count=1, slot=10)}, {'I02': dict(missing=BOOTS, banked=1)}


def proof(rows, case, life, clock):
    stock, = [e for e in rows if e['name'] == 'departure-stock']
    arena, = [e for e in rows if e['name'] == 'departure-arena']
    route = [(i, e['region']) for i, e in enumerate(rows) if e['name'] == 'troll-stronghold-route']
    require([region for _, region in route] == REGIONS and rows[-1] == arena and
            rows[-2]['name'] == 'troll-stronghold-dad' and rows[-2]['kind'] == 'phase'
            and route[0][0] < rows.index(stock) < route[1][0], 'Wrong route or late Dad stop')
    for mark in (stock, arena):
        check_kit(mark['inventory'], mark['equipment'])
        require(mark['lifeId'] == life and mark['hp'] > 0 and mark['prayer'] == 43
                and mark['journal'] == 'in-progress' and mark['prerequisite'] == 'complete'
                and mark['points'] == 1 and not mark['dialog'] and not mark['modal'] and not mark['bank'],
                'Unsettled departure, changed life, points, protection or journal')
    require(arena['tile'] == ARENA and stock['tile'][2] == 0, 'Unexpected arena entrance')
    north, = [e for e in rows if e['name'] == 'troll-stronghold-tenzing-path']
    legs = [passage(rows, start, end, loc) for (start, _), (end, _), loc in zip(route, route[1:], CROSSINGS)]
    ticks = [stock['tick'], *(leg['tick'] for leg in legs), arena['tick']]
    require(north['direction'] == 'north' and north['outcome'] == 'complete'
            and legs[0]['tick'] <= north['tick'] < legs[1]['tick'] and ticks == sorted(ticks)
            and ticks[-2] < ticks[-1], 'Unconfirmed northbound crossing or stale arena observation')
    checks, faults = supply(rows, case, stock)
    checks.update(clock=clock, departure=stock, route=dict(regions=REGIONS, crossings=legs, north=north), handoff=arena)
    return dict(outcome='pass', checks=checks, faults=faults, plannedStops={'1': dict(exit=86, tick=arena['tick'])},
                handoffs=[dict(step='departure', tick=arena['tick'], evidence=arena)])


def exercise(game, case, initial):
    config = seed_config(case)
    status = 'not-started' if case['fixture']['banked'] else 'in-progress'
    dt.check_entry(game, config, initial, pair.JOURNAL, status, 1)
    # The generator truncates unset tail varps. Missing 317/318 are zero.
    flags = {317: 0, 318: 0, **prison.progress(game.directory / 'initial.sav')}
    require(initial['questJournal']['8438'] == 'complete' and initial['prayers']['prayerPoints'] == 43
            and flags == {317: 0, 318: 0, **config['varps']},
            'Wrong Death Plateau scouting, Prayer or prior Troll Stronghold progress')
    task = game.start_script(pair.SCRIPT, env=dict(RS_DT_STOP='departure'), preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Did not reach the pre-Dad boundary')
    return proof(dt.events(game), case, initial['player']['lifeId'], dt_terminal.clock(game))


def verify_reload(game, case, live, reloaded):
    for state in (live, reloaded):
        check_kit(state['inventory'], state['equipment'])
        require(dt.tile(state) == ARENA and state['inGame'] and not state['player']['isDead']
                and state['player']['hp'] > 0 and state['prayers']['prayerPoints'] == 43
                and state['questPoints'] == 1 and state['questJournal']['191'] == 'in-progress'
                and state['questJournal']['8438'] == 'complete' and not state['modalOpen']
                and not state['dialog']['isOpen'] and not state['bank']['isOpen'], 'Wrong pre-Dad landing')
    require(live['questJournal'] == reloaded['questJournal'] and
            {s['name']: s['experience'] for s in live['skills']} ==
            {s['name']: s['experience'] for s in reloaded['skills']}, 'Journal or XP changed on reload')
    path = game.directory / 'checkpoint.sav'
    bank = {385: 26} if case['fixture']['banked'] else {}
    require(prison.progress(path) == AFTER and dt.saved(path) == (BAG, prison.KIT, bank)
            and list(unpack_from('>HHB', path.read_bytes(), 4)) == ARENA, 'Wrong saved stock or stage')
    return {'saved-checkpoint': dict(tile=ARENA, inventory=BAG, kit=KIT, bank=bank, varps=AFTER, prayer=43,
                                     points=1, saveSha256=sha256(path.read_bytes()).hexdigest())}

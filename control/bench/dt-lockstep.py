"""Run one stocked or deficit quest case in an isolated lockstep world. No release credit."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import secrets
import shutil
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
from local_game import LocalGame

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)


def items(*ids):
    return [dict(id=i, count=1) if isinstance(i, int) else dict(id=i[0], count=i[1]) for i in ids]


def fixture(x, z, inventory, bank, skills=None, varps=None):
    return dict(position=dict(x=x, z=z, level=0), skills={**MELEE, **(skills or {})},
                inventory=inventory, bank=bank, varps=varps or {})


# First replay the rejected bank route from the tomb. Then resume after
# fishing has deposited the relics and filled the backpack with unrelated items.
NOMAD = dict(Fishing=99, Magic=99, Prayer=86, Agility=60, Runecraft=76)
NOMAD_STOCK = [(995, 430975), (556, 1018), (557, 4), (555, 122), (385, 1703)]
CASES = {
    'waterfall-guild': (7350, 1, fixture(2557, 3444, items(954, 292, 295, 294, 296),
        items(*NOMAD_STOCK), NOMAD, {65: 4})),
    'waterfall-resume': (7350, 1, fixture(2586, 3418, items(946, 1511, 311, *([383] * 25)),
        items(*NOMAD_STOCK, 292, 294, 295, 296, 954), NOMAD, {65: 4})),
    'waterfall-empty': (7350, 1, fixture(2655, 3283, items(385, 385, 385),
        items((995, 1000)), dict(Fishing=99))),

    'waterfall-rope': (7350, 1, fixture(2655,3283, items(385,385,385),
        items((995,1000),(556,6),(557,6),(555,6)))),
    'priest-cell': (8115, 1, dict(fixture(3416,3489, items(*([1436]*23),385,385,2953),
        items((1436,27)),varps={302:6}), position=dict(x=3416,z=3489,level=2))),
    'priest-delivery': (8115, 1, fixture(3440,9894, items(1925,385),
        items((1436,27)),varps={302:33})),
    'priest-bank': (8115, 1, fixture(3253, 3420, items((995,1000), *([385] * 8)),
        items(1925, (1436, 50)))),
    # Permit granted, panning guide served, letter stamped and talisman shown.
    # No ropes tied, no tools, no cash and no chemistry inputs or outputs.
    'dig-permit': (7354, 2, dict(fixture(3361, 3341, items(), items(),
        dict(Thieving=25, Agility=10, Herblore=10),
        {131: 6, 133: (1 << 1) | (1 << 7) | (1 << 9)}), equipment=[])),
    'dig-rope': (7354, 2, fixture(3405,3506, items(2952),
        items(1978,954,229,233,590,1059,1061,(385,5),(995,1000)), dict(Thieving=99,Agility=99,Herblore=76))),
    'dig-supplies': (7354, 2, fixture(3253, 3420, items(385,385),
        items(1978,(954,2),229,233,590,1059,1061), dict(Thieving=99,Agility=99,Herblore=76))),
    'waterfall-exit': (7350, 0, fixture(2603, 9912,
        items(954, 292, 297, 294, 385, 385, 385, 385, 1601, 1601, 2357, 2357, 298, (299, 40)),
        [], varps={65: 10})),
    # Captured at the mine guard after handing over the pineapple.
    'tourist-rescue': (7379, 2, dict(fixture(3278, 9416,
        items((995, 2000), 1848, 1839, (806, 6), 2349, (314, 40), 2347, 1825, 1823, 1265,
              *([385] * 6), 1333), items((2349, 15), (314, 150), (385, 20), (995, 3000)),
        dict(Smithing=20, Fletching=10, Thieving=53), {197: 17}),
        equipment=[dict(id=i, count=1, slot=s) for i, s in [(1844, 4), (1845, 7), (1846, 10)]])),
    # Reproduce the handoff after showing the recovered plans to Al Shabim.
    'tourist-anvil': (7379, 2, fixture(3173, 3026,
        items((995, 2000), 1848, 1844, 1845, 1846, 1839, 2349, 2349, 2349, (314, 50), 2347,
              1825, 1823, 1265, *([385] * 6), 1333, 1852, 1850),
        items((2349, 15), (314, 150), (385, 20), (995, 3000)),
        dict(Smithing=20, Fletching=10, Thieving=53), {197: 13})),
    'ikov-chest': (7378, 0, fixture(2710, 9849, items(385, 385), items(),
        dict(Thieving=53, Ranged=40, Prayer=43), {26: 10, 27: 1, 28: (2729 << 14) | 9850})),
    'the-dig-site': (7354, 2, fixture(3361, 3341, items(1978, 1609, 954, 954, 229, 973, 233, 590, 385, 385),
        items(), dict(Thieving=25, Agility=10, Herblore=10))),
    'priest-in-peril': (8115, 1, fixture(3221, 3474, items(1925, *([1436] * 23), 385, 385),
        items((1436, 27)))),
    'waterfall-quest': (7350, 1, fixture(2522, 3498, items(954, 385, 385, 385),
        items((556, 6), (557, 6), (555, 6)))),
    'death-plateau': (8438, 1, fixture(2896, 3528,
        items((995, 4000), 2351, 2028, 1905, *([2309, 333] * 10)), items((995, 2000), (1905, 3), 2028))),
    'troll-stronghold': (191, 1, fixture(2896, 3528,
        items((995, 200), 1333, *([385] * 16)), items((385, 30), 3105, 2434),
        dict(Agility=15, Prayer=43, Thieving=53), {314: 80, 315: 8})),
    'tourist-trap': (7379, 2, fixture(3303, 3119,
        items((995, 2000), 1854, 1833, 1835, 1837, 1333, 2349, 2349, 2349, (314, 50),
              2347, 1823, 1823, 1265, *([385] * 6)),
        items((2349, 15), (314, 150), (385, 20), (995, 3000)), dict(Smithing=20, Fletching=10, Thieving=53))),
    'temple-of-ikov': (7378, 1, fixture(2574, 3320,
        items(857, 33, 946, 385, 385, 385), items((225, 20), (385, 30), (995, 2000)),
        # Varp 28 is a coordinate. Use Player's unset value so the server chooses a chest.
        dict(Thieving=53, Ranged=40, Prayer=43), {28: -1})),
}


def rope_receipt(log, target=1):
    purchases = []
    ready = None
    for line in log.read_text(errors='replace').splitlines():
        if line.startswith('[rs-activity-audit] {"kind":"milestone","name":"tool-shop-purchase"'):
            event = json.loads(line.split(' ', 1)[1])
            if event.get('itemId') == 954:
                purchases.append({key: event[key] for key in ('source','requested','acquired','coinsSpent')})
        if ready is None and line.startswith('[pickpocket-demo] {"stage":"quest-loadout-ready"'):
            ready = json.loads(line.split(' ', 1)[1])['items']
    def carried(name):
        return sum(qty for item, qty in ready or [] if item == name)
    if (len(purchases) != 1 or purchases[0]['acquired'] != 1 or purchases[0]['requested'] != 1
            or carried('Rope') != target or (target == 1 and carried('Shark') != 3)):
        raise RuntimeError('Expected one purchased rope and a reconciled quest kit')
    return dict(purchase=purchases[0], rope=carried('Rope'), sharks=carried('Shark'))


def rune_receipt(path, case):
    audit = [json.loads(line.split('] ', 1)[1]) for line in path.read_text().splitlines()
             if line.startswith('[rs-activity-audit] {')]
    purchases = [{k: e[k] for k in ('source', 'itemId', 'requested', 'acquired', 'coinsSpent')}
                 for e in audit if e['name'] == 'supply-shop-purchase' and e.get('itemId') in (555, 556, 557)]
    target = {555: 6, 556: 6, 557: 6} if case == 'waterfall-empty' else {557: 2}
    for key in ('requested', 'acquired'):
        if {i: sum(e[key] for e in purchases if e['itemId'] == i) for i in {e['itemId'] for e in purchases}} != target:
            raise RuntimeError('Unexpected rune purchases: ' + str(purchases))
    doors = [e for e in audit if e['name'] == 'interactLoc' and e.get('parameters', {}).get('locId') == 2025]
    crossings = [e['direction'] for e in audit if e['name'] == 'fishing-guild-crossing' and e['outcome'] == 'complete']
    ready = [json.loads(line.split('] ', 1)[1])['items'] for line in path.read_text().splitlines()
             if line.startswith('[pickpocket-demo] {"stage":"quest-loadout-ready"')]
    kit = dict(ready[-1])
    expected = {'Rope': 1, "Glarial's amulet": 1, "Glarial's urn": 1, 'Air rune': 6, 'Water rune': 6, 'Earth rune': 6}
    if any(kit.get(name) != qty for name, qty in expected.items()):
        raise RuntimeError('Incomplete crossing kit')
    if case == 'waterfall-empty':
        rope_receipt(path)
    if case == 'waterfall-guild' and (not doors or crossings[:2] != ['enter', 'leave']):
        raise RuntimeError('The Fishing Guild entrance was not exercised')
    if case == 'waterfall-resume' and any(e['name'] in ('waterfall-golrie', 'waterfall-tomb') for e in audit):
        raise RuntimeError('Repeated banked quest work')
    return dict(purchases=purchases, guildDoorInteractions=len(doors), crossings=crossings, crossingKit=expected,
                waits=sum(e['name'] == 'travel-waypoint-waiting' for e in audit),
                auditSha256=sha256(path.read_bytes()).hexdigest())


def run(args, *, engine=None, initial_journal=None, entry_check=None):
    journal, points, config = CASES[args.quest]
    if args.quest == 'troll-stronghold':
        # quest_death.rs2 checks the map bits at Tenzing's door separately
        # from the equipment room journal. Validate before training Prayer.
        varps = config.get('varps', {})
        if varps.get(314) != 80 or (varps.get(315, 0) & 15) != 8:
            raise ValueError("Troll Stronghold needs completed Death Plateau and a scouted path")
    nomad = args.quest in ('waterfall-guild', 'waterfall-resume')
    deficit = nomad or args.quest == 'waterfall-empty'
    exit_only = args.quest == 'waterfall-exit'
    chest = args.quest == 'ikov-chest'
    tourist_checkpoint = args.quest in ('tourist-anvil', 'tourist-rescue')
    out = args.output.resolve()
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    game = (engine or LocalGame)(ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(args.seed, [], None)
    start = time.monotonic()
    result = dict(quest=args.quest, seed=args.seed, fixture=config, gate='simulation', freshGatePasses=0,
                  status='FAIL', journal=journal, expectedPoints=points)
    try:
        with game.started(config) as initial:
            def check(state, stage, expected):
                observed = dict(tick=state['tick'], journal=state['questJournal'][str(journal)],
                                points=state['questPoints'], dialog=state['dialog']['isOpen'],
                                modal=state['modalOpen'])
                if chest:
                    expected = 'in-progress'
                    observed['arrows'] = sum(i['count'] for i in state['inventory'] if i['id'] == 78)
                    if (stage == 'initial') != (observed['arrows'] == 0):
                        raise RuntimeError('Unexpected arrow count at ' + stage)
                    if stage == 'reload' and observed['arrows'] != result['finish']['arrows']:
                        raise RuntimeError('Arrow count changed on reload')
                if args.quest == 'dig-permit' or journal == 7354 and initial_journal:
                    observed['goldBars'] = sum(i['count'] for i in state['inventory'] if i['id'] == 2357)
                    if observed['goldBars'] != (0 if stage == 'initial' else 2):
                        raise RuntimeError('Unexpected Dig Site reward at ' + stage)
                if journal == 8115 and stage != 'initial':
                    observed['landing'] = [state['player'][k] for k in ('worldX', 'worldZ', 'level')]
                    observed['wolfbane'] = sum(i['count'] for i in state['inventory'] if i['id'] == 2952)
                    if observed['landing'][1] > 6400 or observed['landing'][2] or observed['wolfbane'] != 1:
                        raise RuntimeError('Priest exit or reward missing at ' + stage + ': ' + str(observed))
                if journal == 8438 and stage != 'initial':
                    observed['rewards'] = {str(key): sum(i['count'] for i in state['inventory'] if i['id'] == key)
                                           for key in (3097, 3104, 3102)}
                    if observed['rewards'] != {'3097': 1, '3104': 0, '3102': 0}:
                        raise RuntimeError('Unexpected Death Plateau document or reward at ' + stage)
                if journal == 7350 and stage != 'initial':
                    observed['landing'] = [state['player'][k] for k in ('worldX', 'worldZ', 'level')]
                    observed['rewards'] = {str(key): sum(i['count'] for i in state['inventory'] if i['id'] == key)
                                           for key in (1601, 2357, 299)}
                    if observed['landing'] != [2527, 3413, 0] or observed['rewards'] != {'1601': 2, '2357': 2, '299': 40}:
                        raise RuntimeError('Unexpected Waterfall landing or reward at ' + stage + ': ' + str(observed))
                result[stage] = observed
                print(stage, observed, flush=True)
                if observed['journal'] != expected or not state['inGame'] or state['player']['isDead']:
                    raise RuntimeError('Unexpected character or journal at ' + stage)
                expected_points = points
                if args.quest == 'priest-in-peril':
                    # Only credit the additional point for a newly earned and persistent
                    # Rune Mysteries completion. Stocked essence never requires that quest.
                    observed['runeMysteries'] = state['questJournal']['7335']
                    if stage == 'reload' and observed['runeMysteries'] != result['finish']['runeMysteries']:
                        raise RuntimeError('Rune Mysteries journal changed on reload')
                    if initial['questJournal']['7335'] != 'complete' and observed['runeMysteries'] == 'complete':
                        expected_points += 1
                        result['expectedPoints'] = expected_points
                if stage != 'initial' and (observed['points'] != initial['questPoints'] + expected_points
                        or observed['dialog'] or observed['modal']):
                    raise RuntimeError('Unexpected points or interface at ' + stage)

            check(initial, 'initial', initial_journal or ('complete' if exit_only else 'in-progress' if nomad or tourist_checkpoint or args.quest in ('priest-delivery', 'priest-cell', 'dig-permit') else 'not-started'))
            if entry_check is not None:
                result['initial']['observedEntry'] = entry_check(game, config, initial, journal)
            skills = {s['name']: s['baseLevel'] for s in initial['skills']}
            if any(skills.get(k) != v for k, v in config['skills'].items()):
                raise RuntimeError('Skill seed mismatch')
            if args.quest == 'troll-stronghold' and initial['questJournal']['8438'] != 'complete':
                raise RuntimeError('Death Plateau missing')
            if args.quest == 'tourist-rescue' and not {1844, 1845, 1846}.issubset(
                    item['id'] for item in initial['equipment']):
                raise RuntimeError('Missing slave disguise')
            script = 'control/tasks/quests/' + args.quest + '.ts'
            if args.quest in ('priest-bank', 'priest-delivery', 'priest-cell'):
                script = 'control/tasks/quests/priest-in-peril.ts'
            if args.quest in ('dig-supplies', 'dig-rope', 'dig-permit'):
                script = 'control/tasks/quests/the-dig-site.ts'
            if deficit or exit_only or args.quest == 'waterfall-rope':
                script = 'control/tasks/quests/waterfall-quest.ts'
            if tourist_checkpoint:
                script = 'control/tasks/quests/tourist-trap.ts'
            if chest:
                script = 'control/bench/ikov-chest.ts'
            if args.quest in ('priest-delivery', 'dig-permit'):
                result['inputs'] = {name: sha256((ROOT / name).read_bytes()).hexdigest() for name in (
                    'control/bench/dt-lockstep.py', script, 'control/tasks/quests/toolkit-quest.ts',
                    'sdk/item-requirements.ts', 'control/tasks/item-providers.ts', 'control/tasks/ordinary-supply.ts')}
            result['exit'] = game.start_script(script).wait(timeout=args.timeout)
            if result['exit']:
                with (out / 'task.log').open(errors='replace') as log:
                    for line in log:
                        if line.startswith('[pickpocket-demo] {"stage":"quest-failed"'):
                            result['failure'] = json.loads(line.split(' ', 1)[1]).get('error')
                raise RuntimeError('Controller failed, see task.log')
            check(game.wait_for_state(lambda s: (any(i['id'] == 78 for i in s['inventory']) if chest
                else s['questJournal'][str(journal)] == 'complete')), 'finish', 'complete')
            check(game.reload(), 'reload', 'complete')
            if args.quest == 'waterfall-rope':
                result['loadout'] = rope_receipt(out / 'task.log')
            if args.quest == 'dig-rope':
                result['loadout'] = rope_receipt(out / 'task.log', 2)
            if deficit:
                result['supplies'] = rune_receipt(out / 'task.log', args.quest)
            result['status'] = 'PASS'
    except Exception as error:
        result['error'] = str(error)
        raise
    finally:
        if deficit:
            result['inputs'] = {name: sha256((ROOT / name).read_bytes()).hexdigest() for name in (
                'control/tasks/quests/waterfall-quest.ts', 'control/tasks/quests/toolkit-quest.ts',
                'control/tasks/item-providers.ts', 'control/tasks/rune-supply.ts', 'sdk/item-requirements.ts',
                'sdk/actions.ts', 'sdk/fishing-guild.ts', 'control/bench/dt-lockstep.py')}
        if args.quest in ('priest-delivery', 'dig-permit') and (out / 'task.log').exists():
            log = out / 'task.log'
            result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            result['satisfied'] = [{k: e[k] for k in ('name', 'itemId', 'source', 'target', 'carried', 'remaining')
                                    if k in e} for e in events if e.get('name') in
                                   ('requirement-satisfied', 'priest-essence-balance')]
        result['seconds'] = round(time.monotonic() - start, 3)
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    parser.add_argument('--timeout', type=int, help='Optional diagnostic timeout in seconds')
    run(parser.parse_args())

"""Isolated Priest in Peril shortages and Dig Site checkpoint simulations."""
import argparse
from collections import Counter
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
items, fixture = BENCH['items'], BENCH['fixture']
SKILLS = dict(Thieving=25, Agility=10, Herblore=10)
# quest_itexam.constant: tea, private winch rope, barrel, talisman, stamped letter.
PERMIT = {131: 6, 133: sum(1 << bit for bit in (1, 3, 4, 7, 9))}
CASES = {
    'dig-mix': ('dig-permit', fixture(3361, 3341, [], items(705, 704, 590, 954), SKILLS, PERMIT)),
    'dig-tied': ('dig-permit', fixture(3253, 3420, items(954), items(703, 704, 590), SKILLS, PERMIT)),
    'priest-cell': ('priest-cell', dict(fixture(3414, 3489, items(2953, *([1436] * 23), 1891, 1891),
        items((1436, 27)), varps={302: 6}), position=dict(x=3414, z=3489, level=2))),
    'priest-bucket': ('priest-in-peril', fixture(3253, 3420, [], items((1436, 50), (385, 2)))),
    'priest-food': ('priest-in-peril', fixture(3253, 3420, [], items((1436, 50), 1925))),
    'priest-essence': ('priest-in-peril', fixture(3253, 3420, [], items(1925, (385, 2)))),
}


class EastGame(BENCH['LocalGame']):
    @contextmanager
    def started(self, config):
        if config['varps'].get(302) == 6:
            helper = HERE / 'priest-cell.mjs'
            self.prepare_engine(helper, {'RS_BENCH_CELL_ACTOR': self.account}, {helper.resolve()})
        with super().started(config) as initial:
            player = initial['player']
            position = config['position']
            if ([player['worldX'], player['worldZ'], player['level'], player['hp']] !=
                    [position['x'], position['z'], position['level'], 99]
                    or [(i['id'], i['count']) for i in initial['inventory']] !=
                       [(i['id'], i['count']) for i in config['inventory']] or initial['equipment']):
                raise RuntimeError('Unexpected checkpoint tile, health, backpack or equipment')
            yield initial


def verify_case(case, events):
    confirmed = [i for e in events if e['name'] == 'quest-bank-loadout' and e['outcome'] == 'complete'
                 for i in e.get('supplies', [])]
    stock = [(item['id'], item['carried']) for item in confirmed]
    phases = [e['name'] for e in events if e.get('kind') == 'phase']
    proof = dict(phases=phases, loadouts=stock)
    if case.startswith('dig-'):
        def uses(name):
            return [e for e in events if e['name'] == name]

        tools = [(e['item']['id'], e['parameters']['locId']) for e in uses('useItemOnLoc')]
        mixed = [e['item']['id'] for e in uses('useItemOnItem')]
        tied = case == 'dig-tied'
        expected = [(703 if tied else 705, 1), (704, 1), (590, 1)] + ([] if tied else [(954, 1)])
        if sorted(stock) != sorted(expected):
            raise RuntimeError('Unexpected banked progress or duplicate inputs: ' + str(stock))
        expected_uses = ([(709, 2361)] if tied else []) + [(954, 2350), (707, 2362), (590, 2362)]
        if tools != expected_uses:
            raise RuntimeError('Unexpected object uses: ' + str(tools))
        if mixed != ([703, 704, 708] if tied else [704, 708]):
            raise RuntimeError('Repeated or missing mixture action: ' + str(mixed))
        if tied and not any(e['parameters']['locId'] == 2351 for e in uses('interactLoc')):
            raise RuntimeError('Private shaft not operated')
        proof.update(itemAndLoc=tools, mixed=mixed)
    elif case == 'priest-cell':
        approaches = [{k: e[k] for k in ('npc', 'tile', 'tick')} for e in events if e['name'] == 'priest-cell-approach']
        if len(approaches) != 2 or any(a['npc'] != [3416, 3491] or a['tile'] != [3416, 3490, 2] for a in approaches):
            raise RuntimeError('Expected both cell entries beside the bed: ' + str(approaches))
        if stock != [(1436, 27)]:
            raise RuntimeError('Expected only the remaining essence: ' + str(stock))
        proof['approaches'] = approaches
    else:
        meals = [e for e in events if e['name'] == 'quest-meal-loadout']
        if not meals or meals[-1]['carried'] != 2 or not any(
                i['id'] == 1925 and i['carried'] == 1 for i in meals[-1]['retained']):
            raise RuntimeError('Expected two meals and a protected bucket')
        if [qty for item, qty in stock if item == 1436] != [23, 27]:
            raise RuntimeError('Unexpected essence loads: ' + str(stock))
        mined = [(e['target'], e['banked']) for e in events
                 if e['name'] == 'requirement-satisfied' and e.get('source') == 'mine-essence-bank']
        if mined != ([(50, 50)] if case == 'priest-essence' else []):
            raise RuntimeError('Unexpected essence mining result: ' + str(mined))
        proof['mined'] = mined
        if (meals[-1]['source'] != 'bank') != (case == 'priest-food'):
            raise RuntimeError('Unexpected meal source')
        if meals[-1]['source'] == 'baker':
            fields = ('source', 'itemId', 'requested', 'acquired', 'coinsSpent')
            purchases = [{k: e[k] for k in fields} for e in events if e['name'] == 'food-shop-purchase']
            if (len(purchases) != 1 or purchases[0]['itemId'] != 1891 or purchases[0]['requested'] != 2
                    or purchases[0]['acquired'] != 2 or purchases[0]['coinsSpent'] != meals[-1]['coinsSpent']):
                raise RuntimeError('Expected a single paid two-cake order')
            proof['purchase'] = purchases[0]
            proof['funding'] = [{k: e[k] for k in ('source', 'target', 'carried')} for e in events
                                if e['name'] == 'requirement-satisfied' and e.get('goal') == 'coins']
        acquired = [e for e in events if e['name'] == 'requirement-satisfied' and e.get('goal') == 1925]
        if len(acquired) != int(case == 'priest-bucket'):
            raise RuntimeError('Expected one non-bank bucket only on true deficit')
        # Periodic snapshots can precede the last withdrawal. Match the
        # actual kit reported by prepareQuestStep before the royal briefing.
        roald = next(i for i, event in enumerate(events) if event['name'] == 'talkToNpc'
                     and event.get('target', {}).get('id') == 648)
        kit = next(e for e in reversed(events[:roald]) if e['name'] == 'quest-loadout-ready')
        pack = Counter()
        for name, quantity in kit['items']:
            pack[name] += quantity
        expected_meal = {'baker': 'Cake', 'bank': 'Shark'}.get(meals[-1]['source'])
        if (not any(i['id'] == 1436 and i['carried'] == 23 for i in kit['supplies'])
                or (expected_meal and pack[expected_meal] != 2)
                or pack['Rune essence'] != 23 or pack['Bucket'] != 1):
            raise RuntimeError('Wrong briefing inventory: ' + str(pack))
        proof.update(meals=meals[-1]['carried'], mealSource=meals[-1]['source'], protected=meals[-1]['retained'],
                     bucketSource=acquired[0]['source'] if acquired else 'bank',
                     briefing=dict(pack=dict(pack), talkTick=events[roald]['before']['tick']))
    return proof


def read_events(log):
    events = []
    for line in log.read_text(errors='replace').splitlines():
        if line.startswith('[rs-activity-audit] {') and line.endswith('}'):
            events.append(json.loads(line.split('] ', 1)[1]))
        elif line.startswith('[pickpocket-demo] {"stage":"quest-loadout-ready"'):
            events.append(dict(name='quest-loadout-ready', **json.loads(line.split('] ', 1)[1])))
    return events


def receipt(case, out, inputs):
    path = out / 'result.json'
    log = out / 'task.log'
    if not path.exists() or not log.exists():
        return
    data = json.loads(path.read_text())
    data.update(case=case, inputs={**data.get('inputs', {}), **inputs}, auditSha256=sha256(log.read_bytes()).hexdigest())
    try:
        if data['status'] == 'PASS':
            data['proof'] = verify_case(case, read_events(log))
    except Exception as error:
        data.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(data, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    args.timeout = None
    args.quest, config = CASES[args.case]
    config['equipment'] = []
    journal, points, _ = BENCH['CASES'][args.quest]
    BENCH['CASES'][args.quest] = journal, points, config
    script = 'the-dig-site' if args.quest == 'dig-permit' else 'priest-in-peril'
    root = BENCH['ROOT']
    inputs = {name: sha256((root / name).read_bytes()).hexdigest() for name in (
        'control/bench/dt-east.py', 'control/bench/dt-lockstep.py', 'control/tasks/quests/' + script + '.ts',
        'control/tasks/quests/toolkit-quest.ts', 'control/tasks/quests/recover-life.ts',
        'control/tasks/quests/shared.ts', 'control/tasks/item-providers.ts', 'control/tasks/quest-meals.ts')}
    if args.case == 'priest-cell':
        inputs['control/bench/priest-cell.mjs'] = sha256((HERE / 'priest-cell.mjs').read_bytes()).hexdigest()
    if args.output.exists():
        parser.error('Use a new private directory')
    try:
        BENCH['run'](args, engine=EastGame)
    finally:
        receipt(args.case, args.output, inputs)


if __name__ == '__main__':
    main()

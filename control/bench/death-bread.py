"""Replay the stocked Death Plateau case with no bread and a 17-coin purse."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a new private output directory')
    args.quest = 'death-plateau'
    args.timeout = None
    _, _, fixture = BENCH['CASES'][args.quest]
    fixture['inventory'] = [i for i in fixture['inventory'] if i['id'] != 2309]
    coins = next(i for i in fixture['inventory'] if i['id'] == 995)
    next(i for i in fixture['bank'] if i['id'] == 995)['count'] += coins['count'] - 17
    coins['count'] = 17
    paths = ('control/bench/death-bread.py', 'control/bench/dt-lockstep.py',
             'control/tasks/quests/death-plateau.ts', 'control/tasks/bread.ts',
             'control/tasks/shop-supply.ts', 'control/tasks/supply-requirements.ts',
             'sdk/actions.ts', 'sdk/actions-helpers.ts')
    inputs = {p: sha256((ROOT / p).read_bytes()).hexdigest() for p in paths}
    try:
        BENCH['run'](args)
    finally:
        result = args.output / 'result.json'
        log = args.output / 'task.log'
        if result.exists() and log.exists():
            receipt = json.loads(result.read_text())
            receipt.update(inputs=inputs, auditSha256=sha256(log.read_bytes()).hexdigest())
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            receipt['bread'] = bread_receipt(events)
            if not receipt['bread']['passed'] and receipt['status'] == 'PASS':
                receipt.update(status='FAIL', error='Expected a single fully funded bread purchase with ten trout preserved')
            result.write_text(json.dumps(receipt, indent=2) + '\n')
    if receipt['status'] != 'PASS':
        raise RuntimeError(receipt['error'])


def bread_receipt(events):
    def count(e, item):
        return sum(i['count'] for i in e.get('inventory', []) if i['id'] == item)

    initial = stock = handoff = None
    funding, purchases = [], []
    for event in events:
        name = event.get('name')
        if name == 'game-snapshot':
            food = dict(tick=event['tick'], bread=count(event, 2309), trout=count(event, 333), coins=count(event, 995))
            if initial is None:
                initial = food
            if purchases and food['bread'] == 10:
                handoff = food
                break
        if name == 'bread-shop-stock' and event.get('source') == 'baker' and stock is None:
            stock = {k: event.get(k) for k in ('price', 'stock', 'coins')}
        if (stock and name == 'requirement-source-outcome' and event.get('itemId') == 995
                and event.get('source') == 'bank' and event.get('acquired', 0) > 0):
            funding.append({k: event.get(k) for k in ('before', 'requested', 'after', 'acquired')})
        if name == 'supply-shop-purchase' and event.get('itemId') == 2309 and event.get('source') == 'baker':
            purchases.append({k: event.get(k) for k in ('before', 'requested', 'acquired', 'coinsSpent')})
    passed = bool(initial and initial['coins'] == 17 and initial['bread'] == 0 and initial['trout'] == 10
                  and stock and stock['coins'] == 17 and stock['stock'] == 10
                  and len(funding) == len(purchases) == 1 and funding[0]['before'] == 17
                  and funding[0]['acquired'] == funding[0]['requested'] == funding[0]['after'] - 17
                  and purchases[0]['before'] == 0 and purchases[0]['requested'] == purchases[0]['acquired'] == 10
                  and 17 < purchases[0]['coinsSpent'] == funding[0]['after']
                  and handoff and handoff['trout'] == 10)
    return dict(passed=passed, initial=initial, initialStock=stock, funding=funding, purchases=purchases, handoff=handoff)


if __name__ == '__main__':
    main()

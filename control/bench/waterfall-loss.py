"""Lose the crossing kit en route to the raft, then recover through the actual shore exit."""
import argparse
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
items = BENCH['items']
KIT = [954, 295, 296, (556, 6), (557, 6), (555, 6)]


def check_purchases(result, actions):
    # Account for each unit kept across death. Item IDs may occupy several slots.
    kept = result['recovery'][-1]['resumed']['inventory']
    bank = result['fixture']['bank']
    needed = {i: max(0, total - sum(item['count'] for item in kept + bank if item['id'] == i))
              for i, total in [(954, 1), (556, 6), (557, 6), (555, 6)]}
    purchases = result['purchases'] = []
    for event in actions:
        if event['name'] not in ('tool-shop-purchase', 'supply-shop-purchase') or event.get('itemId') not in needed:
            continue
        purchases.append({k: event[k] for k in ('source', 'itemId', 'requested', 'acquired', 'coinsSpent')})
        item = event['itemId']
        if not 0 < event['acquired'] <= event['requested'] <= needed[item]:
            raise RuntimeError('Unexpected crossing purchase: ' + str(purchases))
        needed[item] -= event['acquired']
    if any(needed.values()):
        raise RuntimeError('Unresolved deficit: ' + str(needed))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=['bank', 'empty', 'partial'])
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    # Both relic sources check the backpack. Stock two spare kits for the bank case.
    bank = items((954, 2), (295, 2), (296, 2), (556, 12), (557, 12), (555, 12)) if args.case == 'bank' else []
    config = BENCH['fixture'](2557, 3444, items(*KIT), bank, varps={65: 4})
    config['equipment'] = []
    plan = dict(varp=65, value=4, item=296, walking=True, deaths=2 if bank else 1, partial=args.case == 'partial')
    result = run_loss('waterfall-quest', config, plan, args.output, args.seed)
    try:
        for event, life in zip(result['deaths'], result['recovery']):
            if not event['walking'] or [296, 1] not in event['inventory']:
                raise RuntimeError('Expected a death during travel with the urn')
            left = life['resumed']['inventory']
            if bool(left) != plan['partial'] or len(left) == len(event['inventory']):
                raise RuntimeError('Unexpected loss of crossing kit')
        if bank and any(p in result['phases'] for p in ['waterfall-golrie','waterfall-tomb','quest-earn-coins']):
            raise RuntimeError('Repeated banked work')
        actions = [json.loads(line.split('] ', 1)[1]) for line in (args.output / 'task.log').read_text().splitlines()
                   if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        check_purchases(result, actions)
        proof = result['runesPlaced'] = {str(k): 0 for k in (556, 557, 555)}
        for e in actions:
            if e['name'] == 'useItemOnLoc' and e['parameters']['locId'] == 2004:
                proof[str(e['item']['id'])] += 1
        if any(v != 6 for v in proof.values()):
            raise RuntimeError('Expected one of each rune per pillar')
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        (args.output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()

"""Exercise a depleted shop row through the normal quest controller in lockstep."""
import argparse
from contextlib import contextmanager
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
EMPTY = runpy.run_path(str(HERE / 'dt-empty.py'))
BENCH = EMPTY['BENCH']
ROOT = BENCH['ROOT']


# shop, missing row, preferred source, fallback sources, requested quantity
CASES = {
    'tourist-trap': ('shantayshop', 1823, 'shantay-1823', ('buy-and-refill-empty-waterskins',), 2),
    'waterfall-quest': ('adventurershop', 954, 'ardougne', ('khazard', 'arhein'), 1),
    'temple-of-ikov': ('arheinstore', 590, 'arhein', ('ardougne', 'khazard'), 1),
}


class Outage(BENCH['LocalGame']):
    @contextmanager
    def started(self, config):
        with super().started(config) as initial:
            def amounts(stock):
                counts = Counter()
                for item in stock:
                    counts[item['id']] += item['count']
                return counts
            if (amounts(initial['inventory']) != amounts(config['inventory']) or initial['equipment']
                    or initial['player']['hp'] != 99 or any(i['id'] == self.row[1]
                    for i in config['inventory'] + config['bank'])):
                raise RuntimeError('Unexpected inventory, equipment, health or stocked outage item')
            yield initial

    def simulate(self, seed, faults, drop_at):
        super().simulate(seed, faults, drop_at)
        helper = HERE / 'dt-outage.mjs'
        self.prepare_engine(helper, {'RS_BENCH_OUTAGE_ACTOR': self.account,
                                     'RS_BENCH_OUTAGE_ROW': json.dumps(self.row)}, {helper.resolve()})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    args.timeout = None
    if args.output.exists():
        parser.error('Use a new private directory')
    Outage.row = CASES[args.quest][:2]
    journal, points, stocked = BENCH['CASES'][args.quest]
    skills, progress = EMPTY['ENTRIES'][args.quest]
    start = stocked['position']
    config = BENCH['fixture'](start['x'], start['z'], [], [], skills, progress)
    if args.quest == 'temple-of-ikov':
        # Reuse the stocked bow case without its lit candle, forcing the
        # production controller to source both a light and a tinderbox.
        config = dict(stocked, inventory=[i for i in stocked['inventory'] if i['id'] != 33])
    config['equipment'] = []
    BENCH['CASES'][args.quest] = (journal, points, config)
    run = BENCH['run']
    run.__globals__['LocalGame'] = Outage
    try:
        run(args)
    finally:
        if (args.output / 'result.json').is_file():
            review(args.output)


def review(out):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    quest = result['quest']
    shop, item, first, alternatives, quantity = CASES[quest]
    log = out / 'task.log'
    try:
        rows = [json.loads(line.split(' ', 1)[1]) for line in (out / 'engine.log').read_text().splitlines()
                if line.startswith('DT_OUTAGE ')]
        result['outage'] = rows
        if not log.exists():
            return
        lines = log.read_text(errors='replace').splitlines()
        events = [json.loads(line.split('] ', 1)[1]) for line in lines
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
        fields = ('name', 'source', 'itemId', 'before', 'requested', 'after', 'acquired', 'remaining',
                  'outcome', 'reason', 'coinsSpent')
        proofs = result['sources'] = [{k: e[k] for k in fields if k in e} for e in events
                                      if e.get('itemId') in (item, 1831) and e['name'] in (
                                          'requirement-source-outcome', 'tool-shop-purchase', 'supply-shop-purchase')]
        result['phases'] = [e['name'] for e in events if e.get('kind') == 'phase']
        if result['status'] != 'PASS':
            return
        if len(rows) != 1 or (rows[0]['shop'], rows[0]['id'], rows[0]['count']) != (shop, item, 0):
            raise RuntimeError('Expected a single forced stock outage')
        actions = [e for e in proofs if e['itemId'] == item and e['name'] == 'requirement-source-outcome']
        if not any(e['source'] == first and e['acquired'] == 0 and e['requested'] == quantity
                   and ('Zero stock' in str(e.get('reason')) or 'Missing shop row' in str(e.get('reason')))
                   for e in actions):
            raise RuntimeError('Did not observe a failed request at the empty shelf')
        if not any(e['source'] in alternatives and e['acquired'] == quantity and e['remaining'] == 0
                   for e in actions):
            raise RuntimeError('Expected the alternate source to satisfy the exact outstanding need')
        purchases = [e for e in proofs if e['name'].endswith('-purchase')]
        if (len(purchases) != 1 or purchases[0]['itemId'] != (1831 if item == 1823 else item)
                or purchases[0]['acquired'] != quantity or purchases[0]['requested'] != quantity):
            raise RuntimeError('Expected exactly one verified alternate purchase')
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()

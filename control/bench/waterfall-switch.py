"""Exhaust the quoted rope shelf while funding, with the nearest fallback also depleted."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))


class ChangingShelf(BENCH['LocalGame']):
    def simulate(self, seed, faults, drop_at):
        super().simulate(seed, faults, drop_at)
        helper = HERE / 'waterfall-switch.mjs'
        self.prepare_engine(helper, {'RS_BENCH_OUTAGE_ACTOR': self.account}, {helper.resolve()})


def verify(out, inputs):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    try:
        result.setdefault('inputs', {}).update(inputs)
        if result['status'] != 'PASS':
            return
        log = (out / 'task.log').read_bytes()
        result['auditSha256'] = sha256(log).hexdigest()
        quotes = result['ropeQuotes'] = []
        for line in log.decode(errors='replace').splitlines():
            if not line.startswith('[rs-activity-audit] {'):
                continue
            event = json.loads(line.split('] ', 1)[1])
            if event['name'] == 'tool-shop-stock' and event.get('itemId') == 954:
                quotes.append({k: event[k] for k in ('source', 'stock', 'price', 'coins')})
        first, second, third, *rest = quotes
        purchase = result['loadout']['purchase']
        if (first['source'] != 'ardougne' or first['stock'] <= 0 or first['coins'] >= first['price'] or
                second['source'] != 'ardougne' or second['stock'] or second['coins'] < first['price'] or
                third['source'] != 'khazard' or third['stock'] or not rest or
                any(q['source'] != 'arhein' for q in rest) or rest[-1]['stock'] <= 0 or
                purchase['source'] != 'arhein' or purchase['coinsSpent'] != rest[-1]['price']):
            raise RuntimeError('Expected funded Ardougne outage, Khazard outage and one Arhein rope')
    except Exception as exc:
        result.update(status='FAIL', error=str(exc))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a new directory')
    args.quest, args.timeout = 'waterfall-rope', None
    BENCH['CASES'][args.quest][2]['equipment'] = []
    inputs = {p: sha256((BENCH['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/waterfall-switch.py', 'control/bench/waterfall-switch.mjs',
        'control/tasks/shop-supply.ts', 'control/tasks/rope-supply.ts', 'control/tasks/supply-sources.ts')}
    try:
        BENCH['run'](args, engine=ChangingShelf)
    finally:
        if (args.output / 'result.json').exists():
            verify(args.output, inputs)


if __name__ == '__main__':
    main()

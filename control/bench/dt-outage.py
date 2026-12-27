"""Exercise a depleted shop row through the normal quest controller in lockstep."""
import argparse
from collections import Counter
from contextlib import contextmanager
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
    providers = {'tourist-trap': ['desert-supply', 'quests/tourist-trap-supplies'],
                 'waterfall-quest': ['rope-supply', 'rune-supply'],
                 'temple-of-ikov': ['light-source', 'merlin-tools', 'quests/temple-of-ikov-supplies']}
    paths = ['control/bench/dt-' + name for name in ('outage.py', 'outage.mjs', 'lockstep.py', 'empty.py')]
    paths += ['control/tasks/' + name + '.ts' for name in
              ['shop-supply', 'quests/' + args.quest, 'quests/recover-life', 'quests/toolkit-quest',
               'supply-sources', *providers[args.quest]]]
    inputs = {p: sha256((ROOT / p).read_bytes()).hexdigest() for p in paths + ['sdk/actions.ts']}
    try:
        BENCH['run'](args, engine=Outage)
    finally:
        if (args.output / 'result.json').is_file():
            review(args.output, inputs)


def handoff(quest, events):
    # Use SDK observations immediately preceding the actual quest interaction.
    def pack_before(name, target):
        index = next(i for i, e in enumerate(events) if e['name'] == name and e.get('target', {}).get('id') == target)
        # Action records are emitted on return. A snapshot earlier in the
        # log can still have been taken after the action was dispatched.
        started = events[index]['before']['tick']
        state = next(e for e in reversed(events[:index]) if e['name'] == 'game-snapshot' and e['tick'] <= started)
        stock = Counter()
        for entry in state['inventory'] + state['equipment']:
            stock[entry['id']] += entry.get('count', 1)
        return dict(itemCounts=dict(stock), observedTick=state['tick'], actionTick=events[index]['before']['tick'],
                    action=name, target=target)

    if quest == 'tourist-trap':
        proof = pack_before('talkToNpc', 835)
        if any(proof['itemCounts'].get(i) != qty for i, qty in (
                (1823, 2), (1833, 1), (1835, 1), (1837, 1), (2347, 1), (2349, 1), (314, 10))):
            raise RuntimeError('Unexpected Irena kit ' + str(proof))
    elif quest == 'waterfall-quest':
        proof = pack_before('useItemOnLoc', 2020)
        if any(proof['itemCounts'].get(i) != qty for i, qty in (
                (954, 1), (295, 1), (296, 1), (555, 6), (556, 6), (557, 6))):
            raise RuntimeError('Unexpected crossing kit ' + str(proof))
    else:
        # A periodic snapshot can predate both the purchase and ignition.
        # Prove the exact light count at resolution before Lucien, then
        # require independent observation of it before entering the temple.
        lucien = next(i for i, e in enumerate(events) if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 273)
        lit = next(i for i, e in enumerate(events) if e['name'] == 'light-source-lit' and e.get('itemId') == 33)
        proof = pack_before('interactLoc', 1754)
        proof['lucienTick'] = events[lucien]['before']['tick']
        if (proof['itemCounts'].get(33) != 1 or proof['itemCounts'].get(86) != 1 or
                not proof['lucienTick'] <= proof['observedTick'] <= proof['actionTick'] or not any(
                    e['name'] == 'requirement-satisfied' and e.get('goal') == 'Lit light source' and
                    e.get('carried') == 1 and e.get('remaining') == 0 for e in events[lit + 1:lucien])):
            raise RuntimeError('Missing freshly lit candle before Lucien or incomplete temple kit')
        payments = [(e['before'], e['after']) for e in events if e['name'] == 'ikov-winelda-landing']
        if payments != [(20, 0)]:
            raise RuntimeError('Expected exactly one payment of twenty roots')
        proof['winelda'] = payments
    return proof


def review(out, inputs=None):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    if inputs:
        result['inputs'] = inputs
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
                  'outcome', 'reason', 'coinsSpent', 'stock')
        proofs = result['sources'] = [{k: e[k] for k in fields if k in e} for e in events
                                      if (e.get('itemId') == item or (item == 1823 and e.get('itemId') == 1831))
                                      and e['name'] in ('requirement-source-outcome', 'tool-shop-purchase',
                                                        'supply-shop-purchase', 'tool-shop-stock', 'supply-shop-stock')]
        result['phases'] = [e['name'] for e in events if e.get('kind') == 'phase']
        if result['status'] != 'PASS':
            return
        if len(rows) != 1 or (rows[0]['shop'], rows[0]['id'], rows[0]['count']) != (shop, item, 0):
            raise RuntimeError('Expected a single forced stock outage')
        actions = [e for e in proofs if e['itemId'] == item and e['name'] == 'requirement-source-outcome']
        failed = next((e for e in actions if e['source'] == first and e['acquired'] == 0
                       and e['requested'] == quantity and ('Zero stock' in str(e.get('reason'))
                       or 'Missing shop row' in str(e.get('reason')))), None)
        if not failed:
            raise RuntimeError('Did not observe a failed request at the empty shelf')
        complete = next((e for e in actions if e['source'] in alternatives and e['acquired'] == quantity
                         and e['remaining'] == 0), None)
        if not complete:
            raise RuntimeError('Expected the alternate source to satisfy the exact outstanding need')
        purchases = [e for e in proofs if e['name'].endswith('-purchase')]
        if (len(purchases) != 1 or purchases[0]['itemId'] != (1831 if item == 1823 else item)
                or purchases[0]['acquired'] != quantity or purchases[0]['requested'] != quantity
                or not proofs.index(failed) < proofs.index(purchases[0]) < proofs.index(complete)):
            raise RuntimeError('Expected exactly one verified alternate purchase after the stock outage')
        result['handoff'] = handoff(quest, events)
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()

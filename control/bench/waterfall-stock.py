"""Replay the Waterfall resume case at Betty's depleted earth rune price.

Run python3 control/bench/waterfall-stock.py <new-private-directory>.
The engine fixture sets one shelf count. All purchases use normal shop scripts.
"""
import argparse
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']

# Keep the fixture isolated from both the controller and the gateway.
ENGINE_FIXTURE = """
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_BETTY_ACTOR: actor } = process.env;
if (!/^sp[0-9a-f]{9}$/.test(actor ?? '') || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !process.env.RS_BENCH_SIM) throw Error('Expected a disposable lockstep world.');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const timer = setInterval(() => {
    if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
    clearInterval(timer);
    const shop = InvType.getByName('magicshop');
    const slot = shop?.stockobj?.indexOf(557);
    if (slot !== 3 || shop.stockcount[slot] !== 1000 || !shop.stockrate) throw Error('Unexpected Betty inventory.');
    shop.stockrate[slot] = 0;
    World.getInventory(shop.id).set(slot, { id: 557, count: 383 });
    console.log('BETTY_EARTH_STOCK', JSON.stringify({ stock: 383, tick: World.currentTick }));
}, 15);
timer.unref();
"""


class DepletedShopGame(BENCH['LocalGame']):
    @contextmanager
    def started(self, config):
        with super().started(config) as initial:
            player = initial['player']
            observed = {i['id']: i['count'] for i in initial['inventory']}
            expected = {i['id']: i['count'] for i in config['inventory']}
            if (observed != expected or len(initial['inventory']) != 7 or initial['equipment'] or
                    (player['worldX'], player['worldZ'], player['level'], player['hp']) != (3012, 3257, 0, 99)):
                raise RuntimeError('Unexpected starting pack, equipment, health or position')
            yield initial

    def simulate(self, seed, faults, drop_at):
        super().simulate(seed, faults, drop_at)
        helper = self.directory / 'betty-stock.ts'
        helper.write_text(ENGINE_FIXTURE)
        self.prepare_engine(helper, {'RS_BENCH_BETTY_ACTOR': self.account}, {helper.resolve()})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    args.quest, args.timeout = 'waterfall-resume', None
    if args.output.exists():
        parser.error('Use a new private directory')
    # Reuse the production script, journal, loadout and reload assertions of
    # the normal resume case. Only this private runpy instance is modified.
    items = BENCH['items']
    pack = items(954, (556, 6), (557, 4), (555, 6), (995, 8), 295, 296)
    # The live frame establishes the pack. Supply a bank balance for the
    # shortfall without providing any more earth runes or another rope.
    fixture = BENCH['fixture'](3012, 3257, pack, items((995, 1000)), BENCH['NOMAD'], {65: 4})
    fixture['equipment'] = []
    BENCH['CASES'][args.quest] = (7350, 1, fixture)
    run = BENCH['run']
    run.__globals__['LocalGame'] = DepletedShopGame
    inputs = {p: sha256((ROOT / p).read_bytes()).hexdigest() for p in
              ('control/bench/waterfall-stock.py', 'control/tasks/shop-supply.ts', 'control/tasks/rune-supply.ts')}
    try:
        run(args)
    finally:
        path = args.output / 'result.json'
        log = args.output / 'task.log'
        if path.exists() and log.exists():
            result = json.loads(path.read_text())
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            quotes = [{k: e[k] for k in ('source', 'itemId', 'stock', 'price', 'displayed', 'coins', 'requested') if k in e}
                      for e in events if e.get('name') == 'supply-shop-stock' and e.get('itemId') == 557]
            purchases = [{k: e[k] for k in ('source', 'itemId', 'requested', 'acquired', 'coinsSpent')}
                         for e in events if e.get('name') == 'supply-shop-purchase']
            result['inputs'].update(inputs)
            result.update(stockFixture={'shop': 'magicshop', 'itemId': 557, 'base': 1000, 'stock': 383, 'restock': False},
                          quotes=quotes, attempts=purchases, auditSha256=sha256(log.read_bytes()).hexdigest())
            if result['status'] == 'PASS' and not (
                    quotes and quotes[0]['stock'] == 383 and quotes[0]['coins'] == 8 and
                    quotes[0]['price'] == 24 and quotes[-1]['coins'] >= 48 and
                    purchases == [dict(source='betty', itemId=557, requested=2, acquired=2, coinsSpent=48)]):
                result.update(status='FAIL', failure='Expected Betty to sell two earth runes for 48 coins after funding.')
            path.write_text(json.dumps(result, indent=2) + '\n')
    if result['status'] != 'PASS':
        raise RuntimeError(result['failure'])


if __name__ == '__main__':
    main()

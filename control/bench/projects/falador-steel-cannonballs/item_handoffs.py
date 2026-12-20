"""Verify a registered supply source through the next Falador load on a disposable world."""
import json
from pathlib import Path
import secrets
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
import local_game
from suite import require, write
from support import BAR, COAL, COINS, IRON, MOULD, PICK, check_reload, events, seed_config, start, stock
from resolver_build import MELEE, start_resolver
from load_supplies import CASTLE, NOTES, coins, dispatched, mine, purchase
from dialogue import replacement

CASES = {
    'bronze': dict(product='steel', skills={'Smithing': 1}, bank={2349: 1, 436: 1, 438: 1}),
    'pickaxe': dict(product='steel', bank={}),
    'storage': dict(product='cannonballs', bank={COAL: 2, MOULD: 1}, inventory={COAL: 2}),
    'ores': dict(product='steel', skills={'Mining': 30}, target=2, bank={PICK: 1, IRON: 1, COAL: 1}),
    'unfunded': dict(product='cannonballs', target=4, bank={BAR: 1}, varps={'0': 11}),
    'shop': dict(product='cannonballs', target=4, bank={BAR: 1, COINS: 1}, varps={'0': 11}),
    'replacement': dict(product='cannonballs', target=4, inventory={NOTES: 1}, bank={BAR: 1}, varps={'0': 10}),
}


def run(name):
    case = {'steps': ['load'], 'fixture': {'start': 'bank', **CASES[name]}}
    config = seed_config(case)
    if name == 'pickaxe':
        config['position'] = dict(x=3092, z=3243, level=0)  # Draynor bank, no toll required
    directory = Path(tempfile.mkdtemp(prefix='item-' + name + '-')).resolve()
    print(directory, flush=True)
    local_game.TICK_MS = 100
    game = local_game.LocalGame(ROOT, ROOT, str(Path(shutil.which('bun')).resolve()), directory, None,
                                'sp' + secrets.token_hex(5)[:9])
    journal = directory / 'dialogue.jsonl'
    opts = {} if name != 'replacement' else {
        'preload': [HERE / 'dialogue-change.ts'],
        'env': {'RS_BENCH_DIALOGUE': str(journal), 'RS_BENCH_ADVANCE': '0'},
    }
    with start_resolver(game, config) as initial:
        if name == 'bronze':
            require(game.start_script(HERE / 'item-storage.ts', env={'RS_BENCH_BRONZE': '1'}).wait() == 0,
                    'Bronze acquisition failed')
            trace = events(game)
            plans = [e['plan'] for e in trace if e.get('name') == 'item-acquisition']
            require(len(plans) == 1 and plans[0]['provider'] == 'bronze' and
                    plans[0]['deficits'] == [dict(itemId=2349, banked=1, carried=0, missing=1)], 'Wrong bar deficit')
            loads = [e for e in trace if e.get('name') == 'bronze-load']
            require(len(loads) == 1 and loads[0]['pairs'] == 1 and not loads[0]['bars'], 'Incorrect load')
            require(not dispatched(trace, 'shopBuy') and len(dispatched(trace, 'bankWithdraw')) == 2, 'Extra work')
            live = game.state()
            require(initial['player']['lifeId'] == live['player']['lifeId'], 'Life changed')
            saved = game.reload()
            reload = check_reload(game, case, live, saved)
            require(reload['bag'] == reload['bank'] == stock({2349: 1}), 'Expected one new bar and one stored')
            smithing = next(s for s in saved['skills'] if s['name'] == 'Smithing')
            require(smithing['experience'] > 0, 'Missing smelting XP')
            write(directory / 'result.json', dict(case=name, tickMs=local_game.TICK_MS, melee=MELEE,
                  seed=config, plan=plans[0], ores=loads[0]['ores'], smithing=smithing, reloaded=reload))
            print(name, 'passed', flush=True)
            return
        if name == 'pickaxe':
            require(game.start_script(HERE / 'item-storage.ts', env={'RS_BENCH_TOOL': '1'}).wait() == 0,
                    'Pickaxe handoff failed')
            trace = events(game)
            plans = [e['plan'] for e in trace if e.get('name') == 'item-acquisition']
            require([p['provider'] for p in plans] == ['pickaxe'], 'Expected exactly one replacement decision')
            pickups = dispatched(trace, 'pickupItem')
            require(len(pickups) == 1 and not dispatched(trace, 'shopBuy'), 'Expected a single free pickup')
            pickup = pickups[0]['parameters']
            require(pickup['itemId'] == PICK and [pickup['x'], pickup['z'], pickups[0]['before']['player']['plane']]
                    == CASTLE, 'Expected a bronze pickaxe at the castle landing')
            live = game.state()
            require(initial['player']['lifeId'] == live['player']['lifeId'], 'Life changed')
            reload = check_reload(game, case, live, game.reload())
            require(reload['bag'] == stock({PICK: 1}) and not reload['bank'], 'Expected one carried pickaxe')
            write(directory / 'result.json', dict(case=name, tickMs=local_game.TICK_MS, melee=MELEE,
                  seed=config, plan=plans[0], pickup=pickup, pickupTick=pickups[0]['before']['tick'], reloaded=reload))
            print(name, 'passed', flush=True)
            return
        if name == 'storage':
            require(game.start_script(HERE / 'item-storage.ts').wait() == 0, 'Storage handoff failed')
            trace = events(game)
            actions = [e['name'] for e in trace if e['kind'] == 'action' and e.get('outcome') == 'dispatched'
                       and e['name'] in ('bankDeposit', 'bankWithdraw')]
            require(actions == ['bankDeposit', 'bankWithdraw'], 'Missing transfer or duplicate on satisfied rerun')
            require(not any(e.get('name') == 'item-acquisition' for e in trace), 'Unexpected external acquisition')
            live = game.state()
            reload = check_reload(game, case, live, game.reload())
            require(reload['bag'] == stock({COAL: 1, MOULD: 1}) and reload['bank'] == stock({COAL: 3}),
                    'Expected three banked coal, one carried coal and one carried mould')
            write(directory / 'result.json', dict(case=name, tickMs=local_game.TICK_MS, melee=MELEE,
                  seed=config, actions=actions, reloaded=reload))
            print(name, 'passed', flush=True)
            return
        require(start(game, case, **opts).wait() == 0, 'Check task.log for controller failure')
        trace = events(game)
        plans = [e['plan'] for e in trace if e.get('name') == 'item-acquisition']
        funding = [p for p in plans if p['provider'] == 'coins']
        plans = [p for p in plans if p['provider'] != 'coins']
        require(len(funding) == int(name == 'unfunded'), 'Unexpected coin acquisition count')
        loads = [e for e in trace if e.get('name') == 'falador-handoff']
        require(len(plans) == 1 and len(loads) == 1 and loads[0]['step'] == 'load', 'Expected one acquisition and load')
        live = game.state()
        require(initial['player']['lifeId'] == live['player']['lifeId'] and not live['player']['isDead'], 'Life changed')
        reload = check_reload(game, case, live, game.reload())
        require(stock(loads[0]['bag']) == reload['bag'] and stock(loads[0]['bank']) == reload['bank'],
                'Load changed on reload')
        plan = plans[0]
        missing = {d['itemId']: d['missing'] for d in plan['deficits']}
        if name == 'ores':
            require(plan['provider'] == 'mine' and missing == {IRON: 1, COAL: 3}, 'Incorrect ore deficits')
            proof = {ore: mine(trace, ore) for ore in (IRON, COAL)}
            require({ore: row['count'] for ore, row in proof.items()} == missing, 'Incorrect mined amounts')
            require(reload['bag'] == stock({IRON: 2, COAL: 4}) and reload['bank'][PICK] == 1, 'Incorrect steel kit')
            tools = [e for e in trace if e.get('name') == 'mining-tool-source']
            require([(e['source'], e['itemId']) for e in tools] == [('bank', PICK)], 'Expected one banked pickaxe')
            proof['tool'] = dict(source='bank', itemId=PICK)
            require(not reload['bank'][IRON] and not reload['bank'][COAL], 'Excess mining')
        else:
            require(plan['provider'] == 'ammo-mould' and missing == {MOULD: 1}, 'Incorrect mould deficit')
            if name in ('shop', 'unfunded'):
                proof = purchase(trace, initial)
                proof['funding'] = coins(trace, 'bank' if name == 'shop' else 'citizens', proof['clickTick'])
                if funding:
                    proof['goal'] = funding[0]
                    require(funding[0]['deficits'] == [dict(itemId=COINS, carried=0, banked=0, missing=1)],
                            'Expected precisely one missing coin')
                require(reload['bank'] == stock({COINS: 2} if funding else {}), 'Unexpected balance after purchase')
            else:
                rows = [json.loads(line) for line in journal.read_text().splitlines()]
                proof = replacement(initial, trace, rows, 'carried')
                require(reload['bank'] == stock({NOTES: 1}), 'Missing protected notes')
            require(reload['bag'] == stock({BAR: 1, MOULD: 1}), 'Incorrect casting kit')
        require(name in ('shop', 'unfunded') or not dispatched(trace, 'shopBuy'), 'Unexpected purchase')
        write(directory / 'result.json', dict(case=name, tickMs=local_game.TICK_MS, melee=MELEE, seed=config,
              plan=plan, proof=proof, loadTick=loads[0]['tick'], reloaded=reload))
        print(name, 'passed', flush=True)


if __name__ == '__main__':
    run(sys.argv[1])

"""Separate disposable client for genuine pickaxe contention and the resulting evidence."""
import json
from pathlib import Path
import shutil
import time

import local_game as local
from suite import require, write
from pickaxe_rolls import contested

HERE = Path(__file__).resolve().parent
# Tables and a crate occupy three ground-item tiles. Start the rival on their open side.
ADJACENT = {(2963,3216): (2964,3216), (3081,3429): (3082,3429), (3009,3342): (3009,3341)}


def rival_config(target):
    x, z = target['x'], target['z']
    x, z = ADJACENT.get((x,z), (x,z))
    return dict(position=dict(x=x, z=z, level=target['level']), inventory=[], equipment=[], bank=[], coins=0,
                skills={'Defence':70, 'Hitpoints':70})


def _rival(game, target, directory):
    rival = local.LocalGame(game.candidate, game.engine, game.bun, directory, None, 'rp' + game.account[2:])
    rival.gateway_port = game.gateway_port
    for key in ('SERVER', 'GATEWAY_URL'):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600, exist_ok=False)
    rival.bot_env.write_text(''.join(f'{k}={v}\n' for k,v in rival.task_env.items()))
    save = game.profile_dir / (rival.account + '.sav')
    config = rival_config(target)
    write(directory / 'seed.json', config)
    try:
        seed = rival._spawn([game.bun, local.TOOLS / 'seed.ts', game.candidate, save, directory / 'seed.json'],
                            game.candidate, {}, 'seed.log')
        require(seed.wait() == 0, 'Rival seed failed')
        initial = rival.attach('lite.log')
        require(not initial['inventory'] and not initial['equipment'] and
                [initial['player'][k] for k in ('worldX','worldZ','level')] == list(config['position'].values()),
                'Wrong rival start')
        proc = rival.start_script(HERE/'pickaxe-rival.ts', env={'HEROES_PICKAXE_WORLD': json.dumps(target)})
        require(proc.wait() == 0, 'Rival could not claim the map item')
        live = rival.state()
        require(live and live['inGame'] and not live['player']['isDead'] and
                live['player']['lifeId'] == initial['player']['lifeId'] and
                [(i['id'],i['count']) for i in live['inventory']] == [(target['itemId'],1)], 'Wrong rival gain')
        lines = (directory/'task.log').read_text().splitlines()
        def records(prefix):
            return [json.loads(s[len(prefix):]) for s in lines if s.startswith(prefix)]
        evidence, = records('[heroes-rival] ')
        dispatch, = [e for e in records('[rs-activity-audit] ') if e['kind']=='action' and e['name']=='pickupItem']
        require(evidence['lifeId'] == live['player']['lifeId'] and
                initial['tick'] <= evidence['startTick'] <= dispatch['before']['tick'] <= evidence['tick'] <= live['tick'],
                'Inconsistent rival lifetime')
        return dict(evidence, dispatch=dispatch)
    finally:
        for proc in reversed(rival.processes):
            local.stop(proc)
        rival.bot_env.unlink(missing_ok=True)
        shutil.rmtree(directory/'cache', ignore_errors=True)


def exercise(game, target, script, env, preloads):
    directory = (game.directory/'rival').resolve()
    directory.mkdir(mode=0o700)
    drop = contested(target['kind'], target['itemId'])
    if drop:
        env = dict(env, HEROES_CRAB_ITEM=str(target['itemId']))
        preloads = [*preloads, HERE/'pickaxe-crab.ts']
    task = game.start_script(script, env=dict(env, HEROES_PICKAXE_DIR=str(directory)), preload=preloads)
    while not (directory/'claim').exists():
        require(task.poll() is None and game.lite.poll() is None, 'Quest stopped before the rival could act')
        time.sleep(0.05)
    if drop:
        while not (directory/'public').exists():
            require(task.poll() is None and game.lite.poll() is None, 'Race stopped before public reveal')
            time.sleep(0.05)
        tile = json.loads((directory/'claim').read_text())
        require(tile == json.loads((directory/'public').read_text()) and tile['level']==0 and
                tile['itemId']==target['itemId'] and (tile['x'],tile['z']) not in ((2672,3728),(2770,4515)),
                'Selected different loot or the static iron spawn')
        target = dict(target, **tile)
    rival = _rival(game, target, directory)
    (directory/'taken').touch(exist_ok=False)
    return task.wait(), rival


def verify_engine(target, engine):
    names = ['public', 'rival-ready', 'contested', 'absent', 'respawned', 'acquired']
    require([e['event'] for e in engine] == names, 'Incomplete map lifecycle')
    require(all(e['name'] == 'heroes-pickaxe-respawn' and e['stage'] == 1 and
                all(e[k] == target[k] for k in ('itemId','x','z','level')) for e in engine), 'Wrong map item')
    require(all(type(e['tick']) is int for e in engine) and
            all(a['tick'] < b['tick'] for a,b in zip(engine,engine[1:])), 'Map phases out of order')
    public, ready, contested, absent, available, acquired = engine
    require(all(e['nearby'] for e in engine[1:]) and ready['other'] == 0 and contested['other'] == 1,
            'Rival did not win the first pickup')
    require([e['held'] for e in engine] == [0,0,0,0,0,1], 'Wrong quest inventory gain')
    require(all(e['active'] == e['available'] for e in engine) and
            [e['available'] for e in engine] == [True,True,False,False,True,False], 'Not a public respawn')
    require(contested['left'] > absent['left'] > 0 and acquired['left'] > 0 and available['left'] == -1 and
            contested['lifecycleTick'] == absent['lifecycleTick'] < available['lifecycleTick'] <
            acquired['lifecycleTick'], 'No native respawn interval')


def verify_spawn(target, events, start, receipt, life_id):
    def named(name, **fields):
        return [e for e in events if e['name'] == name and all(e.get(k) == v for k,v in fields.items())]

    def exact(e):
        return all(e.get(k) == target[k] for k in ('itemId','x','z','level'))

    def dispatched(action):
        return (action['kind'] == 'action' and action['name'] == 'pickupItem' and action['outcome'] == 'dispatched'
                and all(action['parameters'][k] == target[k] for k in ('itemId','x','z'))
                and action['before']['player']['plane'] == target['level'])

    engine = named('heroes-pickaxe-respawn')
    verify_engine(target, engine)
    rival, = named('heroes-pickaxe-rival')
    require(exact(rival) and rival['before'] == 0 and rival['after'] == 1 and dispatched(rival['dispatch']),
            'Wrong rival claim')
    scans = named('heroes-pickaxe-scan')
    require(len(scans) >= 2 and all(exact(s) and s['lifeId'] == life_id and
            s['position'][2] == target['level'] and max(abs(s['position'][0]-target['x']),
                abs(s['position'][1]-target['z'])) <= 2 for s in scans), 'Wrong scan, life or floor')
    require(all(s['seen'] == 0 for s in scans[:-1]) and scans[-1]['seen'] == 1 and
            (scans[-1].get('reachable') is not False or
             ((target['x'],target['z']) in ADJACENT and target['itemId']==1265 and target['level']==0 and
              max(abs(scans[-1]['position'][0]-target['x']),abs(scans[-1]['position'][1]-target['z']))==1)), 'Need a real absence then the exact respawn')
    source = 'spawn-' + str(target['x']) + '-' + str(target['z'])
    failed = named('requirement-source-outcome', goal='pickaxe', itemId=target['itemId'], source=source, outcome='failed')
    require(len(failed) == len(scans)-1 and all(f.get('reason') == 'Error: Missing or unreachable pickaxe spawn' and
            f['before'] == f['after'] == f['acquired'] == 0 and f['remaining'] == 1 and
            f['state']['tick'] <= scans[n]['tick'] <= f['resultState']['tick'] < scans[n+1]['tick']
            for n,f in enumerate(failed)), 'Missing failed source evidence')
    action, = named('pickupItem', kind='action')
    pickup, = named('pickaxe-pickup')
    require(dispatched(action) and exact(pickup) and pickup['received'] == 1 and receipt['source'] == source and
            receipt['itemId'] == target['itemId'] and receipt['carried'] == 1 and
            start <= scans[0]['tick'] < scans[-1]['tick'] <= action['before']['tick'] <=
            action['after']['tick'] <= receipt['tick'], 'Missing correct same-run pickup')
    return dict(rival=rival, engine=engine, firstScan=scans[0], firstMiss=failed[0], misses=len(failed),
                respawnScan=scans[-1], action=action, pickup=pickup)

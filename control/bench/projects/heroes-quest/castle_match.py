"""A real two-player Castle Wars draw in a private I02 world."""
from collections import Counter
import json
from pathlib import Path
import shutil

import local_game as local
from suite import require, write

HERE = Path(__file__).resolve().parent
HERO = (2438,3096,0)
RIVAL = (2438,3082,0)
TABLE = (2425,3077,0)
LOBBY = (2441,3090,0)


def tile(state):
    return tuple(state['player'][k] for k in ('worldX','worldZ','level'))


def near(position, centre, radius):
    return position[2]==centre[2] and max(abs(position[0]-centre[0]),abs(position[1]-centre[1])) <= radius


def count(items):
    out = Counter()
    for item in items:
        out[item['id']] += item['count']
    return out


def setup_log(path, first, hero):
    lines = path.read_text().splitlines()

    def records(prefix):
        return [json.loads(s[len(prefix):]) for s in lines if s.startswith(prefix)]

    sequence = records('[heroes-castle] ')
    steps = ['waiting','active','barrier','stairs','table'] if hero else ['waiting','active','draw']
    require([e['step'] for e in sequence]==steps and all(e['lifeId']==first['player']['lifeId'] for e in sequence)
            and first['tick']<=sequence[0]['tick'] and all(a['tick']<b['tick'] for a,b in zip(sequence,sequence[1:])),
            'Unconfirmed Castle Wars setup or changed life')
    expected = [(4387,2436,3096),(4469,2422,3076),(4415,2419,3080)] if hero else [(4388,2436,3082)]
    audit = [e for e in records('[rs-activity-audit] ') if e['kind']=='action' and e.get('outcome')=='dispatched']
    clicks = [e for e in audit if e['name']=='interactLoc']
    require([tuple(e['parameters'][k] for k in ('locId','x','z','optionIndex')) for e in clicks]==
            [(*entry,1) for entry in expected] and
            not any(e['name'] in ('pickupItem','bankWithdraw','interactNpc','interactPlayer') for e in audit),
            'Unexpected prior-task dispatch or early table claim')
    require(first['tick']<=clicks[0]['before']['tick']<=sequence[0]['tick'] and
            near(sequence[0]['tile'],(2381,9489,0) if hero else (2422,9524,0),7) and
            near(sequence[1]['tile'],(2427,3076,1) if hero else (2372,3131,1),4) and
            all(e['cloak']==(4041 if hero else 4042) and e['ticket']==0 for e in sequence if e['step']!='draw'),
            'Wrong portal, team, waiting room, or spawn')
    if hero:
        require(sequence[1]['tick']<=clicks[1]['before']['tick']<=sequence[2]['tick']<=
                clicks[2]['before']['tick']<=sequence[3]['tick'] and
                [tuple(e['tile']) for e in sequence[2:]]==[(2422,3076,1),(2419,3077,0),TABLE],
                'Wrong barrier, stair landing or supply room')
    else:
        require(near(sequence[2]['tile'],LOBBY,2) and sequence[2]['cloak']==0 and sequence[2]['ticket']==1,
                'Rival did not receive a lobby draw')
    return dict(steps=sequence,clicks=clicks)


def exercise(game, case, initial, script, env, preloads):
    """Prior scripts use game actions only. Start the normal controller once, beside the untouched table."""
    require(case['id']=='i1265-castle-wars' and case['steps']==['ice-kit'] and tile(initial)==HERO and
            not initial['equipment'] and not count(initial['inventory'])[1265], 'Unexpected Castle Wars row')
    directory = (game.directory/'rival').resolve()
    directory.mkdir(mode=0o700)
    rival = local.LocalGame(game.candidate,game.engine,game.bun,directory,None,'rp'+game.account[2:])
    rival.gateway_port = game.gateway_port
    for key in ('SERVER','GATEWAY_URL'):
        rival.task_env[key] = game.task_env[key]
    rival.bot_env.touch(mode=0o600,exist_ok=False)
    rival.bot_env.write_text(''.join(f'{k}={v}\n' for k,v in rival.task_env.items()))
    rival_save = game.profile_dir / (rival.account + '.sav')
    config = dict(position=dict(zip(('x','z','level'),RIVAL)),inventory=[],equipment=[],bank=[],coins=0,
                  skills={'Defence':70,'Hitpoints':70})
    write(directory/'seed.json',config)
    try:
        seed = rival._spawn([game.bun,local.TOOLS/'seed.ts',game.candidate,rival_save,directory/'seed.json'],
                            game.candidate,{},'seed.log')
        require(seed.wait()==0,'Rival seed failed')
        first = rival.attach('lite.log')
        require(tile(first)==RIVAL and not first['inventory'] and not first['equipment'],'Unexpected rival start')
        opponent = rival.start_script(HERE/'castle-match.ts')
        prior = game.start_script(HERE/'castle-match.ts',log='castle-entry.log')
        require(prior.wait()==0 and opponent.poll() is None,'Could not reach the table in a paired match')
        ingress = setup_log(game.directory/'castle-entry.log',initial,True)
        table = game.wait_for_state(lambda s: tile(s)==TABLE and s['tick']>=ingress['steps'][-1]['tick'])
        require(table['inGame'] and table['player']['lifeId']==initial['player']['lifeId'] and
                table['questJournal']==initial['questJournal'] and table['questPoints']==initial['questPoints'] and
                count(table['inventory'])==count(initial['inventory']) and count(table['equipment'])==Counter({4041:1}) and
                any(l['id']==4464 and l['x']==2426 and l['z']==3077 and l['level']==0 and l.get('reachable')!=False
                    for l in table['nearbyLocs']), 'Unconfirmed unchanged quest kit and active table')
        task = game.start_script(script,env=env,preload=preloads)
        code = task.wait()
        require(code==0 and opponent.wait()==0,'Controller or rival failed to finish the real match')
        away = setup_log(directory/'task.log',first,False)
        live = rival.wait_for_state(lambda s: s['tick']>=away['steps'][-1]['tick'])
        require(live['inGame'] and live['player']['lifeId']==first['player']['lifeId'] and
                near(tile(live),LOBBY,2) and not live['equipment'] and count(live['inventory'])==Counter({4067:1}),
                'Unconfirmed live opposing ticket and lobby exit')
        return code, dict(name='heroes-castle-clients',hero=ingress,rival=away,tableTick=table['tick'])
    finally:
        for proc in reversed(rival.processes):
            local.stop(proc)
        rival.bot_env.unlink(missing_ok=True)
        shutil.rmtree(directory/'cache',ignore_errors=True)


def verify_match(named, initial, final, gain):
    clients, = named('heroes-castle-clients')
    traces = named('heroes-castle-match')
    require([e['event'] for e in traces]==['warmup','started','ready','acquired','late','ended'] and
            all(e['players']==2 and e['stage']==1 and not e['opponent']['pick'] for e in traces) and
            all(a['tick']<b['tick'] for a,b in zip(traces,traces[1:])), 'Incomplete native two-player match')
    warmup, started, ready, acquired, late, ended = traces
    require(0<warmup['clock']<100 and 100<started['clock']<120 and 480<=late['clock']<=500 and
            all(100<e['clock']<=500 for e in traces[1:-1]) and ended['clock']<100 and
            started['session']>0 and all(e['session']==started['session'] for e in traces[1:]) and
            1980<=ended['tick']-started['tick']<=2020,
            'Wrong judge progression, match duration or game identity')
    require(all((e['hero']['team'],e['hero']['sara'],e['hero']['zam'])==(0,1,0) and
                (e['opponent']['team'],e['opponent']['sara'],e['opponent']['zam'])==(1,0,1) and
                not e['hero']['ticket'] and not e['opponent']['ticket'] for e in traces[:-1]) and
            near(warmup['hero']['tile'],(2381,9489,0),7) and near(warmup['opponent']['tile'],(2422,9524,0),7) and
            near(started['hero']['tile'],(2427,3076,1),4) and near(started['opponent']['tile'],(2372,3131,1),4),
            'Missing waiting-room or starting-room evidence')
    require([e['hero']['pick'] for e in traces]==[0,0,0,1,1,1] and
            all(tuple(e['hero']['tile'])==TABLE for e in (ready,acquired,late)) and
            all(near(p['tile'],LOBBY,2) and p['ticket']==1 and not p['sara'] and not p['zam']
                for p in (ended['hero'],ended['opponent'])), 'No retained tool and draw at the lobby')
    click, = [e for e in named('interactLoc',kind='action',outcome='dispatched')
              if e['parameters'].get('locId')==4464]
    require([click['parameters'][k] for k in ('x','z','optionIndex')]==[2426,3077,1] and
            [click['before']['player'][k] for k in ('x','z','plane')]==list(TABLE) and
            clients['tableTick']<=gain['state']['tick']<=click['before']['tick']<=gain['resultState']['tick'] and
            near(tuple(gain['resultState']['player'][k] for k in ('x','z','plane')),LOBBY,2) and
            not gain.get('reason') and not named('pickupItem',kind='action',outcome='dispatched') and
            not named('bankWithdraw',kind='action',outcome='dispatched'), 'Table acquisition was not isolated')
    expected = count(initial['inventory'])
    expected.update([1265,4067])
    require(count(final['inventory'])==expected and not final['equipment'], 'Wrong saved pickaxe, ticket or supplies')
    return dict(clients=clients,judge=traces,table=click)

"""Replay the empty-bank partial-loss food observation gap without the earlier quest steps."""
import argparse
from collections import Counter
import json
from pathlib import Path
import secrets
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'script-project'))
from local_game import LocalGame, TICK_MS, digest
from main import revision
from heroes_seeds import make_seed
from world import saved_stage

CANDIDATE = HERE.parents[3]
SCRIPT = HERE.relative_to(CANDIDATE) / 'stale-food-replay.ts'
START = dict(worldX=3017, worldZ=3237, level=0)
ITEMS = Counter({1265: 1, 379: 3})
ERROR = 'Food acquisition requires fresh state from the same living player.'


def inventory(state):
    out = Counter()
    for item in state['inventory']:
        out[item['id']] += item['count']
    return out


def seed():
    config = make_seed('phoenix')
    config['varps'][188] = 1
    config['skills']['Thieving'] = 70
    config['position'] = dict(x=START['worldX'], z=START['worldZ'], level=START['level'])
    config['inventory'] = [dict(id=item, count=1) for item, n in ITEMS.items() for _ in range(n)]
    config['coins'] = 272
    return config


def state_frame(state):
    player = state['player']
    assert state['inGame'] and not player['isDead'] and player['hp'] > 0
    assert state['questJournal']['7363'] == 'in-progress' and state['questPoints'] == 55
    return dict(tick=state['tick'], life=player['lifeId'], tile=[player[k] for k in START],
                inventory=dict(inventory(state)), questPoints=55, journal='in-progress')


def one(events, name):
    row, = [e for e in events if e['name'] == name]
    return row


def run(args):
    output = args.output.resolve()
    output.mkdir(mode=0o700)
    bun = shutil.which('bun')
    assert bun, 'Bun is required'
    game = LocalGame(CANDIDATE, args.engine.resolve(), bun, output, None, 'sp' + secrets.token_hex(5)[:9])
    receipt = dict(candidate=revision(CANDIDATE), engine=revision(game.engine), tickMs=TICK_MS, mode=args.mode)
    with game.started(seed()) as initial:
        opening = state_frame(initial)
        assert opening['tile'] == list(START.values()) and inventory(initial) == ITEMS + Counter({995: 272})
        code = game.start_script(SCRIPT).wait()
        prefix = '[rs-activity-audit] '
        events = [json.loads(line[len(prefix):]) for line in (output / 'task.log').read_text().splitlines()
                  if line.startswith(prefix)]
        gap = one(events, 'heroes-food-stale-injected')
        assert gap['lifeId'] == opening['life'] and gap['ageMs'] > 10_000
        assert gap['frozenTick'] < gap['paidTick'] and (gap['before'], gap['after']) == (272, 275)
        assert inventory(gap['state']) == ITEMS + Counter({995: 275})
        live = game.state()
        assert state_frame(live)['life'] == opening['life']
        receipt.update(initial=opening, stimulus={k: gap[k] for k in ('frozenTick', 'paidTick', 'before', 'after', 'ageMs')},
                       observed=state_frame(live), seedSha256=digest(output / 'initial.sav'),
                       auditSha256=digest(output / 'task.log'), exit=code)
        if args.mode == 'baseline':
            assert code == 1 and one(events, 'heroes-food-stale-exit')['message'] == ERROR
            assert not any(e['name'] == 'heroes-food-stale-handoff' for e in events)
            receipt.update(outcome='reproduced', error=ERROR)
        else:
            assert code == 0
            release = one(events, 'heroes-food-stale-released')
            waiting = one(events, 'food-observation-gap')
            resumed = one(events, 'food-observation-resumed')
            ready = one(events, 'heroes-food-stale-handoff')
            assert events.index(gap) < events.index(waiting) < events.index(release) < events.index(resumed)
            assert events.index(resumed) < events.index(ready)
            assert opening['life'] == release['lifeId'] == resumed['lifeId'] == ready['lifeId']
            assert resumed['tick'] >= release['tick'] > gap['paidTick']
            assert inventory(release['state']) == ITEMS + Counter({995: 275})
            subsequent = events[events.index(gap)+1:]
            assert not any(e['kind'] == 'action' and e['outcome'] == 'dispatched'
                           for e in events[events.index(gap)+1:events.index(release)])
            assert not any(e['name'] == 'interactNpc' and e.get('option', '').lower() == 'pickpocket' and
                           e['outcome'] == 'dispatched' for e in subsequent)
            choices = [e for e in subsequent if e['name'] == 'food-acquisition']
            choice, = choices
            assert events.index(resumed) < events.index(choice) < events.index(ready)
            assert choice['source'] == 'baker' and (choice['before'], choice['requested']) == (3, 5)
            assert not any(e['name'] == 'food-shop-purchase' for e in events)
            final = ITEMS + Counter({995: 275})
            assert inventory(ready['state']) == inventory(live) == final
            saved = game.reload()
            checkpoint = output / 'checkpoint.sav'
            assert saved_stage(checkpoint) == 1 and inventory(saved) == final
            assert state_frame(saved)['tile'] == receipt['observed']['tile']
            assert saved['modalInterface'] == -1 and not saved['dialog']['isOpen']
            receipt.update(outcome='pass', freshTick=resumed['tick'], foodTick=ready['tick'],
                           source=choice['source'], missingMeals=choice['requested'],
                           checkpointSha256=digest(checkpoint), reloaded=state_frame(saved))
    (output / 'receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=('baseline', 'fixed'))
    parser.add_argument('output', type=Path)
    parser.add_argument('--engine', type=Path, default=CANDIDATE)
    run(parser.parse_args())

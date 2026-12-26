"""Run one stocked, fresh-journal quest in an isolated lockstep world. No release credit."""
import argparse
import json
from pathlib import Path
import secrets
import shutil
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'control/bench/script-project'))
from local_game import LocalGame

MELEE = dict.fromkeys(('Attack', 'Strength', 'Defence', 'Hitpoints'), 99)


def items(*ids):
    return [dict(id=i, count=1) if isinstance(i, int) else dict(id=i[0], count=i[1]) for i in ids]


def fixture(x, z, inventory, bank, skills=None, varps=None):
    return dict(position=dict(x=x, z=z, level=0), skills={**MELEE, **(skills or {})},
                inventory=inventory, bank=bank, varps=varps or {})


CASES = {
    'death-plateau': (8438, 1, fixture(2896, 3528,
        items((995, 4000), 2351, 2028, 1905, *([2309, 333] * 10)), items((995, 2000), (1905, 3), 2028))),
    'troll-stronghold': (191, 1, fixture(2896, 3528,
        items((995, 200), 1333, *([385] * 16)), items((385, 30), 3105),
        dict(Agility=15, Prayer=43, Thieving=53), {314: 80})),
    'tourist-trap': (7379, 2, fixture(3303, 3119,
        items((995, 2000), 1854, 1833, 1835, 1837, 1333, 2349, 2349, 2349, (314, 50),
              2347, 1823, 1823, 1265, *([385] * 6)),
        items((2349, 15), (314, 150), (385, 20), (995, 3000)), dict(Smithing=20, Fletching=10, Thieving=53))),
    'temple-of-ikov': (7378, 1, fixture(2574, 3320,
        items(857, 33, 946, 385, 385, 385), items((225, 20), (385, 30), (995, 2000)),
        # Varp 28 is a coordinate. Use Player's unset value so the server chooses a chest.
        dict(Thieving=53, Ranged=40, Prayer=43), {28: -1})),
}


def run(args):
    journal, points, config = CASES[args.quest]
    out = args.output.resolve()
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    game = LocalGame(ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(args.seed, [], None)
    start = time.monotonic()
    result = dict(quest=args.quest, seed=args.seed, fixture=config, gate='simulation', freshGatePasses=0,
                  status='FAIL', journal=journal, expectedPoints=points)
    try:
        with game.started(config) as initial:
            def check(state, stage, expected):
                observed = dict(tick=state['tick'], journal=state['questJournal'][str(journal)],
                                points=state['questPoints'], dialog=state['dialog']['isOpen'],
                                modal=state['modalOpen'])
                result[stage] = observed
                print(stage, observed, flush=True)
                if observed['journal'] != expected or not state['inGame'] or state['player']['isDead']:
                    raise RuntimeError('Unexpected character or journal at ' + stage)
                if stage != 'initial' and (observed['points'] != initial['questPoints'] + points
                        or observed['dialog'] or observed['modal']):
                    raise RuntimeError('Unexpected points or interface at ' + stage)

            check(initial, 'initial', 'not-started')
            skills = {s['name']: s['baseLevel'] for s in initial['skills']}
            if any(skills.get(k) != v for k, v in config['skills'].items()):
                raise RuntimeError('Skill seed mismatch')
            if args.quest == 'troll-stronghold' and initial['questJournal']['8438'] != 'complete':
                raise RuntimeError('Death Plateau missing')
            script = 'control/tasks/quests/' + args.quest + '.ts'
            result['exit'] = game.start_script(script).wait(timeout=args.timeout)
            if result['exit']:
                raise RuntimeError('Controller failed, see task.log')
            check(game.wait_for_state(lambda s: s['questJournal'][str(journal)] == 'complete'), 'finish', 'complete')
            check(game.reload(), 'reload', 'complete')
            result['status'] = 'PASS'
    except Exception as error:
        result['error'] = str(error)
        raise
    finally:
        result['seconds'] = round(time.monotonic() - start, 3)
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    parser.add_argument('--timeout', type=int, default=480)
    run(parser.parse_args())

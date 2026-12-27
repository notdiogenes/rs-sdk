"""Reissue a quest on the real checkpoint.sav of a successful local run."""
import argparse
import json
from hashlib import sha256
from pathlib import Path
import runpy
import secrets
import shutil

HERE = Path(__file__).resolve().parent
EMPTY = runpy.run_path(str(HERE / 'dt-empty.py'))
BENCH = EMPTY['BENCH']
ROOT = BENCH['ROOT']


def inputs(quest):
    paths = ('control/tasks/quests/' + quest + '.ts', 'control/tasks/quests/toolkit-quest.ts',
             'control/tasks/quests/recover-life.ts', 'control/tasks/quests/route-actions.ts',
             'control/tasks/quests/shared.ts', 'sdk/index.ts', 'sdk/actions.ts', 'sdk/execution-context.ts',
             'control/bench/dt-repeat.py', 'control/bench/script-project/local_game.py')
    return {p: sha256((ROOT / p).read_bytes()).hexdigest() for p in paths}


def snapshot(state, journal):
    player = state['player']
    levels = {s['name']: s['baseLevel'] for s in state['skills']}
    if (not state['inGame'] or player['isDead'] or player['hp'] < 1 or state['modalOpen']
            or state['dialog']['isOpen'] or state['dialog'].get('isWaiting')
            or state['questJournal'][str(journal)] != 'complete'
            or any(levels.get(k) != v for k, v in BENCH['MELEE'].items())):
        raise ValueError('Expected a living, max-melee completed save with closed interfaces')
    def pack(key):
        return sorted([i['id'], i.get('count', 1)] for i in state[key])
    return dict(journal='complete', points=state['questPoints'], inventory=pack('inventory'),
                equipment=pack('equipment'), position=[player[k] for k in ('worldX','worldZ','level')],
                xp={s['name']: s['experience'] for s in state['skills']})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=EMPTY['ENTRIES'])
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    prior = json.loads((args.source / 'result.json').read_text())
    journal = BENCH['CASES'][args.quest][0]
    if (prior['journal'] != journal or prior['status'] != 'PASS' or prior['exit'] != 0
            or prior['reload']['journal'] != 'complete'):
        parser.error('Expected a successful simulation for this journal')
    out = args.output.resolve()
    out.mkdir(mode=0o700, parents=True)
    game = BENCH['LocalGame'](ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(216, [], None)
    script = 'control/tasks/quests/' + args.quest + '.ts'
    result = dict(quest=args.quest, journal=journal, status='FAIL', gate='simulation', freshGatePasses=0,
                  seed=216, sourceFinish=prior['finish'], sourceReload=prior['reload'], base=BENCH['MELEE'],
                  sourceAuditSha256=prior.get('auditSha256'), inputs=inputs(args.quest))
    try:
        with game.started(None, checkpoint=args.source / 'checkpoint.sav') as initial:
            before = snapshot(initial, journal)
            if before['points'] != prior['reload']['points']:
                raise ValueError('Different points on the restored save')
            result.update(before=before, exit=game.start_script(script).wait())
            log = (out / 'task.log').read_bytes()
            result['auditSha256'] = sha256(log).hexdigest()
            if result['exit'] or log.count(b'"stage":"quest-already-complete"') != 1:
                raise ValueError('Expected one completed-journal exit')
            result['alreadyComplete'] = True
            for phase, state in [('finish', game.wait_for_state(lambda s: s['tick'] > initial['tick'])),
                                 ('reload', game.reload())]:
                current = snapshot(state, journal)
                if before != current:
                    raise ValueError(f'{phase} changed {sorted(k for k in before if current[k] != before[k])}')
                result[phase] = dict(tick=state['tick'], hp=state['player']['hp'], points=current['points'],
                                     journal=current['journal'], unchanged=True, closed=True)
            result['status'] = 'PASS'
    finally:
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(args.quest, result['status'])


if __name__ == '__main__':
    main()

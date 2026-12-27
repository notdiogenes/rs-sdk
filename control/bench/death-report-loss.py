"""Interrupt Death Plateau at Denulth and verify the outstanding report documents."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
# Report progress is independent of equipment room and scouting progress.
# varp 316 bit 26 = map already delivered. bit 27 = combination already delivered.
CASES = {
    'empty': (0, [3104, 3102], [], {3104: 'Tenzing', 3102: 'Harold'}),
    'map-delivered': (1 << 26, [3102], [], {3102: 'Harold'}),
    'combination-delivered': (1 << 27, [3104], [], {3104: 'Tenzing'}),
    'bank-map': (0, [3102], [3104], {3104: 'bank', 3102: 'Harold'}),
}


def verify(out, inputs, expected):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    result['inputs'] = inputs
    try:
        if result['status'] != 'PASS':
            return
        events = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text().splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        if any(plane or abs(x - 2898) > 6 or abs(z - 3529) > 6
               for x, z, plane in (d['tile'] for d in result['deaths'])):
            raise RuntimeError('Interrupted outside the report area')
        restored = [n for n, e in enumerate(events) if e['name'] == 'quest-resumed']
        checks = result['documentRecovery'] = []
        for start, end in zip(restored, restored[1:] + [len(events)]):
            recovered = [e for e in events[start:end] if e['name'] == 'death-plateau-document']
            if (len(recovered) != len(expected) or any(e['carried'] != 1 for e in recovered) or
                    {e['itemId']: e['source'] for e in recovered} != expected):
                raise RuntimeError('Unexpected document recovery: ' + str(recovered))
            checks.append(recovered)
        knocks = result['knocks'] = [e['before']['tick'] for e in events if e['name'] == 'interactLoc'
                  and e['parameters'].get('locId') == 3747 and not (
                      2905 <= e['before']['player']['x'] <= 2907 and 3536 <= e['before']['player']['z'] <= 3542)]
        if len(knocks) != (len(checks) if 'Harold' in expected.values() else 0):
            raise RuntimeError('Unexpected knocks at Harold’s door: ' + str(knocks))
        finish, = [e['state'] for e in events if e['name'] == 'script-finish' and e['outcome'] == 'complete']
        claws = sum(i['count'] for i in finish['inventory'] if i['id'] == 3097)
        result.update(landing=finish['player'], steelClaws=claws)
        if (claws != 1 or finish['player']['hp'] < 1 or finish['player']['plane'] != 0 or
                finish['questPoints'] != 1 or finish['dialog'] or finish['modal'] != -1 or
                any(i['id'] in (3102, 3104) for i in finish['inventory'])):
            raise RuntimeError('Expected both documents submitted and one reward on the surface')
    except Exception as error:
        result.update(status='FAIL', error=repr(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    parser.add_argument('--twice', action='store_true', help='Interrupt both attempts before the hand-in')
    args = parser.parse_args()
    if args.twice and args.case == 'bank-map':
        parser.error('The bank-map fixture stocks only one map')
    if args.output.exists():
        parser.error('Use a new private directory')
    flags, carried, bank, expected = CASES[args.case]
    config = BENCH['fixture'](2896, 3528, BENCH['items'](*carried), BENCH['items'](*bank),
                              varps={314: 70, 315: 8, 316: flags})
    plan = dict(varp=314, value=70, item=carried[-1], deaths=2 if args.twice else 1, dialogue=True)
    # Harold opens a dialogue when the combination is restored. Only
    # interrupt the return to Denulth, after the recovery audit has closed.
    plan['near'] = dict(x=2898, z=3529, level=0, radius=6)
    inputs = {name: sha256((BENCH['ROOT'] / name).read_bytes()).hexdigest() for name in (
        'control/bench/death-report-loss.py', 'control/bench/dt-loss.mjs', 'control/bench/dt_loss.py',
        'control/bench/dt-lockstep.py', 'control/tasks/quests/death-plateau.ts',
        'control/tasks/quests/death-plateau-progress.ts', 'control/tasks/quests/toolkit-quest.ts',
        'control/tasks/quests/recover-life.ts')}
    try:
        run_loss('death-plateau', config, plan, args.output, args.seed)
    finally:
        if (args.output / 'result.json').exists():
            verify(args.output, inputs, expected)


if __name__ == '__main__':
    main()

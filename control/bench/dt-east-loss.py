"""Prove repeated losses before the final delivery in one controller invocation."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
EAST = runpy.run_path(str(HERE / 'dt-east.py'))
items, fixture = EAST['items'], EAST['fixture']

# The server stores delivered essence as varp 302 minus ten. With one left,
# the next two lives must read one from Drezel before using bank stock.
# A cleared Dig Site has both winches tied. The tablet respawns in the cave.
CASES = {
    'priest-in-peril': (
        fixture(3253, 3420, items(1436), items((1436, 2)), varps={302: 59}),
        dict(varp=302, value=59, item=1436, walking=True, deaths=2)),
    'the-dig-site': (
        fixture(3354, 3335, items(699), [], EAST['SKILLS'], {131: 8, 133: EAST['PERMIT'][133] | (1 << 2)}),
        dict(varp=131, value=8, item=699, dialogue=True, deaths=2)),
}


def verify(quest, out, plan, inputs):
    path = out / 'result.json'
    if not path.exists():
        return
    data = json.loads(path.read_text())
    data.setdefault('inputs', {}).update(inputs)
    try:
        if data['status'] != 'PASS':
            return
        for lost, recovery in zip(data['deaths'], data['recovery']):
            if (lost['stage'] != plan['value'] or [plan['item'], 1] not in lost['inventory']
                    or not (lost['walking'] if plan.get('walking') else lost['modal'] > 0)
                    or recovery['resumed']['inventory'] or recovery['resumed']['equipment']):
                raise RuntimeError('Expected complete loss of the delivery during the active action')
        events = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text(errors='replace').splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        restored = [i for i, e in enumerate(events) if e['name'] == 'quest-resumed' and e['reason'] == 'death']
        if len(restored) != plan['deaths']:
            raise RuntimeError('Expected two recoveries in the original invocation')
        for start, stop in zip(restored, restored[1:] + [len(events)]):
            segment = events[start:stop]
            if quest == 'priest-in-peril':
                balances = [e['remaining'] for e in segment if e['name'] == 'priest-essence-balance']
                loads = [i['carried'] for e in segment if e['name'] == 'quest-bank-loadout' and e['outcome'] == 'complete'
                         for i in e.get('supplies', []) if i['id'] == 1436]
                if balances != [1] or loads != [1]:
                    raise RuntimeError(f'Unexpected balance {balances} or replacement {loads}')
                proof = dict(remaining=balances[0], withdrawn=loads[0])
            else:
                taken = [e for e in segment if e['name'] == 'quest-ground-item-picked' and e['id'] == 699]
                if len(taken) != 1:
                    raise RuntimeError('Expected one replacement stone tablet after each death')
                proof = dict(item=699, x=taken[0]['x'], z=taken[0]['z'])
            data.setdefault('replacements', []).append(proof)
    except Exception as error:
        data.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(data, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    config, plan = CASES[args.quest]
    config['equipment'] = []
    if args.output.exists():
        parser.error('Use a new private output directory')
    inputs = {p: sha256((EAST['BENCH']['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/dt_loss.py', 'control/bench/dt-east-loss.py', 'control/bench/dt-loss.mjs',
        'control/bench/dt-lockstep.py', 'control/tasks/quests/' + args.quest + '.ts',
        'control/tasks/quests/recover-life.ts', 'control/tasks/quests/toolkit-quest.ts')}
    try:
        run_loss(args.quest, config, plan, args.output, seed=args.seed)
    finally:
        verify(args.quest, args.output, plan, inputs)


if __name__ == '__main__':
    main()

"""Lose the Shantay pass twice on the way to Irena after returning Ana."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
# Irena offers two choices at varp 197 = 27, only the remaining choice at 28.
# Each death must consume exactly one of the two spare passes from storage.
PLAN = dict(varp=197, value=27, item=1854, walking=True, deaths=2)


def verify(out, inputs):
    path = out / 'result.json'
    if not path.exists():
        return
    result = json.loads(path.read_text())
    result['inputs'] = inputs
    try:
        if result['status'] != 'PASS':
            return
        for lost, recovery in zip(result['deaths'], result['recovery']):
            if (lost['stage'] != 27 or not lost['walking'] or [1854, 1] not in lost['inventory']
                    or recovery['resumed']['inventory'] or recovery['resumed']['equipment']):
                raise RuntimeError('Expected a lost pass and empty respawn while travelling to Irena')
        events = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text().splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        starts = [i for i, event in enumerate(events) if event['name'] == 'quest-resumed']
        passes = result['passes'] = []
        for start, end in zip(starts, starts[1:] + [len(events)]):
            segment = events[start:end]
            received = [i['carried'] for e in segment if e['name'] == 'quest-bank-loadout'
                        and e['outcome'] == 'complete' for i in e.get('supplies', []) if i['id'] == 1854]
            if received != [1] or any(e['name'] == 'supply-shop-purchase' for e in segment):
                raise RuntimeError('Expected exactly one replacement pass from storage each life')
            passes.append(received[0])
        choices = [e['before']['tick'] for e in events if e['name'] == 'clickDialogOption'
                   and e.get('option', '').lower().rstrip('.') == 'agility']
        rewards = [e['before']['tick'] for e in events if e['name'] == 'talkToNpc'
                   and e.get('target', {}).get('id') == 835]
        if len(choices) != 2 or len(rewards) != 1 or len(starts) != 2 or not rewards[0] < choices[0] < choices[1]:
            raise RuntimeError('Expected one Irena conversation and exactly two reward choices')
        result.update(irena=rewards[0], agilityChoices=choices)
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a new private directory')
    items = BENCH['items']
    config = BENCH['fixture'](3253, 3420, items(1854, 1823, 1823, 1265), items((1854, 2)),
                              dict(Fletching=10, Smithing=20), {197: 27})
    config['equipment'] = []
    inputs = {p: sha256((BENCH['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/tourist-reward-loss.py', 'control/bench/dt_loss.py', 'control/bench/dt-loss.mjs',
        'control/bench/dt-lockstep.py', 'control/tasks/quests/tourist-trap.ts',
        'control/tasks/quests/tourist-trap-supplies.ts', 'control/tasks/quests/shared.ts',
        'control/tasks/quests/recover-life.ts', 'control/tasks/quests/toolkit-quest.ts')}
    try:
        run_loss('tourist-trap', config, PLAN, args.output, seed=args.seed)
    finally:
        verify(args.output, inputs)


if __name__ == '__main__':
    main()

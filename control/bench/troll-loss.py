"""Replay Dunstan's reward after two interrupted dialogues without freeing Godric again."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
# Death Plateau complete and scouted. Godric rescued, secret exit used,
# stronghold entered, Dad's challenge accepted and boots discussed.
CONFIG = BENCH['fixture'](2919, 3576, BENCH['items'](385, 385, (995, 2)), [],
                          dict(Agility=15, Prayer=43), {314: 80, 315: 8, 317: 40, 318: 30})
CONFIG['equipment'] = [dict(id=item, count=1, slot=slot) for item, slot in [(1333, 3), (1101, 4), (3105, 10)]]
PLAN = dict(varp=317, value=40, deaths=2, dialogue=True)


def verify(out, inputs):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    result['inputs'] = inputs
    try:
        if result['status'] != 'PASS':
            return
        events = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text().splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        first, second = result['deaths']
        if (not first['inventory'] or not first['equipment'] or second['inventory'] or second['equipment'] or
                not all(e['modal'] > 0 and e['stage'] == 40 and 2910 <= e['tile'][0] <= 2930 and
                        3566 <= e['tile'][1] <= 3586 for e in result['deaths'])):
            raise RuntimeError('Expected full loadout loss during the first of two Dunstan dialogues')
        preflights = [n for n, e in enumerate(events) if e['name'] == 'quest-journal-preflight']
        attempts = result['dunstan'] = []
        for start, end in zip(preflights, preflights[1:] + [len(events)]):
            segment = events[start:end]
            journals = [e for e in segment if e['name'] == 'quest-journal-read' and e['component'] == 191]
            talks = [e for e in segment if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 1082]
            if not journals or 'godric' not in journals[0]['checkpoints'] or not talks:
                raise RuntimeError('Expected a fresh rescue check and Dunstan conversation each life')
            if any(e['name'] in ('troll-stronghold-godric', 'troll-stronghold-supplies', 'bankWithdraw')
                   for e in segment):
                raise RuntimeError('Repeated prison or kit work after rescue')
            attempts.append(dict(godricFreed=True, talkTick=talks[0]['before']['tick']))
        finish, = [e['state'] for e in events if e['name'] == 'script-finish' and e['outcome'] == 'complete']
        talismans = sum(i['count'] for i in finish['inventory'] if i['id'] == 1458)
        result.update(landing=finish['player'], lawTalismans=talismans)
        if (talismans != 1 or finish['player']['hp'] < 1 or finish['player']['plane'] != 0 or
                finish['questPoints'] != 2 or finish['dialog'] or finish['modal'] != -1):
            raise RuntimeError('Expected one law talisman, two points and closed interfaces at the surface')
    except Exception as error:
        result.update(status='FAIL', error=repr(error))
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
    inputs = {name: sha256((BENCH['ROOT'] / name).read_bytes()).hexdigest() for name in (
        'control/bench/troll-loss.py', 'control/bench/dt-loss.mjs', 'control/bench/dt_loss.py',
        'control/bench/dt-lockstep.py', 'control/tasks/quests/troll-stronghold.ts',
        'control/tasks/quests/toolkit-quest.ts', 'control/tasks/quests/recover-life.ts')}
    try:
        run_loss('troll-stronghold', CONFIG, PLAN, args.output, args.seed)
    finally:
        if (args.output / 'result.json').exists():
            verify(args.output, inputs)


if __name__ == '__main__':
    main()

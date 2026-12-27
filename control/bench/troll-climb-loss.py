"""Interrupt Troll Stronghold before Dad with a full departure loadout."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=('partial', 'empty'))
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    partial = args.case == 'partial'
    items = BENCH['items']
    config = BENCH['fixture'](2896, 3528, items((995, 200), 2434, *([385] * 20)),
                              items((385, 30), 3105, 2434, 1333, 1101) if partial else [],
                              dict(Agility=15, Prayer=43), {314: 80, 315: 8, 317: 10})
    config['equipment'] = [dict(id=i, count=1, slot=s) for i, s in [(1333, 3), (1101, 4), (3105, 10)]]
    plan = dict(varp=317, value=10, walking=True, deaths=1, partial=partial)
    names = ['control/bench/' + n for n in ('troll-climb-loss.py', 'dt-loss.mjs', 'dt_loss.py', 'dt-lockstep.py')]
    names += ['control/tasks/quests/' + n + '.ts' for n in ('troll-stronghold', 'toolkit-quest', 'recover-life')]
    inputs = {n: sha256((BENCH['ROOT'] / n).read_bytes()).hexdigest() for n in names}
    result = run_loss('troll-stronghold', config, plan, args.output, args.seed)
    result['inputs'] = inputs
    try:
        event, = result['deaths']
        resumed = result['recovery'][0]['resumed']
        kept = resumed['inventory'] + resumed['equipment']
        if (not event['walking'] or [3105, 1] not in event['equipment'] or
                not event['inventory'] or bool(kept) != partial or len(kept) > 3):
            raise RuntimeError('Expected loss of departure kit on the walk before Dad')
        actions = [json.loads(line.split('] ', 1)[1]) for line in (args.output / 'task.log').read_text().splitlines()
                   if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        finish, = [e['state'] for e in actions if e['name'] == 'script-finish' and e['outcome'] == 'complete']
        talismans = sum(i['count'] for i in finish['inventory'] if i['id'] == 1458)
        result.update(landing=finish['player'], lawTalismans=talismans)
        if (talismans != 1 or finish['player']['hp'] < 1 or finish['player']['plane'] != 0 or
                finish['questPoints'] != 2 or 'troll-stronghold-dad' not in result['phases']):
            raise RuntimeError('Missing fight, talisman, points or safe exit')
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        (args.output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()

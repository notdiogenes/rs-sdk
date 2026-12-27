"""Lose part of the chemistry kit after the permit, with the private winch tied."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
EAST = runpy.run_path(str(HERE / 'dt-east.py'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    items = EAST['items']
    kit = (705, 704, 590, 954)
    config = EAST['fixture'](3361, 3341, items(*kit, 385, 385, 385), items(*kit), EAST['SKILLS'], EAST['PERMIT'])
    config['equipment'] = []
    plan = dict(varp=131, value=6, walking=True, deaths=1, partial=True)
    paths = ('control/bench/dig-permit-loss.py', 'control/bench/dt_loss.py', 'control/bench/dt-loss.mjs',
             'control/bench/dt-lockstep.py', 'control/bench/dt-east.py', 'control/tasks/quests/the-dig-site.ts')
    inputs = {p: sha256((EAST['BENCH']['ROOT'] / p).read_bytes()).hexdigest() for p in paths}
    report = run_loss('the-dig-site', config, plan, args.output, args.seed)
    report['inputs'] = inputs
    try:
        resumed = report['recovery'][0]['resumed']
        if not resumed['inventory'] or len(resumed['inventory']) >= len(report['deaths'][0]['inventory']):
            raise RuntimeError('Expected partial loss')
        events = EAST['read_events'](args.output / 'task.log')
        actions = events[next(i for i, e in enumerate(events) if e['name'] == 'quest-resumed') + 1:]
        tools = [(e['item']['id'], e['parameters']['locId']) for e in actions if e['name'] == 'useItemOnLoc']
        mixed = [e['item']['id'] for e in actions if e['name'] == 'useItemOnItem']
        report.update(itemAndLoc=tools, mixed=mixed)
        if tools != [(954, 2350), (707, 2362), (590, 2362)] or mixed != [704, 708]:
            raise RuntimeError('Repeated work or wrong winch after respawn')
    except Exception as exc:
        report.update(status='FAIL', error=str(exc))
        raise
    finally:
        (args.output / 'result.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()

"""Check every transition and produce an anonymous, compact decision dataset."""
import json
from pathlib import Path
import sys
from itertools import islice

from compare import checked


def audit(directory):
    workers = sorted(path.parent for path in directory.glob('*/result.json')) or [directory]
    summary = json.loads((directory / 'summary.json').read_text())
    if len(workers) != summary['jobs']:
        raise ValueError('Incomplete worker set')
    ticks = 0
    rounds = 0
    eats = 0
    next_seed = None
    for worker in workers:
        result = json.loads((worker / 'result.json').read_text())
        if result['mode'] != 'direct' or len(result['results']) != result['rounds']:
            raise ValueError('Incomplete direct batch')
        with (worker / 'frames.jsonl').open() as stream:
            for fight in result['results']:
                if next_seed is not None and fight['seed'] != next_seed:
                    raise ValueError('Nonconsecutive seeds')
                next_seed = fight['seed'] + 1
                rows = list(map(json.loads, islice(stream, fight['ticks']+1)))
                checked(rows, dict(fight, food=result['food'], safety=result['safety'], policy=result.get('policy')))
                ticks += fight['ticks']
                rounds += 1
                meals = [[r['tick'], i, a['eat']] for r in rows for i,a in enumerate(r['decisions'])
                         if a and 'eat' in a]
                eats += len(meals)
                yield dict(seed=fight['seed'], ticks=fight['ticks'], hp=fight['hp'],
                           dead=fight['dead'], safety=result['safety'], food=result['food'], meals=meals)
            if stream.read(1):
                raise ValueError('Unexpected trailing data')
    if (ticks, rounds) != (summary['ticks'], summary['rounds']):
        raise ValueError('Batch total mismatch')
    print(f'{rounds} fights, {ticks} ticks, {eats} confirmed meals', file=sys.stderr)


if __name__ == '__main__':
    for fight in audit(Path(sys.argv[1])):
        print(json.dumps(fight, separators=(',', ':')))

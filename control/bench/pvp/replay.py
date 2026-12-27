"""Retain only seed and per-tick HP changes for the fixed opening attack."""
import json
from pathlib import Path
import sys

from compare import checked, read


def compact(directory):
    workers = sorted(path.parent for path in directory.glob('*/result.json')) or [directory]
    seen = set()
    lines = []
    for worker in workers:
        result, frames = read(worker)
        if result['mode'] != 'direct':
            raise ValueError('Expected direct batch')
        offset = 0
        for fight in result['results']:
            seed = fight['seed']
            end = offset + fight['ticks'] + 1
            if result.get('food'):
                raise ValueError('Compact melee replay only supports the no-food control')
            rows = checked(frames[offset:end], dict(fight, food=0) if 'food' in result else fight)
            if seed in seen or any(r['seed'] != seed for r in rows):
                raise ValueError('Unexpected seed or duplicate')
            seen.add(seed)
            changes = [[i, *r['hp']] for i, r in enumerate(rows) if not i or r['hp'] != rows[i-1]['hp']]
            lines.append(json.dumps(dict(seed=seed, changes=changes), separators=(',', ':'))+'\n')
            offset = end
        if offset != len(frames) or len(result['results']) != result['rounds']:
            raise ValueError('Unexpected frame or result count')
    return ''.join(lines)


if __name__ == '__main__':
    sys.stdout.write(compact(Path(sys.argv[1])))

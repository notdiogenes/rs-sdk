"""List historical ice-kit failures with the original campaign and fixture seeds."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import sys

PROJECT = Path(__file__).resolve().parent
BENCH = PROJECT.parents[1] / 'script-project'
sys.path.insert(0, str(BENCH))
try:
    from suite import plan, require
finally:
    sys.path.pop(0)


def replays():
    evidence = PROJECT / 'evidence'
    suite = json.loads((PROJECT / 'suite.json').read_text())
    by_campaign = {}
    attempts = defaultdict(list)

    def add(index, row, name):
        seed = index['campaignSeed']
        if seed not in by_campaign:
            by_campaign[seed] = {case['seed']: case for case in plan(suite, 'ice-kit', seed)}
        case = by_campaign[seed].get(row['seed'])
        require(case and case['id'] == row['id'], f"Fixture changed for {name} / {row['id']}")
        attempts[row['id'], seed, row['seed']].append(name)

    for file in sorted(evidence.glob('ice-kit-*.json')):
        index = json.loads(file.read_text())
        if not isinstance(index, dict):
            continue
        if file.name == 'ice-kit-interrupted-iron.json':
            add(index, index, file.stem)
        if not index.get('failures'):
            continue
        failed = []
        for part in index.get('parts', []):
            raw = (evidence / part['path']).read_bytes()
            require(sha256(raw).hexdigest() == part['sha256'], f"Receipt changed in {file}")
            failed.extend(r for r in json.loads(raw) if r['outcome'] == 'fail')
        for row in index.get('fixtures', []):
            if row['outcome'] == 'fail':
                failed.append(row['case'])
        require(len(failed) == index['failures'], f"Missing failure in {file}")
        for row in failed:
            add(index, row, file.stem)
    return dict(attempts)


if __name__ == '__main__':
    for (name, seed, fixture), files in sorted(replays().items()):
        print(name, seed, fixture, ','.join(files))

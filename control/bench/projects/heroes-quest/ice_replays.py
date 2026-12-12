"""List historical ice-kit failures with the original campaign and fixture seeds."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import sys

PROJECT = Path(__file__).resolve().parent
BENCH = PROJECT.parents[1] / 'script-project'
sys.path.insert(0, str(BENCH))
try:
    from main import checked_paths, hashes
    from scopes import Scopes, active, environment
    from suite import ROOT, plan, require
finally:
    sys.path.pop(0)


def current_inputs(checkout=ROOT):
    checkout = Path(checkout).resolve()
    project = checkout / PROJECT.relative_to(ROOT)
    bench = checkout / BENCH.relative_to(ROOT)
    spec = json.loads((project / 'suite.json').read_text())
    controller = [spec['script'], *spec.get('checksumFiles', [])]
    fixtures = ['suite.json', 'adapter.py', *spec.get('adapterFiles', [])]
    runner = ['main.py', 'suite.py', 'local_game.py', 'seed.ts', 'logout.ts']

    files = checked_paths(project, fixtures)
    files.update({'runner/' + name: path for name, path in checked_paths(bench, runner).items()})
    return hashes(checked_paths(checkout, controller)), hashes(files)


def completed_replay(index, inputs, scoped=None, env=None):
    """Identify a single targeted replay with its saved handoff on this checkout."""
    if not isinstance(index, dict) or index.get('cohort') != 'ice-kit':
        return None
    if (index.get('gate') != 'replay' or not index.get('unchanged') or
            index.get('verified') != 1 or index.get('incomplete') != 0 or
            index.get('failures') != 0 or index.get('interrupted') or
            len(index.get('fixtures', [])) != 1):
        return None
    row = index['fixtures'][0]
    if (row.get('outcome') != 'pass' or not row.get('reloadChecks', {}).get('saved-checkpoint')
            or not row.get('checkpointSaveSha256') or row['checkpointSaveSha256'] == row.get('saveSha256')
            or not row.get('observation', {}).get('handoffs')):
        return None
    if 'scope' in index:
        if not scoped or index['scope'].get('environment') != env or not row.get('sdkCalls'):
            return None
        case = row['case']
        if row.get('caseDigest') != scoped.case_digest('ice-kit', case):
            return None
        if case not in plan(scoped.spec, 'ice-kit', index['campaignSeed']):
            return None
        scoped.observation('ice-kit', case, row['sdkCalls'])
    elif (index.get('candidateChecksums'), index.get('suiteChecksums')) != inputs:
        return None
    return row['case']['id'], index['campaignSeed'], row['case']['seed']


def replays(*, pending=False, checkout=ROOT, engine=None):
    # Evidence stays with this report, even when checking an older candidate.
    inputs = current_inputs(checkout) if pending else None
    passed = set()
    evidence = PROJECT / 'evidence'
    suite = json.loads((Path(checkout) / PROJECT.relative_to(ROOT) / 'suite.json').read_text())
    scoped = env = None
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
        if pending:
            if 'scope' in index and scoped is None and active(suite, 'ice-kit'):
                root = Path(checkout).resolve()
                scoped = Scopes(root / PROJECT.relative_to(ROOT) / 'suite.json', root,
                                keys=['ice-kit'], tools=root / BENCH.relative_to(ROOT))
                env = environment('bun', engine or root)
            completed = completed_replay(index, inputs, scoped, env)
            if completed:
                passed.add(completed)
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
    return {key: files for key, files in attempts.items() if key not in passed}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pending', action='store_true',
                        help='omit targeted passes with matching controller, fixture and runner checksums')
    parser.add_argument('--checkout', type=Path, default=ROOT, metavar='PATH',
                        help='use the suite and checksums from this repository root, keeping the local evidence')
    parser.add_argument('--engine', type=Path, help='pinned engine checkout, defaults to --checkout')
    args = parser.parse_args()
    for (name, seed, fixture), files in sorted(replays(pending=args.pending, checkout=args.checkout, engine=args.engine).items()):
        print(name, seed, fixture, ','.join(files))

#!/usr/bin/env python3
"""Read-only dependency comparison, historical evidence review and release checks."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from scopes import (RUNNER, Scopes, active, changes, checked_paths, engine_id, evidence, environment,
                    fingerprint, graph, hashes)
from suite import ROOT, cohort_layout, load, load_suite, plan, require, write

BENCH = Path('control/bench/script-project')


def git(*args):
    return subprocess.check_output(['git', '-C', ROOT, *args], text=True).strip()


@contextmanager
def snapshot(ref, blobs=None):
    """Read only tracked files. Keep the working tree and HEAD intact."""
    if not ref:
        yield ROOT, engine_id(ROOT)
        return
    commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
    with TemporaryDirectory() as directory:
        root = Path(directory)
        # Only materialize ordinary files, never an archived symlink or script interpreter.
        paths = git('ls-tree', '-r', commit, '--', 'control', 'sdk', 'server/vendor/rsmod-pathfinder', 'tsconfig.json', 'package.json', 'bun.lock')
        with subprocess.Popen(['git', '-C', ROOT, 'cat-file', '--batch'], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE) as batch:
            for row in paths.splitlines():
                meta, name = row.split('\t', 1)
                if not meta.startswith('100') or '/evidence/' in name or name.endswith('.md'):
                    continue
                path = root / name
                require(path.resolve().is_relative_to(root), 'Invalid snapshot path')
                path.parent.mkdir(exist_ok=True, parents=True)
                blob = meta.split()[-1]
                # Both historical snapshots stay read-only and share identical tracked data.
                if blobs is not None and blob in blobs:
                    try:
                        os.link(blobs[blob], path)
                        continue
                    except OSError:
                        pass  # A filesystem without hard links can still materialize blobs.
                batch.stdin.write((blob + '\n').encode())
                batch.stdin.flush()
                header = batch.stdout.readline().split()
                require(header[1] == b'blob', 'Missing source blob')
                path.write_bytes(batch.stdout.read(int(header[2])))
                if blobs is not None:
                    blobs[blob] = path
                require(batch.stdout.read(1) == b'\n', 'Incomplete source blob')
            batch.stdin.close()
        require(batch.returncode == 0, 'Could not read comparison tree')
        yield root, git('rev-parse', commit + ':server')


def historical_policy(spec, policy):
    """Project the reviewed stage ownership onto older manifests for comparison only."""
    files = set(spec.get('adapterFiles', []))
    def retain(mapping):
        return {k: [f for f in v if f in files] for k, v in mapping.items()}
    ids = {step['id'] for step in spec['checkpoints']}
    owned = {key: files for key, files in retain(policy['stages']).items() if key in ids}
    return dict(policy, stages=owned, groups=retain(policy.get('groups', {})))


def profile(root, suite, ref_policy, keys):
    path = root / suite
    if not path.exists():
        return None
    spec = load_suite(path)
    if 'dependencyScopes' not in spec:
        spec['dependencyScopes'] = historical_policy(spec, ref_policy)
    layout = cohort_layout(spec)
    selected = [k for k in keys if k in layout and active(spec, k)]
    if not selected:
        return None
    return Scopes(path, root, keys=selected, spec=spec, tools=root / BENCH)


def scripts(root):
    # Include toolkit quests, activity controllers and task modules without a dedicated suite.
    files = (root / 'control/tasks').rglob('*.ts')
    entries = []
    for file in sorted(files):
        if file.name.endswith(('.test.ts', '.d.ts')):
            continue
        if re.search(r'\b(?:runScript|runToolkitQuest)\s*\(|import\.meta\.main', file.read_text()):
            name = file.relative_to(root).as_posix()
            entries.append(dict(id=name, script=name))
    if not entries:
        return {}
    result = graph(root, entries)
    for row in result['slices'].values():
        for name in ('bun.lock', 'package.json', 'tsconfig.json'):
            if (root / name).exists():
                row.update(hashes({name: root / name}))
    return result['slices']


def review_legacy(index, base, target, before_engine, after_engine):
    """Only identical applicable inputs may carry original credit. Never relabel a replay."""
    key = index['cohort']
    require(key in base.inputs and key in target.inputs, 'Missing stage scope')
    require(before_engine == after_engine == git('rev-parse', index['engine'] + ':server'), 'Engine changed')
    require(index['tickMs'] == 400 and index['liteBackend'] == 'bun', 'Different execution environment')
    require(index.get('unchanged') is True and index.get('interrupted') is False and
            index['failures'] == index['incomplete'] == 0 and index['gate'] in ('pass', 'replay'),
            'Failed, incomplete or nonqualifying attempt')
    controller = checked_paths(base.candidate, [base.spec['script'], *base.spec.get('checksumFiles', [])])
    project = {base.suite.name: base.suite, **base.adapters}
    policy_path = base.suite.with_suffix(".sources.json")
    if policy_path.is_file():
        project[policy_path.name] = policy_path
    project.update({'runner/' + k: v for k, v in base.runners.items() if k in RUNNER})
    require(index['candidateChecksums'] == hashes(controller) and index['suiteChecksums'] == hashes(project),
            'Receipt does not match the original controller and bench')
    require(not changes(base.inputs[key], target.inputs[key]), 'Scoped inputs changed')
    rows = index['fixtures']
    padded = bool(re.search(r'^GATE = 10$', base.runners['suite.py'].read_text(), re.MULTILINE))
    expected = plan(target.spec, key, index['campaignSeed'], legacy=padded)
    if index['gate'] == 'replay':
        require(index['freshGatePasses'] == 0, 'Replay cannot earn fresh credit')
        if len(rows) == 1:
            expected = [case for case in expected if case['seed'] == rows[0]['case']['seed']]
    else:
        require(index['freshGatePasses'] == index['verified'], 'Missing fresh passes')
    require(rows and [r['case'] for r in rows] == expected, 'Different fixture plan or seed')
    require(sum(row['outcome'] == 'pass' for row in rows) == index['verified'] and
            len(rows) == index['verified'] + index['expectedBlocks'], 'Different verified totals')
    for row in rows:
        require(row['outcome'] == row['case']['outcome'] and row.get('reloadChecks', {}).get('saved-checkpoint')
                and row.get('checkpointSaveSha256') and row['checkpointSaveSha256'] != row.get('saveSha256')
                and (row['outcome'] != 'pass' or [h['step'] for h in row['observation']['handoffs']] ==
                     row['case']['steps']), 'Missing verified handoff or reload')
    return dict(cohort=key, gate=index['gate'], freshGatePasses=index['freshGatePasses'],
                digest=fingerprint(target.inputs[key]))


def compare(args, suite):
    result = {}
    blobs = {} if args.head else None
    with snapshot(args.base, blobs) as (before, old_server), snapshot(args.head, blobs) as (after, new_server):
        # In repository mode discover every scoped project, including additions and removals.
        projects = [suite] if suite else sorted({
            path.relative_to(root)
            for root in (before, after)
            for path in (root / 'control/bench/projects').glob('*/suite.json')
            if 'dependencyScopes' in load(path)
        })
        for project in projects:
            specs = [load(root / project) for root in (after, before, ROOT) if (root / project).exists()]
            policy = next((spec['dependencyScopes'] for spec in specs if 'dependencyScopes' in spec), None)
            require(policy, f'No declared stage dependencies in {project}')
            keys = args.cohort or sorted({key for spec in specs[:2] for key in cohort_layout(spec)
                                          if active(spec, key)})
            if not keys:
                keys = [key for key in cohort_layout(specs[-1]) if active(specs[-1], key)]
            original = profile(before, project, policy, keys)
            current = profile(after, project, policy, keys)
            for key in keys:
                if not original or key not in original.inputs or not current or key not in current.inputs:
                    diff = ['missing scope/' + key]
                else:
                    diff = changes(original.inputs[key], current.inputs[key])
                if old_server != new_server:
                    diff.append('server/')
                name = key if suite else project.parent.name + '/' + key
                result[name] = dict(status='recheck' if diff else 'unchanged', changed=diff)
        if args.scripts:
            old, new = scripts(before), scripts(after)
            for name in sorted(old.keys() | new.keys()):
                diff = changes(old.get(name, {}), new.get(name, {}))
                if old_server != new_server:
                    diff.append('server/')
                result[name] = dict(status='recheck' if diff else 'unchanged', changed=diff)
        if args.legacy:
            require(suite and original and current, 'Historical review needs both project revisions')
            report = {}
            base_sha = git('rev-parse', '--verify', '--end-of-options', args.base + '^{commit}')
            for path in args.legacy:
                index = load(path)
                require(index['candidate'] == base_sha, 'Use the tested commit as --base')
                try:
                    report[path.name] = review_legacy(index, original, current, old_server, new_server)
                except ValueError as error:
                    report[path.name] = {'status': 'recheck', 'reason': str(error)}
            result['historicalEvidence'] = report
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite', nargs='?', type=Path, help='omit with --base and --scripts to scan all projects')
    parser.add_argument('--cohort', action='append')
    parser.add_argument('--base', help='compare this commit with the checkout')
    parser.add_argument('--head', help='use another commit as comparison target')
    parser.add_argument('--scripts', action='store_true', help='also compare repository task entry points')
    parser.add_argument('--legacy', nargs='+', type=Path, help='review unscoped receipts from --base without editing them')
    parser.add_argument('--verify', nargs='+', type=Path, help='verify scoped summaries against this checkout')
    parser.add_argument('--engine', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    suite = args.suite.resolve() if args.suite else None
    require(suite or (args.base and args.scripts and not (args.cohort or args.legacy)),
            'Specify a suite or use --base and --scripts together')
    if args.base:
        require(not args.verify, 'Use --verify on the actual checkout')
        result = compare(args, suite.relative_to(ROOT) if suite else None)
    else:
        require(not (args.scripts or args.legacy or args.head), 'Specify --base for a comparison')
        require('dependencyScopes' in load(suite), 'Declare dependencyScopes before verifying scoped evidence')
        current = Scopes(suite, ROOT, keys=args.cohort)
        env = environment('bun', args.engine.resolve())
        result = {key: current.identity(key, env) for key in current.keys}
        if args.verify:
            records = [evidence(path) for path in args.verify]
            require(sorted(r['cohort'] for r in records) == sorted(current.inputs),
                    'Supply one result for every selected stage, pair and pair prerequisite')
            for record in records:
                current.require_pass(record['cohort'], record, env)
            result['verified'] = sorted(current.inputs)
    if args.output:
        write(args.output, result)
    else:
        print(json.dumps(result, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (KeyError, ValueError, OSError, subprocess.SubprocessError) as error:
        sys.exit(str(error))

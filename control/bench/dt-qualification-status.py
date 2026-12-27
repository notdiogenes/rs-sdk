"""Summarize the seven prerequisite manifests and their local fresh gate receipts.

This is a read-only inventory, not the qualification runner. An unresolved
scenario, missing clean control, stale receipt or missing adjacent-pair pass
remains visible rather than being treated as inapplicable.
"""
import argparse
from pathlib import Path
import json
import shutil
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE / 'script-project'))
from suite import load_suite, plan
import scopes

QUESTS = {
    228: 'death-plateau', 229: 'troll-stronghold', 230: 'tourist-trap',
    231: 'temple-of-ikov', 232: 'waterfall-quest', 233: 'priest-in-peril',
    234: 'the-dig-site',
}


def fresh(summary):
    native = summary.get('gate') == 'pass' and summary.get('mode') == 'realtime' and summary.get('tickMs') == 400
    deterministic = (summary.get('gate') == 'lockstep-pass' and summary.get('mode') == 'lockstep'
                     and summary.get('simulationTickMs') == 400 and summary.get('tickMs') is None
                     and summary.get('qualificationPolicy') == 'quest-lockstep-v1')
    return (
        (native or deterministic) and summary.get('status') == 'PASS'
        and summary.get('onlyCase') is None and not summary.get('faults')
        and not summary.get('coverageGaps') and summary.get('unchanged') is True
        and summary.get('interrupted') is False
        and summary.get('failures') == summary.get('incomplete') == 0
        and summary.get('freshGatePasses') == summary.get('verified', 0) > 0
    )


def inspect(suite, bun, env, current):
    spec = load_suite(suite)
    results = {}
    receipts = []
    for path in sorted(suite.parent.rglob('summary.json')):
        if path.relative_to(suite.parent).parts[0] not in ('evidence', 'test-reports'):
            continue
        summary = json.loads(path.read_text())
        if fresh(summary) and summary.get('cohort') in spec['cohorts']:
            receipts.append((path, summary))
    for key, cohort in spec['cohorts'].items():
        unresolved = [scenario for scenario, value in cohort['coverage'].items() if value is None]
        fixtures = cohort['cases']
        missing = [case['id'] for case in fixtures if case.get('fixture') is None]
        clean = any(case['outcome'] == 'pass' and not case['scenarios'] and case.get('fixture') is not None
                    for case in fixtures)
        result = dict(unresolved=unresolved, cases=len(fixtures), missingFixtures=missing,
                      cleanControl=clean, recorded=[], matching=[])
        policy = None
        for path, summary in receipts:
            if summary['cohort'] != key:
                continue
            evidence = dict(path=str(path.relative_to(ROOT)), seed=summary['campaignSeed'],
                            passes=summary['freshGatePasses'], gate=summary['gate'])
            result['recorded'].append(evidence)
            if not current:
                continue
            try:
                if scopes.active(spec, key):
                    if policy is None:
                        policy = scopes.Scopes(suite, ROOT, bun, [key], spec=spec)
                    policy.require_pass(key, summary, env)
                else:
                    # Unscoped results bind the entire suite and candidate. Do
                    # not substitute source hashes for an unknown engine tree.
                    assert summary['bun'] == env['bun'] and summary['python'] == env['python']
                    import subprocess
                    revision = path.parent / 'revision.json'
                    record = json.loads(revision.read_text()) if revision.exists() else {}
                    if record.get('engine') == summary['engine'] and 'serverTree' in record:
                        tree = record['serverTree']
                    else:
                        tree = subprocess.check_output(['git', '-C', ROOT, 'rev-parse', summary['engine'] + ':server'],
                                                       stderr=subprocess.DEVNULL, text=True).strip()
                    assert tree == env['serverTree']
                    paths = scopes.checked_paths(ROOT, [spec['script'], *spec.get('checksumFiles', [])])
                    assert scopes.hashes(paths) == summary['candidateChecksums']
                    project = scopes.checked_paths(suite.parent, [suite.name, 'adapter.py', *spec.get('adapterFiles', [])])
                    if suite.with_suffix('.sources.json').exists():
                        project[suite.with_suffix('.sources.json').name] = suite.with_suffix('.sources.json')
                    project.update({f'runner/{name}': p for name, p in scopes.checked_paths(scopes.TOOLS, scopes.RUNNER).items()})
                    if summary.get('mode') == 'lockstep':
                        project.update({'lockstep/planner': ROOT / 'sdk/navgrid/planner-client.ts',
                                        'lockstep/game-clock': ROOT / 'sdk/execution-context.ts',
                                        'lockstep/world': ROOT / 'server/engine/src/engine/World.ts'})
                        for label, directory in (('client', scopes.TOOLS / 'lockstep'),
                                                 ('engine', ROOT / 'server/engine/tools/lockstep')):
                            project.update({f'lockstep/{label}/{p.name}': p for p in directory.iterdir() if p.is_file()})
                    assert scopes.hashes(project) == summary['suiteChecksums']
                    rows = plan(spec, key, summary['campaignSeed'])
                    assert summary['verified'] == sum(c['outcome'] == 'pass' for c in rows)
                    assert summary['expectedBlocks'] == sum(c['outcome'] == 'block' for c in rows)
                result['matching'].append(evidence)
            except (AssertionError, ValueError, OSError, KeyError):
                pass
            except Exception as error:
                import subprocess
                if not isinstance(error, subprocess.CalledProcessError):
                    raise
        results[key] = result
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--current', action='store_true', help='Recompute scopes against the local checkout and pinned runtime')
    args = parser.parse_args()
    bun = shutil.which('bun')
    env = scopes.environment(bun, ROOT) if args.current else None
    status = {issue: inspect(HERE / 'projects' / slug / 'suite.json', bun, env, args.current)
              for issue, slug in QUESTS.items()}
    print(json.dumps(status, indent=2))


if __name__ == '__main__':
    main()

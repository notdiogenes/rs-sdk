"""Inventory Heroes’ Quest fixture setup. Nothing here launches a world or awards test credit."""
import argparse
import json
from pathlib import Path
import sys

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import load_adapter
    from suite import cohort_layout, load, plan
finally:
    sys.path.pop(0)


def placeholder(case):
    """Recognize only the explicit probe and fallback stubs used by the generators."""
    f = case['fixture']
    marked = f.get('group') in ('gang-pending', 'arm-pending', 'bridge-pending') or (
        f.get('group') == 'phoenix-pair' and f.get('pending') is True)
    target = case.get('supplyTarget')
    if target:
        # Original individual sources have no group. Paired generators also use itemId/source.
        original = f == dict(item=target['id'], force=target['source'], disableEarlier=True)
        if (marked or original) and f.get('itemId', f.get('item')) == target['id'] and (
                f.get('source', f.get('force')) == target['source']):
            return 'missingSources'
    elif marked and f.get('probe') in case['scenarios']:
        return 'pendingTests'
    return None


def expected_refusal(key, case, error):
    if not isinstance(error, ValueError):
        return False
    reason = str(error)
    # Some unsupported gang transfer probes still fall through to adapter.seed_config.
    return ((reason.startswith('Pending ') and reason.endswith(case['id'])) or
            reason.startswith(f"{key}/{case['id']} remains pending: no isolated ") or
            reason == 'Only preflight through Entrana is wired. Complete the selected checkpoint before running it.')


def inspect_cohort(spec, adapter, key, seed):
    row = dict(declared=len(spec['cohorts'].get(key, {}).get('cases', [])), planned=0, seeded=0,
               missingSources=0, pendingTests=0, pending=[], errors=[])
    try:
        cases = plan(spec, key, seed)
    except Exception as error:
        row['errors'].append(dict(phase='plan', error=type(error).__name__, reason=str(error)))
        return row
    row['planned'] = len(cases)
    for case in cases:
        kind = placeholder(case)
        try:
            config = adapter.seed_config(case)
            if kind:
                raise RuntimeError('Pending placeholder unexpectedly produced a save')
            if not isinstance(config, dict) or not {
                'bank', 'coins', 'equipment', 'inventory', 'position', 'skills', 'varps'
            }.issubset(config):
                raise ValueError('Incomplete Heroes save configuration')
        except Exception as error:
            detail = dict(case=case['id'], seed=case['seed'], scenarios=case['scenarios'],
                          error=type(error).__name__, reason=str(error))
            if 'supplyTarget' in case:
                detail['supplyTarget'] = case['supplyTarget']
            if kind and expected_refusal(key, case, error):
                row[kind] += 1
                row['pending'].append(dict(kind=kind, **detail))
            else:
                row['errors'].append(dict(phase='seed', **detail))
        else:
            row['seeded'] += 1
    return row


def inventory(spec, adapter, seed=193):
    # Include missing cohort definitions as well as stale, unregistered ones.
    names = dict.fromkeys([*cohort_layout(spec), *spec['cohorts']])
    rows = {key: inspect_cohort(spec, adapter, key, seed) for key in names}
    totals = {}
    for kind in ('individual', 'pair', 'end-to-end'):
        members = [row for key, row in rows.items() if (
            'end-to-end' if key == 'end-to-end' else 'pair' if '--' in key else 'individual') == kind]
        totals[kind] = dict(cohorts=len(members),
                            fullySeeded=sum(r['seeded'] == r['planned'] > 0 for r in members),
                            errors=sum(len(r['errors']) for r in members))
        for field in ('declared', 'planned', 'seeded', 'missingSources', 'pendingTests'):
            totals[kind][field] = sum(r[field] for r in members)
    return dict(kind='Seed construction only', seed=seed, totals=totals, rows=rows)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed', type=int, default=193)
    parser.add_argument('--json', action='store_true', help='Include every pending probe and error')
    args = parser.parse_args(argv)
    report = inventory(load(PROJECT / 'suite.json'), load_adapter(PROJECT / 'adapter.py'), args.seed)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"Seed construction only, campaign seed {args.seed}. No gameplay credit.")
        for kind, totals in report['totals'].items():
            print(kind, ' '.join(f'{key}={value}' for key, value in totals.items()))
    for key, row in report['rows'].items():
        for failure in row['errors']:
            print(key, json.dumps(failure, ensure_ascii=False), file=sys.stderr)
    return int(any(row['errors'] for row in report['rows'].values()))


if __name__ == '__main__':
    sys.exit(main())

"""Audit Heroes' Quest historical outcomes without awarding qualification credit."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import sha256
import json

import fixture_coverage as setup

PROJECT = setup.PROJECT
REPORT = PROJECT / 'case-coverage.md'
GROUPS = ('Individual stages', 'Adjacent pairs', 'End-to-end')


def identity(case):
    return case['id'], json.dumps(case.get('values'), sort_keys=True)


def receipts(directory):
    """Read campaign indexes and their explicitly referenced historical shards."""
    for index in sorted(directory.glob('*.json')):
        data = json.loads(index.read_text())
        if not isinstance(data, dict) or 'cohort' not in data:
            continue
        for record in data.get('fixtures', []):
            yield data['cohort'], record, index
        for part in data.get('parts', []):
            path = (directory / part['path']).resolve()
            path.relative_to(directory.resolve())
            raw = path.read_bytes()
            if part.get('sha256') and sha256(raw).hexdigest() != part['sha256']:
                raise ValueError(f'Changed evidence part {path}')
            for record in json.loads(raw):
                yield data['cohort'], record, path


def classify(plans, records):
    """Keep every outcome so a repeat or later failure cannot inflate coverage."""
    history = defaultdict(list)
    excluded = Counter()
    for key, record, path in records:
        if not record.get('finishedAt'):
            excluded['unfinished'] += 1
            continue
        case = record.get('case', record)
        variant = identity(case)
        planned = plans.get(key, {}).get(variant)
        if not planned or any(case.get(k) != planned.get(k) for k in ('fixture', 'scenarios')):
            excluded['different'] += 1
            continue
        outcome = record['outcome']
        if outcome in ('pass', 'block') and (
                not record.get('checkpointSaveSha256') or not record.get('checkpointCrcValid', True)):
            raise ValueError(f'Missing or invalid checkpoint in {path}')
        history[key, variant].append((datetime.fromisoformat(record['finishedAt']), outcome, path))
    return history, excluded


def summarize(key, cases, availability, history):
    if availability['errors']:
        raise ValueError(f"{key} setup errors: {availability['errors']}")
    counts = Counter(total=len(cases), ready=availability['seeded'], slots=availability['planned'],
                     missing=availability['missingSources'] + availability['pendingTests'])
    examples, failures = [], []
    for variant, case in cases.items():
        item = 'supplyTarget' in case
        counts['items'] += item
        results = sorted(history.get((key, variant), []), reverse=True)
        if not results:
            counts['untried'] += 1
            continue
        best = next((r for r in results if r[1] == case['outcome']), None)
        if best:
            counts['matched'] += 1
            counts[best[1]] += 1
            counts['sources'] += item
            examples.append(best)
        else:
            counts['failed'] += 1
        if results[0][1] != case['outcome']:
            failures.append((key, case['id'], results[0][2], bool(best)))
    return counts, max(examples)[2] if examples else None, failures


def group(key):
    return GROUPS[2 if key == 'end-to-end' else int('--' in key)]


def receipt(path):
    return path.relative_to(PROJECT).as_posix()


def render():
    spec = setup.load(PROJECT / 'suite.json')
    available = setup.inventory(spec, setup.load_adapter(PROJECT / 'adapter.py'), 193)
    plans = {key: {identity(c): c for c in setup.plan(spec, key, 193)} for key in available['rows']}
    history, excluded = classify(plans, receipts(PROJECT / 'evidence'))
    failures = []
    groups = defaultdict(dict)
    for key, cases in plans.items():
        stats, example, problems = summarize(key, cases, available['rows'][key], history)
        groups[group(key)][key] = stats, example
        failures.extend(problems)
    lines = [
        '# Heroes’ Quest case coverage', '',
        '**Historical results across revisions.** Use [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) '
        'for current qualification. A successful normal route covers one starting condition. It leaves the other '
        'cases in that stage open.', '',
        '| Scope | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ]
    for label in GROUPS:
        members = groups[label]
        total = sum((row for row, _ in members.values()), Counter())
        lines.append(f'| {label} ({len(members)}) | {cells(total)} |')
    lines += [
        '', '**Matched** counts distinct cases that met their expected outcome at least once. '
        '**Failed only** counts distinct cases with attempts but no matching result. **Untried** means no finished receipt '
        'matched the case definition. Item sources are a subset of these cases.', '',
        '**Saves ready** counts planned slots that can construct a starting save. Missing setup counts the rest. '
        'The planner can repeat a case to fill the minimum run size, so setup totals can exceed distinct cases.', '',
        '## Latest failures', '',
    ]
    for key, case, path, earlier in failures:
        label = 'previously matched' if earlier else 'no matching result'
        lines.append(f'- **{key}** · [{case}]({receipt(path)}) · {label}')
    if not failures:
        lines.append('No latest failures among attempted cases.')
    for label in GROUPS:
        lines += ['', f'## {label}', '',
                  '| Cohort | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup | Latest match |',
                  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |']
        for key, (row, example) in groups[label].items():
            link = f'[Receipt]({receipt(example)})' if example else '—'
            lines.append(f'| `{key}` | {cells(row)} | {link} |')
    lines += [
        '', '## Method', '',
        'The [planner](../../script-project/suite.py) expands the [manifest](suite.json) at seed 193. '
        'Deduplicate each cohort by case ID and dimension values. Compare the fixture and scenario list exactly '
        'against finished records in top-level [campaign files](evidence/) and their linked parts. '
        'Passes and expected refusals require a checkpoint hash and a valid CRC when recorded. '
        'The latest match column links one example per cohort.', '',
        f"Excluded {excluded['different']} records with other definitions and {excluded['unfinished']} unfinished records. "
        'The [setup audit](fixture-coverage.md) builds saves without playing. '
        'The [source index](item-fallbacks.md#source-index) lists the item cases. '
        'No dependency or release checks run here.', '',
        'Check this report from the repository root. Add `--write` to refresh it after publishing evidence.', '',
        '```sh', 'python3 -B control/bench/projects/heroes-quest/case_coverage.py', '```', '',
    ]
    return '\n'.join(lines)


def cells(c):
    items = f"{c['sources']:,}/{c['items']:,}" if c['items'] else '—'
    return (f"{c['matched']:,}/{c['total']:,} | {c['pass']:,} | {c['block']:,} | {c['failed']:,} | "
            f"{c['untried']:,} | {items} | {c['ready']:,}/{c['slots']:,} | {c['missing']:,}")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Regenerate case-coverage.md')
    content = render()
    if parser.parse_args().write:
        REPORT.write_text(content)
    elif not REPORT.exists() or REPORT.read_text() != content:
        raise SystemExit('Case coverage changed. Run with --write and review the diff.')

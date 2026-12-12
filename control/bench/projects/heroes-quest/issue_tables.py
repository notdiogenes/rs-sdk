"""Compare the saved Heroes issue tables to this checkout. No gameplay or status changes."""
import argparse
from collections import defaultdict
from pathlib import Path
import re
import sys

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from suite import cell, cohort_layout, issue_body, load, require, validate_spec
finally:
    sys.path.pop(0)

ITEMS = '## Item fallback specifications'
PAIRS = '### Overlapping checkpoint pairs'
ARCHIVED = 'accept--eel-kit'
ITEM_COLUMNS = ['Stage or pair', 'Item', 'ID × count', 'Sources', 'Result']
STAGE_COLUMNS = ['Cohort', 'Status', 'Kind', 'Seeded entry', 'Required observations in order',
                 'Fresh passes', 'Expected blocks', 'Failures', 'Evidence', 'Stage report']


def tables(text):
    """Read the compact item table and all checkpoint sections in document order."""
    found = {}
    heading = active = fence = None
    separator = False
    for number, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if line.startswith(('~~~', '```')):
            fence = None if fence == line[:3] else line[:3]
            continue
        if fence:
            continue
        if line.startswith('#'):
            heading = line
        if not line.startswith('|'):
            active = None
            continue
        cells = [v.strip() for v in re.split(r'(?<!\\)\|', line.strip('|'))]
        if cells in (ITEM_COLUMNS, STAGE_COLUMNS):
            require(heading and heading not in found, f'Line {number}: repeated or unlabelled table')
            require((heading == ITEMS) == (cells == ITEM_COLUMNS), f'Line {number}: wrong table heading')
            found[heading] = []
            active, separator = heading, True
        elif active:
            n = len(ITEM_COLUMNS if active == ITEMS else STAGE_COLUMNS)
            require(len(cells) == n and all(cells), f'Line {number}: expected {n} nonempty cells')
            if separator:
                require(all(re.fullmatch(r':?-+:?', v) for v in cells), f'Line {number}: invalid divider')
                separator = False
            else:
                found[active].append(cells)
        elif (len(cells) == len(STAGE_COLUMNS) and cells[0].startswith('`') or
              len(cells) == len(ITEM_COLUMNS) and '×' in cells[2]):
            raise ValueError(f'Line {number}: row outside its table')
    return found


def check_links(key, text, references, item_id=None):
    """An item ID or case name shared by a stage and a pair cannot bind their evidence."""
    links = re.findall(r'\]\(([^)]+)\)', text)
    for ref in re.findall(r'\]\[([^\]]+)\]', text):
        require(ref in references, f'{key}: unresolved reference {ref}')
        links.append(references[ref])
    for link in links:
        if report := re.search(r'(?:^|/)stage-reports/([\w-]+)\.md', link):
            require(report[1] == key, f'{key}: wrong stage report {report[1]}')
        if item_id is not None and (anchor := re.search(r'item-fallbacks\.md#([\w-]+)', link)):
            require(anchor[1] == f'{key}-{item_id}', f'{key}: wrong source anchor {anchor[1]}')
        if receipt := re.search(r'(?:^|/)evidence/([a-z0-9-]+)(?:\.json|/)', link):
            name = receipt[1]
            index = PROJECT / 'evidence' / (name + '.json')
            data = load(index) if index.is_file() else {}
            owner = data.get('cohort') if isinstance(data, dict) else None
            if owner:
                require(owner == key, f'{key}: evidence belongs to {owner}')
            else:
                require(name == key or name.startswith(key + '-') and not name.startswith(key + '--'),
                        f'{key}: unexpected receipt {name}')


def check_items(spec, text, rows, references):
    groups = defaultdict(list)
    for item in spec['itemFallbacks']:
        groups[item['cohort']].append(item)
    # Match item_fallbacks.py, grouping by first appearance while preserving item order.
    expected = [item for group in groups.values() for item in group]
    require(len(rows) == len(expected), f'Expected {len(expected)} item rows, found {len(rows)}')
    cases = {(key, case['id']): case for key in groups for case in spec['cohorts'][key]['cases']}
    for fields, item in zip(rows, expected):
        key, item_id = item['cohort'], item['itemId']
        values = [key, cell(item['item']), f"{item_id} × {item['count']}", str(len(item['sources']))]
        require(fields[:4] == values, f'{key}/{item_id}: expected {values}, found {fields[:4]}')
        check_links(key, fields[4], references, item_id)
        for source in item['sources']:
            case = cases.get((key, source['case']))
            checks = {'source-' + source['id'], 'required-items'}
            require(case and 'I02' in case['scenarios'] and checks.issubset(case['checks']),
                    f"{key}/{item_id}: missing local source case {source['case']}")
    counts = {key: sum(len(i['sources']) for i in items) for key, items in groups.items()}
    singles = [count for key, count in counts.items() if '--' not in key]
    pairs = [count for key, count in counts.items() if '--' in key]
    totals = (len(rows), len({r['itemId'] for r in expected}), sum(counts.values()),
              len(singles), sum(singles), len(pairs), sum(pairs))
    summary = text.split(ITEMS, 1)[1].split('|', 1)[0]
    match = re.search(r'([\d,]+) item rows for ([\d,]+) IDs and ([\d,]+) I02 cases\. '
                      r'The ([\d,]+) individual stages account for ([\d,]+) cases and '
                      r'([\d,]+) pairs account for ([\d,]+)', ' '.join(summary.split()))
    require(match and tuple(int(v.replace(',', '')) for v in match.groups()) == totals,
            f'Item summary should report {totals}')
    for label, key in [('Ice-kit', 'ice-kit'), ('Admission through ice-kit', 'accept--ice-kit')]:
        if claim := re.search(rf'\[{label}\]\([^)]+\) has ([\d,]+) (?:source )?setups', summary):
            require(int(claim[1].replace(',', '')) == counts[key], f'{key}: stale source count')
    return sum(counts.values())


def validate(spec, text):
    validate_spec(spec)
    layout = cohort_layout(spec)
    require(ARCHIVED not in layout, f'{ARCHIVED} is nonadjacent at J0')
    require(set(layout) == set(spec['cohorts']), 'Cohort definitions differ from the checkpoint graph')
    for key, (steps, _) in layout.items():
        require(spec['cohorts'][key]['steps'] == steps, f'{key}: inconsistent handoff order in suite')
    # Use the shared generator for canonical section order, entries and ordered effects.
    generated = issue_body(spec).split('## Readiness', 1)[1]
    expected = tables(generated)
    actual = tables(text)
    require(list(actual) == [ITEMS, *expected], 'Missing, repeated or reordered issue tables')
    references = dict(re.findall(r'^\[([^\]]+)\]:\s*(\S+)', text, re.M))
    sources = check_items(spec, text, actual[ITEMS], references)
    history = [r for r in actual[PAIRS] if r[0] == f'`{ARCHIVED}`']
    require(len(history) == 1, f'Keep one archived {ARCHIVED} row')
    row = history[0]
    require(re.search(r'\bnonadjacent\b.*\bJ0\b', row[1], re.I) and '🟢' not in row[1] and row[2] == 'pair'
            and row[5:9] == ['—', '0', '0', '—'] and row[9] != '—',
            f'{ARCHIVED}: explicitly document nonadjacent J0 history without credit')
    actual[PAIRS].remove(row)
    for heading, canonical in expected.items():
        observed = actual[heading]
        require([r[0] for r in observed] == [r[0] for r in canonical],
                f'{heading}: missing, duplicate or reordered cohort')
        for fields, reference in zip(observed, canonical):
            key = reference[0].strip('`')
            require(fields[2:5] == reference[2:5], f'{key}: expected kind, entry and ordered handoffs {reference[2:5]}')
            require('nonadjacent' not in fields[1].lower(), f'{key}: active cohort marked nonadjacent')
            passes = re.fullmatch(r'\d+/[1-9]\d*', fields[5]) or key == 'end-to-end' and fields[5] == '—'
            require(passes and all(v.isdigit() for v in fields[6:8]),
                    f'{key}: malformed pass, block or failure counts')
            check_links(key, ' '.join(fields[8:]), references)
    return dict(stages=len(spec['checkpoints']), pairs=len(actual[PAIRS]), lifecycle=1,
                historical=len(history), items=len(actual[ITEMS]), sources=sources)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('body', type=Path, help='Complete saved Markdown for Issue #193')
    args = parser.parse_args()
    try:
        summary = validate(load(PROJECT / 'suite.json'), args.body.read_text())
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print('Issue tables match the suite.', ' '.join(f'{k}={v}' for k, v in summary.items()))


if __name__ == '__main__':
    main()

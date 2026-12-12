"""Refresh the project’s ordered item tables without transferring results across cohorts."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import sys

import fixture_coverage

PROJECT = Path(__file__).resolve().parent
START = '<!-- item-fallbacks:start -->'
END = '<!-- item-fallbacks:end -->'
SETUP = 'Needs setup'
UNRUN = 'No matching run'


def missing_sources(spec):
    """Use the fixture inventory and surface unexpected seed errors."""
    report = fixture_coverage.inventory(spec, fixture_coverage.load_adapter(PROJECT / 'adapter.py'))
    missing = set()
    for cohort, row in report['rows'].items():
        if row['errors']:
            raise ValueError(f"Fixture check failed for {cohort}: {row['errors'][0]}")
        for entry in row['pending']:
            if entry['kind'] == 'missingSources':
                missing.add((cohort, entry['case']))
    return missing


def statuses(text):
    """Keep manually recorded links with the same cohort, ID, count, source and case."""
    saved = {}
    group = None
    for line in text.splitlines():
        if title := re.fullmatch(r'## ([a-z0-9-]+) (\d+)', line):
            group = (title[1], int(title[2]))
            count = None
        elif amount := re.match(r'^\*\*.* × (\d+)\*\*', line):
            count = int(amount[1])
        elif re.match(r'^\| \d+ \|', line):
            if not group or not count or not line.endswith(' |'):
                raise ValueError(f'Unrecognized item row: {line}')
            _, source, _, _, case, status = line[2:-2].split(' | ', 5)
            # Refresh availability without losing earlier probe links.
            status = status.removeprefix(SETUP + ' · ').removeprefix(UNRUN + ' · ')
            if status not in ('Pending', SETUP, UNRUN):
                key = (*group, count, source, case)
                if key in saved:
                    raise ValueError(f'Duplicate item result: {key}')
                saved[key] = status
    return saved


def linked_resolver(text, root):
    def link(match):
        path = Path(match[1])
        if not (root / path).is_file():
            raise ValueError(f'Missing resolver: {path}')
        return f'[{match[0]}](../../../{path.relative_to("control")})'

    return re.sub(r'(control/[\w/-]+\.ts)(?:#\w+)?', link, text)


def cell(value):
    return str(value).replace('|', '&#124;').replace('\n', '<br>')


def render(spec, previous, root):
    if previous.count(START) != 1 or previous.count(END) != 1:
        raise ValueError('Keep one pair of item table markers')
    before, tables = previous.split(START)
    tables, after = tables.split(END)
    saved = statuses(tables)
    missing = missing_sources(spec) if 'cohorts' in spec else set()
    notes = {(m[1], int(m[2])): m[3].strip() for m in re.finditer(
        r'^## ([a-z0-9-]+) (\d+)\n\n(.*?)^\*\*', tables, re.M | re.S) if m[3].strip()}
    items = spec['itemFallbacks']
    cohorts = defaultdict(list)
    for item in items:
        cohorts[item['cohort']].append(item)
    pairs = sum(len(i['sources']) for i in items if '--' in i['cohort'])
    total = sum(len(i['sources']) for i in items)
    lines = [
        '', '', '## Source index', '',
        f"The [suite](suite.json) declares {len(items):,} item rows for {len({i['itemId'] for i in items}):,} "
        f"distinct IDs across {len(cohorts)} stages and pairs. Its {total:,} ranked source cases include "
        f"{total - pairs:,} individual checks and {pairs:,} paired checks.", '',
        '| Stage or pair | Item ID × quantity | Sources |',
        '| --- | --- | ---: |',
    ]
    for group, rows in cohorts.items():
        links = [f"[{i['itemId']} × {i['count']}](#{group}-{i['itemId']})" for i in rows]
        size = sum(len(i['sources']) for i in rows)
        lines.append(f"| {group} | {' · '.join(links)} | {size} |")
    for group, rows in cohorts.items():
        for item in rows:
            item_id, count = item['itemId'], item['count']
            lines.extend(['', f'## {group} {item_id}', ''])
            if note := notes.pop((group, item_id), None):
                lines.extend([note, ''])
            lines.extend([
                f"**{item['item']} × {count}** · {item['limits']}", '',
                'Resolver — ' + linked_resolver(item['resolver'], root), '',
                'Verify — ' + item['handoff'], '',
                '| Rank | Source | Requires | Force | I02 case | Status |',
                '| --- | --- | --- | --- | --- | --- |',
            ])
            for rank, source in enumerate(item['sources'], 1):
                key = (group, item_id, count, source['id'], source['case'])
                fields = [rank, source['id'], source['requires'], source['fault'], source['case']]
                status = saved.pop(key, '')
                if not status or status.startswith('Earlier probe · '):
                    label = SETUP if (group, source['case']) in missing else UNRUN
                    status = label + (' · ' + status if status else '')
                lines.append('| ' + ' | '.join(map(cell, fields)) + ' | ' + status + ' |')
    if notes:
        raise ValueError(f'Move retired notes to history before regenerating: {list(notes)}')
    if saved:
        raise ValueError(f'Move retired results to history before regenerating: {list(saved)}')
    return before + START + '\n'.join(lines) + '\n\n' + END + after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Refresh item-fallbacks.md after reviewing retired rows')
    args = parser.parse_args()
    spec = json.loads((PROJECT / 'suite.json').read_text())
    path = PROJECT / 'item-fallbacks.md'
    old = path.read_text()
    new = render(spec, old, PROJECT.parents[3])
    if old != new:
        if not args.write:
            print('Stale item tables. Run item_fallbacks.py --write and review the diff.', file=sys.stderr)
            return 1
        path.write_text(new)
    return 0


if __name__ == '__main__':
    sys.exit(main())

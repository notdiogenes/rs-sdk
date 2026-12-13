"""Publish finished Heroes campaigns. Pass one or more RUN_DIRECTORY EVIDENCE_STEM pairs."""
import argparse
from collections import Counter
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import re
from zlib import crc32

EVIDENCE = Path(__file__).resolve().parent / 'evidence'
PREFIX = '[rs-activity-audit] '
META = ('cohort campaignSeed candidate engine bun python liteBackend tickMs world jobs '
        'candidateChecksums suiteChecksums').split()
COUNTS = 'verified expectedBlocks failures incomplete unchanged interrupted gate freshGatePasses'.split()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def select(record, fields):
    return {k: record[k] for k in fields.split() if k in record}


def clean(value):
    """Keep adapter checks, omitting local actors, credentials, chats and machine-specific errors."""
    if isinstance(value, list):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()
                if not re.search('password|credential|authorization|cookie|secret|token|account|username|chat|'
                                 'gameMessages|sender|profile|^env$', k, re.I)}
    if isinstance(value, str):
        timeout = re.fullmatch(r'Command .*?(timed out after [0-9.]+ seconds)', value)
        if timeout:
            return 'Command ' + timeout[1]
        value = re.sub(r'(?i)(?:[a-z]+://|(?<![A-Za-z0-9_.-])/[^ /]+/|\b(?:rp|sp|hp)[0-9a-f]{9,16}\b|127\.0\.0\.1|localhost:)\S*', '[local]', value)
        return re.sub(r'(?is)(password|authorization|bearer|token|secret|bot_username|cookie)\b.*', '[redacted]', value)
    return value


def frame(state):
    player = state['player']
    return dict(tick=state['tick'], tile=[player[k] for k in ('worldX', 'worldZ', 'level')],
                journal=state['questJournal']['7363'], points=state['questPoints'],
                slots=len(state['inventory']), dialog=state['dialog']['isOpen'], modal=state['modalInterface'],
                **select(player, 'hp maxHp lifeId isDead'),
                inventory=[[i['id'], i['count']] for i in state['inventory']],
                equipment=[[i['slot'], i['id']] for i in state['equipment']])


def audit(path):
    """Keep compact action and state evidence, excluding unrelated journal rows."""
    with path.open(errors='replace') as stream:
        for line in stream:
            if not line.startswith(PREFIX):
                delayed = re.match(r'Checkpoint logout deferred after combat (\d+) (\d+)$', line)
                if delayed:
                    yield dict(kind='check', name='logout-deferred', start=int(delayed[1]), tick=int(delayed[2]))
                missing = re.match(r"error: Cannot find module '([a-zA-Z0-9_.@/-]+)'", line)
                if missing:
                    yield dict(kind='failure', name='module-not-found', module=Path(missing[1]).name)
                continue
            event = json.loads(line[len(PREFIX):])
            if event['kind'] == 'state':
                if event.get('player'):
                    yield dict(kind='state', name='game-snapshot', tick=event['tick'],
                               player=select(event['player'], 'x z plane hp inCombat'))
                continue
            row = select(event, 'kind name tick step next outcome success reason source itemId requested acquired '
                         'remaining lifeId previousLife questPoints fault component dispatched protect protected '
                         'prayer meals pickaxe freeSlots returning previous opened signal targetType targetId '
                         'npc index hp damage x z level raw cooked received loc')
            row = {k: v for k, v in row.items() if not isinstance(v, (dict, list))}
            # A pickup has numeric before/after balances. Other records put whole
            # frames under those same keys. Never export the latter verbatim.
            for key in ('npcId', 'attackTick', 'killTick', 'scanTick', 'before', 'after', 'count', 'wornSlot',
                        'shield', 'rod', 'bait', 'jail', 'dusty', 'tolerance', 'price', 'coinsSpent'):
                if type(event.get(key)) is int:
                    row[key] = event[key]
            if event.get('evidence') in ('server_credit', 'zero_hitpoints'):
                row['evidence'] = event['evidence']
            if event['name'] == 'quest-travel':
                point = event.get('destination') or {}
                row['destination'] = {k: v for k, v in point.items()
                                      if k in ('x', 'z', 'level', 'tolerance') and type(v) is int}
                arrival = event.get('after') or {}
                player = arrival.get('player') or {}
                row['arrival'] = {k: v for k, v in player.items()
                                  if k in ('x', 'z', 'plane') and type(v) is int}
                if type(arrival.get('tick')) is int:
                    row['tick'] = arrival['tick']
            if event['name'] == 'travel-waypoint-stalled':
                for key in ('position', 'waypoint'):
                    point = event.get(key)
                    if isinstance(point, dict):
                        row[key] = {k: point[k] for k in ('x', 'z', 'level') if type(point.get(k)) is int}
            if isinstance(event.get('journal'), str):
                row['journal'] = event['journal']
            if event['kind'] == 'failure' and event.get('message'):
                row['message'] = event['message'].splitlines()[0][:350]
            if event['kind'] == 'action':
                row['parameters'] = {k: v for k, v in event.get('parameters', {}).items()
                                     if isinstance(v, (bool, int, float))}
            for field in ('state', 'before', 'after'):
                state = event.get(field)
                if not isinstance(state, dict) or 'tick' not in state:
                    continue
                row.setdefault('tick', state['tick'])
                if state.get('player') and event['name'] != 'walkTo':
                    row[field] = select(state['player'], 'x z plane hp inCombat')
                break
            yield row


def full_partner(directory, receipt):
    """A second controller can fail before the adapter returns any observation."""
    partner = directory / 'partner'
    primary = receipt['case']['values']['gang']
    role = {'phoenix': 'black-arm', 'black-arm': 'phoenix'}[primary]
    result = dict(role=role, frames={}, audit=[])
    initial, log = partner / 'initial.json', partner / 'task.log'
    if not initial.is_file():
        require(not log.exists(), 'Partner log without a matching login')
        return result
    state = json.loads(initial.read_text())
    require(state['player']['name'].casefold() == 'hp' + receipt['account'][2:],
            'Partner login does not match the primary fixture')
    varps = json.loads((partner / 'seed-config.json').read_text())['varps']
    require((varps.get('145', 0), varps.get('146', 0)) == ((4, 0) if role == 'black-arm' else (0, 10))
            and varps.get('188') == 0, 'Unexpected partner gang or quest progress')
    result['frames']['initial'] = frame(state)
    result['saveSha256'] = sha256((partner / 'initial.sav').read_bytes()).hexdigest()
    if log.is_file():
        result['taskLogSha256'] = sha256(log.read_bytes()).hexdigest()
        result['audit'] = list(audit(log))
    return result


def fixture(path, metadata, case):
    raw = path.read_bytes()
    receipt = json.loads(raw)
    require(all(receipt[k] == v for k, v in metadata.items()), 'Mixed campaign metadata')
    require(receipt['case'] == case, 'Receipt does not match the planned fixture')
    row = select(receipt, 'startedAt finishedAt outcome gameVersion saveSha256 checkpointSaveSha256 '
                          'case observation reloadChecks error')
    if 'scope' in metadata:
        calls = receipt.get('sdkCalls', [])
        require(isinstance(calls, list) and (calls or receipt['outcome'] == 'fail') and
                all(isinstance(c, str) and re.fullmatch(r'sdk/(index|actions)\.ts#(BotSDK|BotActions)\.\w+', c)
                    for c in calls), 'Invalid SDK trace')
        require(re.fullmatch(r'[a-f0-9]{64}', receipt['caseDigest']), 'Invalid case digest')
        row.update(sdkCalls=calls, caseDigest=receipt['caseDigest'])
    row['receiptSha256'] = sha256(raw).hexdigest()
    row['elapsedSeconds'] = round((datetime.fromisoformat(row['finishedAt']) -
                                   datetime.fromisoformat(row['startedAt'])).total_seconds(), 3)
    row['frames'] = {field: frame(receipt[field]) for field in ('initial', 'final', 'reloaded') if field in receipt}
    row['scriptExits'], row['audit'] = [], []
    for script in receipt['scriptExits']:
        relative = Path(script['script']).parts
        name = '/'.join(relative[relative.index('control'):]) if 'control' in relative else relative[-1]
        log = Path(script['log']).name
        row['scriptExits'].append(dict(script=name, log=log, exit=script['exit']))
        if log in ('task.log', 'resume.log', 'logout.log'):
            row.setdefault('logoutAudit' if log == 'logout.log' else 'audit', []).extend(audit(path.parent / log))
    if metadata['cohort'] == 'end-to-end' and case.get('fixture', {}).get('group') == 'full':
        row['partner'] = full_partner(path.parent, receipt)
        if (path.parent / 'task.log').is_file():
            row['taskLogSha256'] = sha256((path.parent / 'task.log').read_bytes()).hexdigest()
    for file, key in [('initial.sav', 'saveSha256'), ('checkpoint.sav', 'checkpointSaveSha256')]:
        if key in row:
            data = (path.parent / file).read_bytes()
            require(sha256(data).hexdigest() == row[key], f'Changed {file}')
            if file == 'checkpoint.sav':
                row.update(checkpointHeader=data[:4].hex(), matchesSeedFile=row[key] == row['saveSha256'],
                           checkpointCrcValid=crc32(data[:-4]) == int.from_bytes(data[-4:], 'big'))
    if row['outcome'] != 'fail':
        require(row['outcome'] == case['outcome'] == row['observation']['outcome'] and
                row.get('reloadChecks', {}).get('saved-checkpoint') and 'reloaded' in row['frames'] and
                row.get('checkpointHeader') == '2004000a' and row['checkpointCrcValid'] and not row['matchesSeedFile'],
                'Missing or invalid verified checkpoint')
    return clean(row)


def export(folder):
    """Bind completed receipts to their original plan and summary without awarding any new credit."""
    raw = (folder / 'plan.json').read_bytes()
    plan = json.loads(raw)
    summary = json.loads((folder / 'summary.json').read_text())
    metadata = {key: plan[key] for key in [*META, 'accountTag']}
    if 'scope' in plan:
        metadata['scope'] = plan['scope']
    require(all(summary[k] == v for k, v in metadata.items()), 'Summary does not match plan')
    index = {key: summary[key] for key in [*META, *COUNTS]}
    if 'scope' in metadata:
        dependencies = json.loads((folder / 'dependencies.json').read_text())
        checksum = sha256(json.dumps(dependencies, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        require(checksum == metadata['scope']['digest'], 'Changed dependency manifest')
        index['scope'] = metadata['scope']
    index['planSha256'] = sha256(raw).hexdigest()
    require(len({case['seed'] for case in plan['fixtures']}) == len(plan['fixtures']), 'Duplicate fixture seeds')
    planned = {f"{i:03}-{case['id']}": case for i, case in enumerate(plan['fixtures'], 1)}
    rows = index['fixtures'] = []
    for path in sorted(folder.glob('*/receipt.json')):
        require(path.parent.name in planned, 'Unexpected receipt')
        rows.append(fixture(path, metadata, planned[path.parent.name]))
    totals = Counter(row['outcome'] for row in rows)
    expected = Counter({'pass': index['verified'], 'block': index['expectedBlocks'], 'fail': index['failures']})
    require(all(totals[k] == expected[k] for k in totals.keys() | expected.keys())
            and index['incomplete'] == len(planned) - len(rows), 'Receipt totals differ from summary')
    success = index['unchanged'] and not index['interrupted'] and not index['incomplete'] and not index['failures']
    require(index['gate'] in (('pass', 'replay') if success else ('fail',))
            and index['freshGatePasses'] == (index['verified'] if index['gate'] == 'pass' else 0),
            'Invalid campaign credit')
    if index['gate'] == 'pass':
        require(index['verified'] > 0, 'Fresh campaign has no confirmed passes')
    return index


def publish(folder, stem, destination=EVIDENCE):
    require(re.fullmatch('[a-z0-9-]+', stem), 'Expected a filename stem')
    target = destination / (stem + '.json')
    index = export(folder)
    require(stem.startswith(index['cohort'] + '-'), 'Prefix the evidence stem with its cohort')
    # Insert line breaks between objects, never inside a quoted diagnostic.
    encoder = json.JSONEncoder(ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    parts = []
    for token in encoder.iterencode(index):
        parts.append(',\n' if token == ',' and parts and parts[-1] == '}' else token)
    with target.open('x') as out:
        out.write(''.join(parts) + '\n')
    return target


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pairs', nargs='+', metavar='RUN_OR_STEM')
    args = parser.parse_args()
    if len(args.pairs) % 2:
        parser.error('Provide RUN_DIRECTORY EVIDENCE_STEM pairs')
    for source, stem in zip(args.pairs[::2], args.pairs[1::2]):
        print(publish(Path(source), stem))

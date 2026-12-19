"""Observe replacement notes and mould during the genuine Dwarf Cannon delivery dialogue."""
import json

from load_supplies import NOTES, complete, dispatched, marker, verify_reload
from suite import require
from support import HERE, MOULD, events, start


def replacement(initial, trace, rows, source):
    require(initial['questJournal'].get('7356') == 'in-progress', 'Missing Dwarf Cannon delivery status')
    require(any(e['name'] == 'quest-journal-read' and e['component'] == 7356 and
                e['outcome'] == 'complete' and e['status'] == 'in-progress' for e in trace),
            'No fresh delivery journal')
    talks = [r for r in rows if r['event'] == 'talk']
    targets = [e for e in trace if e['name'] == 'quest-dialogue-target' and e.get('target', {}).get('id') == 209]
    expected = [0,1] if source == 'replacement' else [1]
    require(len(targets) == len(talks) and [r['notes'] for r in talks] == expected
            and all(r['moulds'] == 0 for r in talks), 'Wrong Nulodion visits or notes before mould replacement')
    if source != 'carried':
        require(any(e['name'] == 'quest-bank-loadout' and any(
                item['id'] == NOTES and item['carried'] == expected[0] for item in e.get('supplies', [])) for e in trace),
                'No evidence of banked or unavailable notes')
    require(not dispatched(trace, 'shopBuy') and talks[-1]['tick'] < marker(trace, MOULD, 'replacement')['tick'],
            'Expected free replacement after showing notes')
    return dict(tick=talks[-1]['tick'], count=talks[-1]['notes'], visits=talks, npc=209)


def verify_change(trace, rows):
    advances = [r for r in rows if r['event'] == 'advance']
    rejected = [r for r in rows if r['event'] == 'stale']
    require(len(advances) == len(rejected) == 1, 'Expected one dialogue race')
    old, new = advances[0], rejected[0]
    require(old['page'] == new['previous'] != new['page'] and new['tick'] > old['tick']
            and not new['success'] and new['reason'] == 'stale_dialog', 'Obsolete click was not rejected')
    require(any(e['name'] == 'quest-dialogue-click-retry' and e['pageId'] == old['page']
                and e['reason'] == 'stale_dialog' for e in trace), 'Controller did not retry the stale guard')
    accepted = [r for r in rows if r['event'] == 'controller' and r['success']]
    require(accepted and accepted[0]['page'] == new['page'] and all(r['continuation'] for r in accepted),
            'Controller missed the replacement page or clicked an unintended choice')
    require(len(dispatched(trace, 'clickDialogOption')) == len(accepted), 'Unaccounted dialogue dispatch')
    return dict(advanceTick=old['tick'], staleTick=new['tick'], reason=new['reason']), dict(
        guarded=len(accepted), retryTick=accepted[0]['tick'], unintended=0)


def exercise(game, case, initial, api):
    api['entry'](game, case, initial)
    target = case['supplyTarget']
    change = 'D01' in case['scenarios']
    journal = game.directory / 'dialogue.jsonl'
    env = {'RS_BENCH_DIALOGUE':str(journal), 'RS_BENCH_ADVANCE':'1' if change else '0'}
    require(start(game, case, preload=[HERE / 'dialogue-change.ts'], env=env).wait() == 0,
            'Nulodion recovery failed, see task.log')
    trace = events(game)
    rows = [json.loads(line) for line in journal.read_text().splitlines()]
    proof = replacement(initial, trace, rows, target['source'] if target['id'] == NOTES else 'carried')
    result = complete(game, case, initial, api, proof)
    if change:
        result['faults']['D01'], result['checks']['dialogue'] = verify_change(trace, rows)
    return result

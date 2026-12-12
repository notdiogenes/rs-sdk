"""J1 D01. Leave the real Achietties help choices open for the normal controller."""
from pathlib import Path

HELP = ['Any hints on getting the thieves armband?', 'Any hints on getting the feather?',
        'Any hints on getting the eel?', "I'll start looking for all those things then."]


def case():
    return dict(id='unexpected-help-menu', outcome='pass', dimensions={'gang': ['phoenix']},
                fixture=dict(group='core', pack=[2149], bank=[1580], worn=[], next='entrana',
                             source='bank', skills={}, fault='dialog'),
                scenarios=['D01'], checks=['handoff-1'], reloadChecks=['saved-checkpoint'])


def single(events, name):
    event, = [e for e in events if e['name'] == name]
    return event


def verify_journal(events, count, initial, *, strict=False):
    """Validate J1 resumes. Strict routes have no later objective reads."""
    # Journal contents can be identical across lives. Walk through the stream in order.
    active, admitted, read, receipts = None, None, False, []
    life = initial['player']['lifeId']
    click = timeout = failed = retry = None
    reason = 'waitForCondition timed out'
    missing = 'Journal 7363: waitForCondition timed out without a verified same-life reread'
    for e in events:
        name = e['name']
        # A later read (e.g. immediately after catching a lava eel) can
        # have its own combat interruption. It never starts a new admission.
        window = active or admitted
        if admitted and (failed or retry):
            assert not name.endswith('-ready') and name != 'heroes-exit', missing
            if e.get('kind') == 'action' and e.get('outcome') == 'dispatched':
                assert name == 'closeModal' or (name == 'clickComponent' and
                    e.get('parameters', {}).get('componentId') == 7363), missing
        if name == 'heroes-preflight-result':
            assert not failed and not retry, missing
            assert active is None and e['step'] == 'resume' and e['journal'] == 'in-progress'
            assert e['tick'] >= initial['tick'] and e['questPoints'] == 55
            active, admitted, read = e, None, False
            click = timeout = failed = retry = None
        elif name == 'heroes-death':
            assert not (active or failed or retry), 'Life changed during journal verification'
            admitted = click = timeout = None
        elif name == 'heroes-respawn':
            # The controller emits this after the new preflight and before its first click.
            assert active and not (click or read or failed or retry) and e['previousLife'] == life
            life = e['lifeId']
        elif window and name == 'clickComponent' and e.get('parameters', {}).get('componentId') == 7363:
            assert not failed and (not retry or not click), missing
            click, timeout = e, None
        elif window and name == 'state-observation':
            timeout = e
        elif name == 'quest-journal-read' and e.get('outcome') == 'failed':
            assert e['component'] == 7363 and window and not read and not failed, 'Unexpected failed journal read'
            assert click and click['kind'] == 'action' and click['outcome'] == 'dispatched', 'Missing journal click'
            assert timeout and timeout.get('kind') == 'check' and timeout.get('outcome') == 'timeout' and \
                timeout.get('timeoutMs') == 7000 and timeout.get('message') == reason, 'Unmatched journal failure'
            assert e.get('expectedTitle') == "^Heroes' Quest$" and e['after'] == timeout['after'], missing
            start = click['before']
            assert start['player']['inCombat'] or e['after']['player']['inCombat'], missing
            assert window['tick'] <= start['tick'] <= timeout['before']['tick'] \
                < e['after']['tick'], missing
            if admitted:
                assert admitted.get('lifeId') == life, missing
                for frame in (start, timeout['before'], e['after']):
                    assert frame['questPoints'] == 55 and frame['player']['hp'] > 0, missing
            if retry:
                assert retry['tick'] <= start['tick'], missing
            failed = e
        elif name == 'heroes-journal-retry':
            assert failed and e['kind'] == 'setback' and e['reason'] == reason and e['component'] == 7363, missing
            shift = 0 if not retry else (2 if retry['shift'] == 1 else 1)
            assert e.get('shift') == shift and failed['after']['tick'] + shift <= e['tick'], missing
            assert not retry or e['previous'] == retry['tick'], missing
            assert window['tick'] <= e['previous'] <= click['before']['tick'] < failed['after']['tick'] <= e['tick'], missing
            assert e['lifeId'] == life and e['questPoints'] == 55 and e['journal'] == 'in-progress', missing
            state = e['state']
            assert state['tick'] == e['tick'] and state['player']['hp'] > 0 and state['modal'] == -1 and not state['dialog']
            assert state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'
            retry, click, timeout, failed = e, None, None, None
        elif name == 'quest-journal-read':
            assert not strict or (active and not read), 'Unexpected extra journal confirmation'
            assert not failed and e['component'] == 7363 and e.get('outcome') == 'complete' and \
                e.get('status') == 'in-progress', 'Missing successful Heroes journal read'
            if retry:
                assert not read and not timeout and click and click['kind'] == 'action' and click['outcome'] == 'dispatched', missing
                assert click['before']['tick'] >= retry['tick'], missing
                if admitted:
                    assert click['before']['questPoints'] == 55 and click['before']['player']['hp'] > 0, missing
            if active:
                read = True
            else:
                # A completed objective read consumes its click and resets
                # the 0, 1, 2, 1 ... retry shifts for the next independent page.
                click = timeout = retry = None
        elif name == 'heroes-accepted':
            assert not failed and not (retry and not read), missing
            assert active and read and e['tick'] >= active['tick'] and e['journal'] == 'in-progress'
            if retry:
                assert e['lifeId'] == life and e['tick'] >= click['before']['tick'], missing
            receipts.append(e)
            admitted = None if strict else e
            active, read = None, False
            click = timeout = retry = None
    assert not failed and not retry, missing
    assert active is None and len(receipts) == count
    return receipts


def prepare(game, case, initial, records):
    assert case['steps'] in (['ice-kit'], ['ice-kit', 'rockslide']) and case['fixture']['fault'] == 'dialog'
    assert initial['questJournal']['7363'] == 'in-progress' and initial['questPoints'] == 55
    assert not initial['dialog']['isOpen'] and not initial['equipment']
    if case['steps'] == ['ice-kit']:
        assert [(i['id'], i['count']) for i in initial['inventory']] == [(2149, 1)]
    script = Path(__file__).with_name('ice-dialog.ts')
    setup = game.start_script(script, log='dialog.log', env={'RS_HEROES_ICE_FAULT': 'prepare-dialog'})
    assert setup.wait() == 0 and game.lite.poll() is None, 'Help menu setup failed, inspect dialog.log'
    events = records(game.directory / 'dialog.log')
    talk = single(events, 'talkToNpc')
    assert talk['target']['id'] == 796 and talk['outcome'] == 'dispatched'
    clicks = [e for e in events if e['name'] == 'clickDialogOption']
    assert all(e['option'] == 'Click here to continue' for e in clicks)
    assert sum(e['outcome'] == 'dispatched' for e in clicks) == 5
    assert all(e['name'] in ('talkToNpc', 'clickDialogOption', 'walkTo') for e in events if e['kind'] == 'action')
    opened = single(events, 'heroes-ice-help-open')
    assert opened['npc'] == 796 and [o['text'] for o in opened['options']] == HELP
    assert len({o['componentId'] for o in opened['options']}) == 4
    held = game.state()
    for key in ('questJournal', 'questPoints', 'skills', 'inventory', 'equipment'):
        assert held[key] == initial[key], 'Help menu setup changed ' + key
    assert held['inGame'] and held['player']['lifeId'] == opened['lifeId'] == initial['player']['lifeId']
    assert held['player']['level'] == 0 and held['player']['hp'] > 0
    assert max(abs(held['player']['worldX'] - 2904), abs(held['player']['worldZ'] - 3510)) <= 6
    dialog = held['dialog']
    assert dialog['isOpen'] and not dialog['isWaiting'] and dialog['pageId'] == opened['pageId']
    assert [o['text'] for o in dialog['options']] == HELP
    assert initial['tick'] <= talk['before']['tick'] < opened['tick'] <= held['tick']
    return dict(opened=opened, inheritedTick=held['tick'], continueTicks=[
        e['before']['tick'] for e in clicks if e['outcome'] == 'dispatched'])


def verify(game, case, initial, setup, events, live):
    assert case['steps'] in (['ice-kit'], ['ice-kit', 'rockslide']) and game.lite.poll() is None
    assert [path.name for path, _, _ in game.scripts] == ['ice-dialog.ts', 'heroes-quest.ts']
    entry = single(events, 'heroes-entry')['state']
    decision = single(events, 'heroes-preflight-result')
    assert entry['dialog'] and decision['state']['dialog'] and decision['step'] == 'resume'
    delay = single(events, 'heroes-ice-help-delay')
    before, after = delay['before'], delay['after']
    for frame in (before, after):
        assert frame['pageId'] == setup['opened']['pageId'] and frame['options'] == setup['opened']['options']
        assert frame['lifeId'] == initial['player']['lifeId']
        assert frame['journal'] == 'in-progress' and frame['questPoints'] == 55
    assert setup['inheritedTick'] <= entry['tick'] < decision['tick'] <= before['tick'] < after['tick']
    assert after['revision'] > before['revision']
    actions = [e for e in events if e['kind'] == 'action']
    close, button = actions[:2]
    assert close['name'] == 'closeModal' and close['outcome'] == 'dispatched' and close['before']['dialog']
    assert button['name'] == 'clickComponent' and button['parameters']['componentId'] == 7363
    assert button['outcome'] == 'dispatched' and not button['before']['dialog']
    assert close['before']['tick'] >= after['tick'] and button['before']['revision'] > close['before']['revision']
    assert not any(e['name'] == 'clickDialogOption' and e.get('option') in HELP for e in events)
    accepted, = verify_journal(events, 1, initial, strict=True)
    read, = [e for e in events if e['name'] == 'quest-journal-read' and e['outcome'] == 'complete']
    assert not accepted['state']['dialog'] and 'ice gloves' in accepted['objectives'].lower()
    selected = [e.get('option') for e in events[:events.index(accepted)] if e['name'] == 'clickDialogOption']
    assert not selected, 'A dialogue choice was attempted before journal verification'
    if case['steps'] == ['ice-kit', 'rockslide']:
        assert events.index(delay) < events.index(close) < events.index(button) < events.index(read) < events.index(accepted)
        assert button['before']['tick'] < accepted['tick'] <= single(events, 'heroes-ice-kit-ready')['tick']
        return dict(**setup, delayed=delay, closedAt=close['before']['tick'], journalClick=button['before']['tick'],
                    journal=read['status'], journalVerified=accepted['tick'], optionsSelected=selected)
    stock = single(events, 'heroes-ice-bank')
    assert stock['requested'] == 1580 and [(i['id'], i['count']) for i in stock['stock']] == [(1580, 1)]
    withdrawal = single(events, 'bankWithdraw')
    assert withdrawal['outcome'] == 'dispatched' and withdrawal['parameters']['amount'] == 1
    ready = single(events, 'heroes-ice-kit-ready')
    order = [events.index(e) for e in (delay, close, button, read, accepted, stock, withdrawal, ready)]
    assert order == sorted(order) and button['before']['tick'] < accepted['tick'] <= stock['tick'] <= ready['tick']
    assert ready['itemId'] == 1580 and ready['source'] == 'bank' and ready['next'] == 'entrana'
    assert withdrawal['parameters']['slot'] == stock['stock'][0]['slot']
    assert ready['lifeId'] == initial['player']['lifeId'] == live['player']['lifeId']
    assert live['questPoints'] == initial['questPoints'] and live['questJournal'] == initial['questJournal']
    assert sorted((i['id'], i['count']) for i in live['inventory']) == [(1580, 1), (2149, 1)]
    return dict(**setup, delayed=delay, closedAt=close['before']['tick'], journalClick=button['before']['tick'],
                journal=read['status'], journalVerified=accepted['tick'], requested=stock['requested'],
                handoffTick=ready['tick'], optionsSelected=selected)

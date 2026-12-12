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
    read = single(events, 'quest-journal-read')
    assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
    accepted = single(events, 'heroes-accepted')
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

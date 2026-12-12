"""Standalone R01 after a real bank withdrawal. Keep the original Lite session."""
from pathlib import Path

SCRIPT = 'control/tasks/quests/heroes-quest.ts'


def case():
    # The resumed handoff sees the gloves in the pack. The first controller saw
    # them only in the bank. The cooked eel must survive both invocations.
    return dict(id='restart-after-gloves', outcome='pass', dimensions={'gang': ['black-arm']},
                fixture=dict(group='core', pack=[2149], bank=[1580], worn=[], next='entrana',
                             source='pack', skills={}, fault='restart'),
                scenarios=['R01'], checks=['handoff-1'], reloadChecks=['saved-checkpoint'])


def exercise_restart(game, case, initial, records):
    assert case['steps'] == ['ice-kit'] and case['fixture']['fault'] == 'restart'
    assert case['scenarios'] == ['R01'] and 'supplyTarget' not in case
    lite = game.lite
    life = initial['player']['lifeId']
    env = {'RS_HEROES_STOP': 'ice-kit'}

    def check_player(s, expected):
        assert s['inGame'] and s['player']['lifeId'] == life
        assert s['player']['hp'] > 0 and not s['player']['isDead']
        assert s['questJournal']['7363'] == 'in-progress' and s['questPoints'] == 55
        assert not s['equipment'] and sorted((i['id'], i['count']) for i in s['inventory']) == expected

    def single(events, name):
        event, = [e for e in events if e['name'] == name]
        return event

    check_player(initial, [(2149, 1)])
    first = game.start_script(SCRIPT, preload=[Path(__file__).with_name('ice-restart.ts')],
                              env=dict(env, RS_HEROES_ICE_FAULT='restart'))
    code = first.wait()
    assert code == 143 and lite.poll() is None, 'Expected a planned controller-only SIGTERM'
    one = records(game.directory / 'task.log')
    cut = single(one, 'heroes-ice-restart')
    assert cut['signal'] == 'SIGTERM' and cut['interruptedAt'] == 'gloves-received'
    assert cut['dispatched'] and cut['itemId'] == 1580 and cut['amount'] == 1
    before, after = cut['before'], cut['after']
    for frame in (before, after):
        assert frame['lifeId'] == life and frame['player']['hp'] > 0
        assert frame['journal'] == 'in-progress' and frame['questPoints'] == 55
        assert frame['bankOpen'] and not frame['worn']
    assert before['banked'] == 1 and before['carried'] == 0 and after['carried'] == 1
    assert after['tick'] >= before['tick'] and after['revision'] > before['revision']
    assert not any(e['name'] in ('heroes-ice-kit-ready', 'heroes-ice-kit-route') for e in one)
    assert not any(e['kind'] == 'action' for e in one[one.index(cut)+1:])
    stock = single(one, 'heroes-ice-bank')
    assert stock['requested'] == 1580 and stock['tick'] <= before['tick']
    assert [(i['id'], i['count']) for i in stock['stock']] == [(1580, 1)]
    sent = single(one, 'bankWithdraw')
    assert sent['outcome'] == 'dispatched' and sent['parameters'] == dict(slot=cut['slot'], amount=1)
    assert one.index(stock) < one.index(sent) < one.index(cut)

    # Let the independent gateway observation include the bank-side update too.
    committed = game.wait_for_state(lambda s: s['tick'] >= after['tick'] and s['bank']['isOpen']
                                    and any(i['id'] == 1580 and i['count'] == 1 for i in s['inventory'])
                                    and not any(i['id'] == 1580 for i in s['bank']['items']))
    expected = [(1580, 1), (2149, 1)]
    check_player(committed, expected)
    resumed = game.start_script(SCRIPT, log='resume.log', env=env)
    assert resumed.wait() == 0 and game.lite is lite and lite.poll() is None, 'Resume failed, inspect resume.log'
    assert len(game.scripts) == 2
    two = records(game.directory / 'resume.log')
    assert not any(e['name'] in ('heroes-ice-restart', 'heroes-ice-bank', 'bankWithdraw', 'bankDeposit') for e in two)
    for run in (one, two):
        decision = single(run, 'heroes-preflight-result')
        assert decision['step'] == 'resume' and decision['journal'] == 'in-progress' and decision['questPoints'] == 55
        read = single(run, 'quest-journal-read')
        assert read['component'] == 7363 and read['status'] == 'in-progress' and read['outcome'] == 'complete'
        accepted = single(run, 'heroes-accepted')
        assert accepted['lifeId'] == life and accepted['journal'] == 'in-progress'
        assert 'ice gloves' in accepted['objectives'].lower() and accepted['state']['questPoints'] == 55
        assert run.index(decision) < run.index(read) < run.index(accepted)
    resume = single(two, 'heroes-preflight-result')
    assert resume['tick'] > after['tick']
    assert sorted((i['id'], i['count']) for i in resume['state']['inventory']) == expected
    ready = single(two, 'heroes-ice-kit-ready')
    assert ready['next'] == 'entrana' and ready['source'] == 'pack' and ready['itemId'] == 1580
    assert ready['tick'] > resume['tick'] and ready['lifeId'] == life
    check_player(game.state(), expected)
    events = one + two
    assert not any(e['name'] in ('heroes-death', 'heroes-respawn', 'bankDeposit') for e in events)
    planned = dict(exit=code, interruption=cut, resumeTick=resume['tick'])
    proof = dict(interruption=cut, exit=code, lifeId=life, committedTick=committed['tick'],
                 bankedAfter=sum(i['count'] for i in committed['bank']['items'] if i['id'] == 1580),
                 withdrawals=sum(e['name'] == 'bankWithdraw' for e in events),
                 resumeTick=resume['tick'], journal=resume['journal'], questPoints=resume['questPoints'],
                 handoffTick=ready['tick'], source=ready['source'])
    return events, {'1': planned}, {'R01': proof}

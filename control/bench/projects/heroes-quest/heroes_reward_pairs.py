"""Prove both the candlestick exchange and final guild payment in one invocation."""
from collections import Counter
import json
import secrets

import heroes_reward as reward
from ice_bench import SCRIPT, records
from ice_death import items
from ice_dialog import single, verify_journal
from reward_pairs import STEPS, seed
from suite import require


LEADER = {
    'straven': (644, 'killed Grip and got the Treasure Room key for them', "I gave Straven Scarface Pete's candlestick"),
    'katrine': (642, 'With the help of a Phoenix Gang member who killed Grip', "I gave Scarface Pete's candlestick to Katrine"),
}


def create_game(case, *args):
    seed(case)
    game = reward.RewardGame(*args)
    game.case = case
    return game


def opening(case, initial):
    cfg = seed(case)
    state = reward.snapshot(initial, completed=False)
    require(state['tile'] == case['fixture']['start'] and reward.bag(cfg) == reward.bag(initial) and
            items(cfg['equipment']) == items(initial['equipment']), 'Wrong leader position or starting kit')
    require(reward.bag(initial)[1577] == 1 and not reward.bag(initial)[1579], 'Expected one candle and no armband')


def native(case, initial, live, trace):
    first, last = trace[0], trace[-1]
    rate = first['rate']
    source = case['fixture']['stage']
    stage = reward.STAGES[case['values']['gang']]
    require(source + 1 == stage and first['stage'] == source and last['stage'] == 15 and
            type(rate) is int and rate > 0 and not first['bank'], 'Incorrect native branch or starting stock')
    for row, actual in ((first, initial), (last, live)):
        require(reward.bag(row) == reward.bag(actual) and items(row['equipment']) == items(actual['equipment']) and
                [x // 10 for x in row['xp']] == reward.xp(actual), 'Native and client observations disagree')
    changes = list(zip(trace, trace[1:]))
    require(all(a['tick'] <= b['tick'] for a,b in changes) and
            all(r['rate'] == rate and r['qp'] == 55 + int(r['stage'] == 15) and not r['bank'] for r in trace),
            'Wrong engine order, bank, XP rate or quest points')
    transitions = [(a,b) for a,b in changes if a['stage'] != b['stage']]
    require([(a['stage'],b['stage']) for a,b in transitions] == [(source, stage), (stage, 15)],
            'Expected precisely one earned armband before precisely one reward')
    (start, earned), (before, credit) = transitions
    require(start['event'] == earned['event'] == 'state' and start['life'] == earned['life'] == 1 and
            reward.bag(initial) == reward.bag(start) and
            reward.bag(start) + Counter({1579:1}) == reward.bag(earned) + Counter({1577:1}) and
            start['equipment'] == earned['equipment'] and all(reward.bag(earned)[i] == 1 for i in reward.ITEMS),
            'The leader must take exactly one candlestick and issue one armband')
    payment, = [(a,b) for a,b in changes if b['event'] == 'state' and
                reward.bag(a) == reward.bag(b) + reward.REQUIRED and a['equipment'] == b['equipment']]
    prior, paid = payment
    require(prior['stage'] == stage and reward.bag(prior) == reward.bag(earned) and
            earned['tick'] <= paid['tick'] <= credit['tick'] and paid['life'] == credit['life'] == 1 and
            paid['level'] == 0 and max(abs(paid['x']-2904), abs(paid['z']-3510)) <= 10,
            'Expected payment to Achietties after the leader exchange')
    expected = [min(2_000_000_000, x + n*rate) for x,n in zip(before['xp'], reward.XP, strict=True)]
    require(all(r['xp'] == (expected if r['stage'] == 15 else first['xp']) for r in trace),
            'Unexpected XP before the reward or a second XP award')
    return dict(stage=stage, earned=earned, before=prior, paid=paid, credit=credit, rate=rate)


def leader(case, initial, events, native_row, partner):
    step = case['steps'][0]
    npc, prior_text, earned_text = LEADER[step]
    stage = native_row['stage']
    life = initial['player']['lifeId']
    row = single(events, 'heroes-' + step + '-ready')
    span = events[:events.index(row)+1]
    accepted, = verify_journal(span, 1, initial)
    state = row['state']
    require(row['kind'] == 'milestone' and row['next'] == 'reward' and row['source'] == 'exchange' and
            row['partner'] == partner and row['stage'] == stage and row['armband'] == 1 and row['candles'] == 0 and
            row['lifeId'] == accepted['lifeId'] == life and state['tick'] == row['tick'] and
            state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress' and
            not state['dialog'] and state['modal'] == -1 and reward.bag(state) == reward.bag(native_row) and
            items(state['equipment']) == items(native_row['equipment']), 'Missing observed armband handoff')
    pages = reward.named(span, 'heroes-gang-journal')
    require(len(pages) >= 2 and pages[0]['stage'] == stage-1 and pages[-1]['stage'] == stage and
            prior_text in pages[0]['page'] and earned_text in pages[-1]['page'] and
            all(e['lifeId'] == life for e in pages), 'Missing before and after leader journals')
    packets = [a for a in reward.actions(span, 'talkToNpc') if (a.get('target') or {}).get('id') == npc]
    require(packets and accepted['tick'] <= pages[0]['tick'] <= packets[0]['before']['tick'] <=
            pages[-1]['tick'] <= row['tick'] and reward.actions(span,'clickDialogOption'),
            'Missing leader conversation between journal observations')
    entered = single(events, 'heroes-reward')
    require(events.index(entered) > events.index(row) and entered['tick'] >= row['tick'] and
            entered['lifeId'] == life and reward.bag(entered['state']) == reward.bag(state),
            'Leader exchange did not reach the reward step')
    return dict(stage=stage, tick=row['tick'], next=row['next'], lifeId=life, before=pages[0]['stage'],
                npc=npc, sent=packets[0]['before']['tick'], position=reward.tile(state), engine=native_row)


def verify(case, initial, live, events, trace, code, partner):
    require(code == 0 and not reward.named(events,'heroes-exit'), 'Controller failed. Inspect task.log')
    opening(case, initial)
    reward.snapshot(live)
    proof = native(case, initial, live, trace)
    first = leader(case, initial, events, proof['earned'], partner)
    reward.exchange(case, initial, live, events, trace, proof)
    mode = case['fixture'].get('fault')
    if mode == 'after':
        marker, = [e for e in reward.named(events, 'heroes-preflight-result') if e['step'] == 'complete']
        done = reward.rerun(events[events.index(marker):], live)
        require(not reward.named(events, 'heroes-reward-ready'), 'Second claim after interruption')
    else:
        require(not reward.named(events, 'heroes-death') and not reward.named(events, 'heroes-respawn'),
                'Unexpected death during handoff')
        done = single(events, 'heroes-reward-ready')
        reward.final_event(done, live)
        require(done['lifeId'] == first['lifeId'] and done['source'] == 'claim' and
                done['pointsBefore'] == 55 and done['delta'] == 1 and done['before'] == [1]*3 and
                done['counts'] == [0]*3 and done['closedScroll'] and
                any(e['state']['modal'] == 297 for e in reward.named(events,'heroes-reward-close')) and
                not reward.actions(events[events.index(done)+1:]), 'Missing one reward or scroll closure')
    require(first['tick'] <= proof['request']['tick'] < done['tick'], 'Payment must follow the leader handoff')
    proof['finished'] = done
    # The approach begins on the tile reached after following the leader.
    # I01 consumes a candle here rather than an already-carried armband.
    probe = dict(case, scenarios=[s for s in case['scenarios'] if s != 'I01'],
                 fixture=dict(case['fixture'], start=first['position']))
    faults = reward.faults(probe, initial, live, events, trace, proof)
    if 'I01' in case['scenarios']:
        slots = case['fixture']['slots']
        require(len(initial['inventory']) == 28 - slots and
                reward.bag(initial) == reward.bag(live) + Counter({1577:1, 1583:1, 2149:1}),
                'Wrong slot boundary or extra inventory loss')
        faults['I01'] = dict(free=slots, retained=reward.bag(live), armbandTick=first['tick'])
    return dict(outcome='pass', checks={'handoff-1':first, 'handoff-2':proof}, faults=faults,
                handoffs=[dict(step=step, tick=tick, evidence=receipt) for step, tick, receipt in
                          zip(case['steps'], (first['tick'], done['tick']), (first, proof), strict=True)])


def exercise(game, case, initial):
    opening(case, initial)
    mode = case['fixture'].get('fault')
    preloads = [reward.HERE/'stale.ts'] if mode == 'stale' else []
    if mode:
        preloads.append(reward.HERE/'reward-faults.ts')
    partner = 'hp' + game.account[2:]
    env = dict(reward.environment(game), RS_ACTIVITY_HEROES_PARTNER=partner, RS_ACTIVITY_HEROES_RUN=secrets.token_hex(16))
    lite = game.lite
    code = game.start_script(SCRIPT, env=env, preload=preloads).wait()
    require(lite is game.lite and lite.poll() is None and len(game.scripts) == 1,
            'Both handoffs require one invocation and one attached client')
    prefix = '[heroes-reward] '
    with (game.directory/'engine.log').open() as stream:
        trace = [json.loads(line[len(prefix):]) for line in stream if line.startswith(prefix)]
    return verify(case, initial, game.state(), records(game.directory/'task.log'), trace, code, partner)


def reload(game, case, live, reloaded):
    return reward.reload(game, case, live, reloaded)

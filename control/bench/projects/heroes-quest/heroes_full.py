"""Two uninterrupted Heroes' Quest runs, followed by independent J15 logins."""
import json
import secrets
import time

from full_cases import GUILD, OTHER, seed
from gang_cases import PEER
import heroes_partner as pair
import heroes_reward as reward
from ice_bench import SCRIPT, inventory
from ice_dialog import single
from local_game import digest
from suite import require, write



RATE = 25  # WorldConfig.ts default. Pin the disposable engine to this award rate.
COMMON = ('ice-kit', 'rockslide', 'ice-lair', 'ice-gloves', 'entrana', 'fire-feather', 'sarim-return',
          'eel-kit', 'eel-oil', 'eel-rod', 'eel-entry', 'eel-jail', 'eel-key', 'eel-gate', 'eel-fish', 'eel-cook')
# Each branch names the actual journal expected *after* the corresponding handoff.
BRANCH = {
    'phoenix': dict(zip(('phoenix', 'phoenix-outbound', 'alfonse', 'charlie', 'side-key', 'side-room',
                         'grip', 'receive-candle', 'phoenix-return', 'straven'),
                        (2, 2, 3, 4, 4, 4, 5, 5, 5, 6), strict=True)),
    'black-arm': dict(zip(('black-arm', 'disguise', 'black-arm-outbound', 'grubor', 'papers', 'garv',
                           'present-papers', 'misc-key', 'give-key', 'cupboard', 'keyring', 'treasure',
                           'chest', 'share-candle', 'black-arm-return', 'katrine'),
                          (7, 7, 7, 8, 9, 10, 11, 11, 11, 11, 11, 11, 12, 12, 12, 13), strict=True)),
}


class FullGame(pair.PartnerGame):
    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log':
            env = dict(env, NODE_XPRATE=str(RATE), COMBAT_AUDIT_MESSAGES='1')
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    game = FullGame(*args)
    game.case = case
    game.peer_config = seed(case, peer=True)
    return game


def start(client, cfg, state):
    p = state['player']
    require(state['inGame'] and not p['isDead'] and p['hp'] > 0 and p['name'].casefold() == client.account,
            'Unexpected starting account')
    require([p[k] for k in ('worldX', 'worldZ', 'level')] == GUILD and state['questPoints'] == 55 and
            state['questJournal']['7363'] == 'not-started' and
            all(state['questJournal'][str(i)] == 'complete' for i in (7345, 7367, 7368, 7383)),
            'Expected eligible Heroes’ Quest J0 at the guild')
    require(inventory(state['inventory']) == inventory(cfg['inventory']) and not state['equipment'],
            'Starting kit differs from the disposable save')
    initial = client.directory / 'initial.sav'
    # save-generator.ts creates a dense v6 profile and two packed containers.
    # Compare all of their slots before launch, including the bank hidden from Lite.
    from zlib import crc32
    data = initial.read_bytes()
    require(crc32(data[:-4]) == int.from_bytes(data[-4:], 'big'), 'Corrupt Heroes profile')
    offset = 28 + 21 * 5
    size = int.from_bytes(data[offset:offset + 2], 'big')
    require(data[:4] == b'\x20\x04\x00\x06' and size > 188 and len(data) >= offset + 2 + size * 4,
            'Expected an untouched generated v6 profile')
    for index in (145, 146, 188):
        at = offset + 2 + index * 4
        require(int.from_bytes(data[at:at + 4], 'big') == cfg['varps'].get(index, 0),
                'Wrong gang or previous Heroes progress on disk')
    expected = bytearray([2])
    for kind, slots, key in ((93, 28, 'inventory'), (95, 496, 'bank')):
        expected += kind.to_bytes(2, 'big') + slots.to_bytes(2, 'big')
        for row in cfg[key]:
            expected += (row['id'] + 1).to_bytes(2, 'big')
            n = row['count']
            expected += bytes([n]) if n < 255 else b'\xff' + n.to_bytes(4, 'big')
        expected += bytes(2 * (slots - len(cfg[key])))
    # No AFK zones, followed by last zone, chat modes, login time and CRC.
    require(data[offset + 2 + size * 4:-16] == expected, 'Unexpected starting backpack, worn gear or bank on disk')
    return digest(initial)


def play(game):
    """Stagger the mountain approaches. Both clients remain in one world throughout."""
    run = secrets.token_hex(16)
    peer = game.peer

    def launch(client, other):
        return client.start_script(SCRIPT, env=dict(RS_ACTIVITY_HEROES_PARTNER=other.account,
                                                     RS_ACTIVITY_HEROES_RUN=run, RS_HEROES_STOP=''))

    def attached():
        require(all(p.poll() is None for p in (game.lite, peer.lite, game.checkpoint_engine)),
                'One client or the shared engine stopped during the quest')

    # A clean pair should not contend for the same Ice Queen. The second
    # client starts on an observed drop pickup, never on a wall-clock timer.
    first = launch(game, peer)
    while True:
        attached()
        require(first.poll() is None, 'Primary stopped before the first Ice Queen pickup')
        state = game.state()
        if state and state.get('inGame') and inventory(state['inventory'] + state['equipment'])[1580] == 1:
            break
        time.sleep(0.2)
    second = launch(peer, game)
    while first.poll() is None or second.poll() is None:
        attached()
        require(all(p.poll() in (None, 0) for p in (first, second)), 'Quest controller failed. Inspect both task logs.')
        time.sleep(0.2)
    attached()
    require(first.returncode == second.returncode == 0 and len(peer.scripts) == len(game.scripts) == 1,
            'Expected one successful full invocation per account')
    return state['tick']


def audit(path):
    """Keep relevant facts from long runs without retaining every walking frame."""
    prefix = '[rs-activity-audit] '
    with path.open() as stream:
        for line in stream:
            if not line.startswith(prefix):
                continue
            e = json.loads(line[len(prefix):])
            if e['name'].startswith('heroes-') or e.get('kind') == 'action' and e.get('outcome') == 'dispatched':
                yield e


def trade(events, step, partner, life):
    """Verify one transfer within the continuous account log, including both SDK accepts."""
    stage, role, item, before, after, successor, position = pair.STEPS[step]
    give = role == 'black-arm'
    ready = single(events, 'heroes-' + step + '-ready')
    balance = single(events, 'heroes-trade-balance')
    requests = reward.named(events, 'heroes-trade-request')
    accepts = reward.named(events, 'heroes-trade-accept')
    offers = reward.named(events, 'heroes-trade-offer')
    require(all(e['step'] == step and e['partner'] == partner and e['itemId'] == item and e['lifeId'] == life
                for e in [*requests, *offers, *accepts, balance]) and any(e['success'] for e in requests),
            'Wrong partner, life, or requested item')
    require(not reward.named(events, 'heroes-trade-decline'), 'Interrupted trade in clean run')
    screens = []
    for e in accepts:
        gift, payment = (e['myOffer'], e['theirOffer']) if give else (e['theirOffer'], e['myOffer'])
        require(not payment and len(gift) == 1 and gift[0]['id'] == item and gift[0]['count'] == 1,
                'Trade was not the exact one-item gift')
        if e['success'] and e['screen'] not in screens:
            screens.append(e['screen'])
    clicks = [e['parameters']['componentId'] for e in reward.actions(events, 'clickComponent')
              if e['parameters'].get('componentId') in (3420, 3546)]
    require(screens == ['offer', 'confirm'] and sorted(clicks) == clicks and set(clicks) == {3420, 3546},
            'Missing one of the two trade confirmations')
    dispatch = [e for e in reward.actions(events, 'clickComponentWithOption') if e['parameters'].get('componentId') == 3322]
    require(len(dispatch) == len(offers) == int(give), 'Only Black Arm may offer one item')
    if give:
        call, = dispatch
        row, = offers
        require(row['success'] and row['count'] == 1 and call['parameters']['slot'] == row['slot'] and
                call['parameters']['optionIndex'] == 1 and call['item']['id'] == item, 'Wrong offered slot or item')
    link = reward.named(events, 'heroes-partner-verified')
    field = 'key' if item == 1586 else 'candles'
    require(len(link) >= 2 and all(e['signal'] == step and e['peer'] == PEER[step] and e['partner'] == partner
                                   for e in link), 'Missing named peer reconciliation')
    for e, i in ((link[0], 3), (link[-1], 4)):
        require(e['local'][field] == pair.STEPS[step][i] and e['remote'][field] == pair.STEPS[PEER[step]][i],
                'The two clients disagree about stock')
    pages = reward.named(events, 'heroes-gang-journal')
    require(len(pages) >= 2 and all(e['stage'] == stage for e in pages) and
            pages[0]['tick'] <= requests[0]['tick'] <= accepts[0]['tick'] <= accepts[-1]['tick'] <=
            balance['tick'] <= pages[-1]['tick'] <= ready['tick'], 'Wrong journal or trade order')
    require((balance['before'], balance['after']) == (before, after) and
            [reward.bag(e['state'])[item] for e in (pages[0], balance, ready)] == [before, after, after],
            'Missing physical trade delta')
    require(ready['partner'] == partner and ready['source'] == 'partner' and ready['itemId'] == item and
            ready['count'] == after and ready['next'] == successor and ready['lifeId'] == life and
            ready['balances'] == dict(mine=after, theirs=pair.STEPS[PEER[step]][4]) and
            reward.tile(ready['state']) == position, 'Wrong trade handoff')
    return dict(itemId=item, partnerRole=OTHER[role], before=before, after=after, stage=stage,
                screens=screens, confirmed=accepts[-1]['tick'], tick=ready['tick'])


def claim(events, role, life, live):
    """Baseline XP at the final conversation, after combat, fishing and cooking."""
    rows = events[events.index(single(events, 'heroes-reward')):]
    request = single(rows, 'heroes-reward-talk')
    done = single(rows, 'heroes-reward-ready')
    stage = reward.STAGES[role]
    before = request['state']
    require(request['stage'] == stage and request['lifeId'] == life == done['lifeId'] and
            reward.tile(before)[2] == 0 and max(abs(a-b) for a, b in zip(reward.tile(before), GUILD)) <= 10 and
            before['questPoints'] == 55 and dict(before['journal'])['7363'] == 'in-progress',
            'Wrong guild, gang or pre-claim account')
    require(all(e['source'] == 'held' for e in reward.named(rows, 'heroes-reward-item')),
            'Missing an earned item at the guild')
    # This path requires held objectives. The exchange helper verifies the
    # submitted SDK request, the journal and all three carried item counts.
    proof = dict(stage=stage, before=before)
    reward.exchange(dict(fixture={}), None, live, rows, [], proof)
    final = reward.final_event(done, live)
    reward.snapshot(live)
    require(done['source'] == 'claim' and done['pointsBefore'] == 55 and done['delta'] == 1 and
            done['before'] == [1, 1, 1] and done['counts'] == [0, 0, 0] and
            reward.bag(before) == reward.bag(final) + reward.REQUIRED and before['equipment'] == final['equipment'],
            'The reward must consume just the three objectives and award one point')
    require(done['closedScroll'] and any(e['state']['modal'] == 297 for e in reward.named(rows, 'heroes-reward-close'))
            and not reward.actions(rows[rows.index(done)+1:]), 'Missing scroll closure or extra actions after completion')
    expected = [min(200_000_000, value + award * RATE // 10)
                for value, award in zip(reward.xp(before), reward.XP, strict=True)]
    require(reward.xp(live) == expected, 'Incorrect or duplicate Heroes’ Quest XP award')
    return dict(stage=stage, tick=done['tick'], submitted=request['tick'], paid=list(reward.ITEMS),
                questPoints=done['questPoints'], xpBefore=reward.xp(before), xpAfter=expected,
                rate=RATE, closedScroll=done['closedScroll'], tile=reward.tile(final))


def pickup(events, boss, npc_id, loot, item, life):
    receipt = single(events, 'heroes-' + loot + '-received')
    defeat = next(e for e in reversed(events[:events.index(receipt)]) if e['name'] == 'heroes-' + boss + '-defeat')
    require(defeat['npcId'] == npc_id and defeat['damage'] > 0 and
            defeat['evidence'] in ('server_credit', 'zero_hitpoints') and defeat['lifeId'] == receipt['lifeId'] == life and
            all(defeat[k] == receipt[k] for k in ('index', 'x', 'z')) and
            defeat['attackTick'] <= defeat['killTick'] <= receipt['tick'] and receipt['itemId'] == item and
            (receipt['before'], receipt['after']) == (0, 1) and reward.bag(receipt['state'])[item] == 1,
            'Missing credited defeat and pickup of ' + loot)
    return dict(itemId=item, npcId=npc_id, index=receipt['index'], defeat=defeat['killTick'],
                received=receipt['tick'], tile=[receipt['x'], receipt['z'], 0])


def route(events, role, partner, life):
    """Follow the earned edge sequence. Never infer earlier milestones from J15."""
    path = (*COMMON, *BRANCH[role], 'reward')
    decisions = reward.named(events, 'heroes-gang-route')
    require([e['step'] for e in decisions] == list(BRANCH[role]), 'Wrong gang branch or missing stage')
    steps, trades = {}, {}
    prior = single(events, 'heroes-accepted')
    for step, successor in zip(path, path[1:]):
        if step.endswith(('-outbound', '-return')) and step != 'sarim-return':
            row, = [e for e in reward.named(events, 'heroes-gang-travel-ready') if e['step'] == step]
            require(row['cost'] == 30 and row['route'] in ('brimhaven', 'karamja'), 'Expected a paid ferry')
        else:
            name = 'sarim' if step == 'sarim-return' else step
            row = single(events, 'heroes-' + name + '-ready')
        state = row['state']
        require(row['next'] == successor and row['lifeId'] == life and state['tick'] == row['tick'] >= prior['tick']
                and state['questPoints'] == 55 and dict(state['journal'])['7363'] == 'in-progress'
                and events.index(row) > events.index(prior), 'Wrong handoff for ' + step)
        if step in PEER:
            begin, = [e for e in decisions if e['step'] == step]
            trades[step] = trade(events[events.index(begin):events.index(row)+1], step, partner, life)
        elif step in BRANCH[role]:
            require(row['stage'] == BRANCH[role][step], 'Unexpected journal stage at ' + step)
        steps[step] = row
        prior = row
    require(prior['source'] == 'exchange' and prior['armband'] == 1 and prior['candles'] == 0 and
            all(reward.bag(prior['state'])[i] == 1 for i in reward.ITEMS), 'Missing leader exchange')
    require(steps['rockslide']['source'] == 'mine' and
            reward.tile(steps['entrana']['state']) == [2834, 3335, 0] and
            single(events, 'heroes-entrana-kit-ready')['wornSlot'] == 9 and
            any(i['id'] == 1580 for i in steps['entrana']['state']['equipment']) and
            reward.tile(steps['sarim-return']['state']) == [3048, 3234, 0], 'Missing mine or voyage')
    for step, item in (('fire-feather', 1583), ('eel-kit', 1581), ('eel-oil', 1582), ('eel-rod', 1585),
                       ('eel-key', 1590), ('eel-fish', 2148), ('eel-cook', 2149)):
        row = steps[step]
        require(row['itemId'] == item and row['count'] == reward.bag(row['state'])[item] == 1,
                'Missing earned item at ' + step)
    require(steps['eel-fish']['spent'] == 1 and steps['eel-fish']['source'] == 'taverley' and
            steps['eel-cook']['consumed'] == 1 and not reward.bag(steps['eel-cook']['state'])[2148],
            'Missing catch and cook deltas')
    return dict(handoffs={k: dict(tick=v['tick'], next=v['next'], tile=reward.tile(v['state']),
                                  stage=BRANCH[role].get(k, 1)) for k, v in steps.items()}, trades=trades,
                gloves=pickup(events, 'ice-queen', 795, 'ice-gloves', 1580, life),
                feather=pickup(events, 'fire-bird', 139, 'fire-feather', 1583, life))


def verify(account, partner, role, initial, live, events):
    p = live['player']
    life = p['lifeId']
    require(p['name'].casefold() == account != partner and life == initial['player']['lifeId'] and
            not live.get('trade', {}).get('isOpen') and not any(reward.named(events, name)
                for name in ('heroes-death', 'heroes-exit', 'heroes-rerun', 'heroes-respawn')),
            'Unexpected client, life or interruption')
    entered = single(events, 'heroes-preflight-result')
    accepted = single(events, 'heroes-accepted')
    require(entered['step'] == 'eligible' and entered['journal'] == 'not-started' and entered['questPoints'] == 55 and
            initial['tick'] <= entered['tick'] < accepted['tick'] and accepted['lifeId'] == life and
            accepted['journal'] == dict(accepted['state']['journal'])['7363'] == 'in-progress' and
            accepted['state']['questPoints'] == 55 and
            all(s in accepted['objectives'].lower() for s in
                ('entranan firebird feather', 'cooked lava eel', "master thief's armband")),
            'Missing J0 to J1 and three objectives')
    result = route(events, role, partner, life)
    award = claim(events, role, life, live)
    require(result['handoffs'][next(reversed(BRANCH[role]))]['tick'] <= award['submitted'] < award['tick'],
            'Claim must follow the leader exchange')
    result.update(account=account, partner=partner, role=role, lifeId=life, accepted=accepted['tick'], award=award)
    if role == 'phoenix':
        result['grip'] = single(events, 'heroes-grip-defeat')
    else:
        key = single(events, 'heroes-keyring-received')
        loot = single(events, 'heroes-chest-received')
        lure = reward.named(events, 'heroes-grip-lured')[-1]
        require(lure['npcId'] == 792 and lure['tick'] <= key['scanTick'] <= key['tick'] < loot['tick'] and
                (key['itemId'], key['before'], key['after']) == (1588, 0, 1) and
                (loot['itemId'], loot['before'], loot['after']) == (1577, 0, 2) and
                reward.bag(key['state'])[1588] == 1 and reward.bag(loot['state'])[1577] == 2,
                'Missing actual keyring and two candlesticks')
        result['grip'] = dict(lure=lure['index'], index=key['index'], x=key['x'], z=key['z'],
                              received=key['tick'], chest=loot['tick'])
    return result


def reconcile(phoenix, black):
    require(phoenix['role'] == 'phoenix' and black['role'] == 'black-arm' and
            phoenix['account'] == black['partner'] and black['account'] == phoenix['partner'] and
            phoenix['account'] != black['account'], 'Expected complementary named partners')
    kill, drop = phoenix['grip'], black['grip']
    require(kill['index'] == drop['lure'] == drop['index'] and kill['itemId'] == 1588 and
            [kill['x'], kill['z']] == [drop['x'], drop['z']] and kill['damage'] > 0 and
            kill['spent'] > 0 and kill['hitTick'] <= kill['defeat'] and kill['lifeId'] == phoenix['lifeId'],
            'Phoenix credit does not match Black Arm’s lure and keyring')
    proof = {}
    for step in ('side-key', 'receive-candle'):
        a, b = phoenix['trades'][step], black['trades'][PEER[step]]
        require(a['itemId'] == b['itemId'] and a['after'] - a['before'] == b['before'] - b['after'] == 1,
                'Trade does not conserve the quest item')
        proof[step] = dict(phoenix=a, blackArm=b)
    return proof


def exercise(game, case, initial):
    from heroes_grip import verify_fight

    peer = game.peer
    role = case['values']['gang']
    clients = [(game, peer, role, initial, seed(case)), (peer, game, OTHER[role], game.peer_initial, game.peer_config)]
    first = {gang: start(client, cfg, state) for client, _, gang, state, cfg in clients}
    second_start = play(game)
    reports, live, events = {}, {}, {}
    for client, other, gang, state, _ in clients:
        live[gang] = client.state()
        require(live[gang] and live[gang].get('inGame'), 'Client left before recording the earned reward')
        write(client.directory / 'earned.json', pair.snapshot(live[gang]))
        events[gang] = list(audit(client.directory / 'task.log'))
        result = verify(client.account, other.account, gang, state, live[gang], events[gang])
        result.update(initialSha256=first[gang], exit=client.scripts[0][1].returncode)
        reports[gang] = result
        write(client.directory / 'completion.json', result)
    trades = reconcile(reports['phoenix'], reports['black-arm'])
    def span(gang, first, last):
        """Exclude earlier solo fights from the shared Grip encounter."""
        rows = events[gang]
        start = rows.index(single(rows, 'heroes-' + first + '-ready'))
        end = rows.index(single(rows, 'heroes-' + last + '-ready'))
        require(start < end, 'Missing encounter boundaries')
        return rows[start+1:end+1]

    fight = verify_fight(span('black-arm', 'give-key', 'keyring'), span('phoenix', 'side-room', 'grip'),
                         reports['black-arm']['account'], reports['phoenix']['account'])
    scene = dict(casts=len(fight['casts']), runesPerType=fight['defeat']['spent'],
                 cupboard=fight['lure']['cupboard'], pickupScan=fight['pickup']['scanTick'])
    earned = {}
    for client, _, gang, _, _ in clients:
        proof = reward.earned_rerun(client, live[gang])
        earned[gang] = dict(checkpoint=proof['checkpoint'], sha256=proof['sha256'], tick=proof['ready']['tick'],
                            exit=client.scripts[-1][1].returncode)
        require(len([p for path, p, _ in client.scripts if path == (client.candidate / SCRIPT).resolve()]) == 2,
                'Expected only completion and separate rerun per account')
    game.peer_live = peer.state()
    write(peer.directory / 'final.json', pair.snapshot(game.peer_live))
    game.earned = earned
    # Publish both routes without the disposable login names. The exporter removes
    # entire fields containing "account", including a nested map keyed by role.
    roles = {gang: {k: v for k, v in report.items() if k not in ('account', 'partner')}
             for gang, report in reports.items()}
    evidence = dict(primary=role, peerAfterGlovesTick=second_start, roles=roles, encounter=scene)
    checks = {'handoff-1': evidence, 'both-trades': trades, 'earned-reruns': earned,
              'both-rewards': {gang: report['award'] for gang, report in reports.items()}}
    faults = {'Q01': dict(primary=role, reruns=earned, trades=trades)} if case['scenarios'] else {}
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step='completion', tick=reports[role]['award']['tick'], evidence=evidence)])


def reload(game, case, live, reloaded):
    from zlib import crc32

    def saved_stock(path, cfg):
        # PlayerLoading.ts reads v10 sparse permanent variables, slot lists and pending returns.
        data = path.read_bytes()
        require(crc32(data[:-4]) == int.from_bytes(data[-4:], 'big') and data[:4] == b'\x20\x04\x00\x0a',
                'Expected complete Heroes checkpoint')
        offset = 28 + 21 * 5

        def read(size):
            nonlocal offset
            offset += size
            require(offset <= len(data) - 4, 'Truncated Heroes checkpoint')
            return int.from_bytes(data[offset-size:offset], 'big')

        variables = {}
        for _ in range(read(2)):
            key, byte = read(2), read(1)
            value = byte & 127
            while byte >= 128:
                byte = read(1)
                value = value * 128 + (byte & 127)
            variables[key] = value
        require(variables.get(188) == 15 and
                all(variables.get(i, 0) == cfg['varps'].get(i, 0) for i in (145, 146)),
                'Wrong gang or Heroes progress on disk')
        stock = {}
        for _ in range(read(1)):
            kind = read(2)
            require(kind not in stock, 'Duplicate saved inventory')
            stock[kind] = []
            for slot in range(read(2)):
                item = read(2) - 1
                if item >= 0:
                    count = read(1)
                    stock[kind].append((slot, item, read(4) if count == 255 else count))
        zones = read(1)
        offset += 4 * zones + 2 + 1 + 8  # AFK zones, last zone, chat modes and last login
        require(read(2) == 0, 'Unsettled recovery items after completion')
        return {key: stock.get(kind, []) for kind, key in ((93, 'inventory'), (94, 'equipment'), (95, 'bank'))}

    role = case['values']['gang']
    result = {}
    for client, gang, before, after in ((game, role, live, reloaded),
            (game.peer, OTHER[role], game.peer_live, game.peer_reloaded)):
        save = client.directory / 'checkpoint.sav'
        earned = client.directory / 'reward.sav'
        cfg = seed(case, peer=gang != role)
        proof = reward.saved_account(save, before, after)
        require(digest(earned) == game.earned[gang]['sha256'] and proof == game.earned[gang]['checkpoint']
                and all(s['player']['name'].casefold() == client.account and not s.get('trade', {}).get('isOpen')
                        for s in (before, after)), 'Rerun changed an earned save or account')
        stock = saved_stock(save, cfg)
        require(stock == saved_stock(earned, cfg) and
                all(stock[k] == proof[k] for k in ('inventory', 'equipment')),
                'Rerun changed the bank, inventory or equipment')
        result[gang] = dict(checkpointSaveSha256=digest(save), bank=stock['bank'], **proof)
    return {'saved-checkpoint': result}

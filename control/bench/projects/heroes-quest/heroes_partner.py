"""Real Heroes' Quest pair. Two normal controllers and saves share one disposable world."""
from contextlib import contextmanager
import json
import re
import secrets
import shutil
import time

import local_game as local
from suite import require, write
from gang_cases import PEER, make_gang_seed
from ice_bench import SCRIPT, inventory, records
from world import HeroesGame, saved_stage


# Stage, role, trade item, starting count, ending count, next controller step, end tile.
STEPS = {
    'side-key': (4, 'phoenix', 1586, 0, 1, 'side-room', [2793, 3188, 0]),
    'give-key': (11, 'black-arm', 1586, 1, 0, 'cupboard', [2784, 3185, 0]),
    'receive-candle': (5, 'phoenix', 1577, 0, 1, 'phoenix-return', [2785, 3185, 0]),
    'share-candle': (12, 'black-arm', 1577, 2, 1, 'black-arm-return', [2784, 3185, 0]),
}


def seed(case):
    step, = case['steps']
    f = case['fixture']
    require(f['group'] == 'gang-pair' and f['peerStep'] == PEER[step] and f['paired'] is True,
            'Expected a named partner fixture')
    require(case['values']['gang'] == STEPS[step][1] and f['itemId'] == STEPS[step][2],
            'Wrong primary account or trade item')
    require(case['outcome'] == 'pass', 'Expected successful paired handoff')
    if f.get('fault') == 'key-reply':
        from gang_cases import fixture
        require(step in ('side-key', 'give-key') and case['scenarios'] == ['C01'] and
                case['id'] == 'delayed-key-reply' and f == dict(fixture(step), fault='key-reply') and
                'supplyTarget' not in case, 'Invalid delayed key exchange')
    else:
        require(not f.get('fault') and set(case['scenarios']) <= {'Q01', 'I02'},
                'Unimplemented partner interruption')
    return make_gang_seed(case, STEPS[step][1])


def snapshot(state):
    return {key: state[key] for key in ('tick', 'inGame', 'player', 'inventory', 'equipment', 'skills',
                                        'questJournal', 'questPoints', 'dialog', 'modalInterface', 'trade') if key in state}


class PartnerGame(HeroesGame):
    @contextmanager
    def started(self, config):
        with super().started(config) as first:
            require(re.fullmatch('sp[0-9a-f]{9}', self.account), 'Expected a disposable bench account')
            directory = self.directory / 'partner'
            directory.mkdir(mode=0o700)
            peer = self.peer = local.LocalGame(self.candidate, self.engine, self.bun, directory,
                                               None, 'hp' + self.account[2:])
            peer.profile = self.profile
            peer.profile_dir = self.profile_dir
            peer.save = self.profile_dir / (peer.account + '.sav')
            peer.gateway_port = self.gateway_port
            for key in ('SERVER', 'GATEWAY_URL'):
                peer.task_env[key] = self.task_env[key]
            peer.bot_env.touch(mode=0o600, exist_ok=False)
            peer.bot_env.write_text(''.join(f'{key}={value}\n' for key, value in peer.task_env.items()))
            peer_step = self.case['fixture']['peerStep']
            if self.scope:
                peer.scope = dict(self.scope, stop=peer_step, traces=[])
            if self.peer_config is None:
                self.peer_config = make_gang_seed(self.case, STEPS[peer_step][1])
            write(directory / 'seed-config.json', self.peer_config)
            try:
                process = peer._spawn([self.bun, local.TOOLS / 'seed.ts', self.candidate, peer.save,
                                       directory / 'seed-config.json'], self.candidate, {}, 'seed.log')
                require(process.wait() == 0, 'Partner seed generation failed')
                shutil.copyfile(peer.save, directory / 'initial.sav')
                self.peer_initial = peer.attach('lite.log')
                write(directory / 'initial.json', snapshot(self.peer_initial))
                require(self.lite.poll() is None, 'Primary client left during partner login')
                yield self.wait_for_state(lambda state: state.get('inGame') and state['tick'] > first['tick'])
            finally:
                for process in reversed(peer.processes):
                    local.stop(process)

    def reload(self):
        self.peer_reloaded = self.peer.reload()
        write(self.peer.directory / 'reloaded.json', snapshot(self.peer_reloaded))
        return super().reload()


def create_game(case, *args, peer_config=None):
    class EncounterGame(PartnerGame):
        def _spawn(self, command, cwd, env, log):
            if log == 'engine.log':
                env = dict(env, COMBAT_AUDIT_MESSAGES='1')
            return super()._spawn(command, cwd, env, log)

    fight = any(key in ('cupboard', 'grip', 'keyring') for key in case['steps'])
    game = (EncounterGame if fight else PartnerGame)(*args)
    game.case = case
    game.peer_config = peer_config
    return game


def verify_state(account, step, config, state, *, initial=False):
    stage, role, item, before, after, _, end = STEPS[step]
    require(config['varps'][188] == stage and config['varps'][146 if role == 'phoenix' else 145] ==
            (10 if role == 'phoenix' else 4), 'Wrong gang or journal seed')
    require(state and state['inGame'] and state.get('player'), 'Partner client is not in game')
    p = state['player']
    require(p['name'].casefold() == account and not p['isDead'] and p['hp'] > 0, 'Unexpected trade account or death')
    require(state['questJournal']['7363'] == 'in-progress' and state['questPoints'] == 55,
            'Wrong Heroes journal or quest points')
    require(not state.get('trade', {}).get('isOpen') and not state['dialog']['isOpen'] and
            state['modalInterface'] == -1, 'Open interface at trade checkpoint')
    tile = [p[k] for k in ('worldX', 'worldZ', 'level')]
    require(tile == ([config['position'][k] for k in ('x', 'z', 'level')] if initial else end),
            'Wrong trade checkpoint tile or plane')
    pack = inventory(config['inventory'])
    pack[995] += config.get('coins', 0)
    require(pack[item] == before and not inventory(config['bank'])[item], 'Wrong initial supply')
    if not initial:
        pack[item] = after
    require(inventory(state['inventory']) == pack, 'Wrong trade balance or unrelated inventory change')
    require(inventory(state['equipment']) == inventory(config['equipment']), 'Changed worn supplies')
    return dict(account=account, stage=stage, itemId=item, count=pack[item], fare=pack[995], position=tile,
                lifeId=p['lifeId'], tick=state['tick'])


def verify_transfer(account, partner, step, config, initial, live, events):
    start = verify_state(account, step, config, initial, initial=True)
    end = verify_state(account, step, config, live)
    return verify_trade_events(account, partner, step, start, end, events)


def verify_trade_events(account, partner, step, start, end, events):
    """Use the same trade checks for a standalone run or a phase between other handoffs."""
    stage, role, item, before, after, destination, position = STEPS[step]
    require(start['lifeId'] == end['lifeId'] and start['tick'] < end['tick'], 'Not the same advancing client')
    give = role == 'black-arm'
    named = lambda name: [e for e in events if e['name'] == name]
    require(not named('heroes-death') and not named('heroes-trade-decline'), 'Unexpected clean trade interruption')
    requests = named('heroes-trade-request')
    require(any(e['success'] and type(e['index']) is int for e in requests), 'No request sent to the partner')
    accept = named('heroes-trade-accept')
    confirmed = []
    for event in accept:
        gift, payment = (event['myOffer'], event['theirOffer']) if give else (event['theirOffer'], event['myOffer'])
        require(not payment and len(gift) == 1 and gift[0]['id'] == item and gift[0]['count'] == 1,
                'Wrong item, quantity or payment')
        if event['success'] and event['screen'] not in confirmed:
            confirmed.append(event['screen'])
    require(confirmed == ['offer', 'confirm'], 'Missing two-screen confirmation')
    actions = [e for e in events if e.get('kind') == 'action' and e.get('outcome') == 'dispatched']
    clicks = [e['parameters']['componentId'] for e in actions if e['name'] == 'clickComponent' and
              e['parameters'].get('componentId') in (3420, 3546)]
    require(clicks and clicks[0] == 3420 and clicks[-1] == 3546 and clicks == sorted(clicks),
            'Missing or out-of-order SDK trade accepts')
    offers = [e for e in actions if e['name'] == 'clickComponentWithOption' and
              e['parameters'].get('componentId') == 3322]
    require(len(offers) == int(give) and len(named('heroes-trade-offer')) == int(give),
            'Only Black Arm may offer a single item')
    if give:
        offer, = named('heroes-trade-offer')
        require(offer['success'] and offer['count'] == 1 and offers[0]['parameters']['optionIndex'] == 1 and
                offers[0]['parameters']['slot'] == offer['slot'] and offers[0]['item']['id'] == item,
                'No matching Offer 1 from the exact inventory slot')
    balance, = named('heroes-trade-balance')
    require(balance['before'] == before and balance['after'] == after, 'Wrong controller delta')
    for e in [*requests, *named('heroes-trade-offer'), *accept, balance]:
        require(e['partner'] == partner and e['itemId'] == item and e['step'] == step and
                e['lifeId'] == start['lifeId'], 'Wrong account, step or life in the trade')
    verified = named('heroes-partner-verified')
    require(len(verified) >= 2 and all(e['partner'] == partner and e['signal'] == step and
                                     e['peer'] == PEER[step] for e in verified), 'Missing partner reconciliation')
    field = 'key' if item == 1586 else 'candles'
    for observation, i in ((verified[0], 3), (verified[-1], 4)):
        require(observation['local'][field] == STEPS[step][i] and
                observation['remote'][field] == STEPS[PEER[step]][i], 'Partner counts disagree')
        here, there = observation['local'], observation['remote']
        require(here.get('lifeId') == start['lifeId'] and there.get('lifeId') == verified[0]['remote'].get('lifeId')
                and type(there.get('lifeId')) is int and here.get('level') == there.get('level') == 0
                and here.get('z') == there.get('z') == 3185
                and (here.get('x'), there.get('x')) == ((2784, 2785) if give else (2785, 2784)),
                'Wrong meeting position or changed partner life')
    require(events.index(verified[0]) < events.index(requests[0]) < events.index(balance) < events.index(verified[-1])
            and start['tick'] <= verified[0]['local']['tick'] <= requests[0]['tick']
            and balance['tick'] <= verified[-1]['local']['tick'] <= end['tick']
            and verified[0]['remote']['tick'] < verified[-1]['remote']['tick'],
            'Partner reconciliation must bracket the transfer')
    ready, = named('heroes-' + step + '-ready')
    require(ready['next'] == destination and ready['source'] == 'partner' and ready['itemId'] == item and
            ready['count'] == after and ready['partner'] == partner and ready['lifeId'] == end['lifeId'] and
            ready['balances'] == dict(mine=after, theirs=STEPS[PEER[step]][4]) and
            [ready['position'][key] for key in ('x','z','level')] == position, 'Invalid partner handoff')
    require(start['tick'] <= requests[0]['tick'] <= accept[0]['tick'] <= accept[-1]['tick'] <=
            balance['tick'] <= ready['tick'] <= end['tick'], 'Trade observations out of order')
    # The journal appends earlier entries. Check the latest assignment in
    # each actual page, including when two reads have identical text.
    markers = ((13, "I gave Scarface Pete's candlestick to Katrine"),
               (12, 'With the help of a Phoenix Gang member who killed Grip'),
               (11, 'I presented myself to Grip'),
               (6, "I gave Straven Scarface Pete's candlestick"),
               (5, 'killed Grip and got the Treasure Room key for them'),
               (4, "Charlie told me about a secret door into Scarface Pete's"))
    pages = [(i, e) for i,e in enumerate(events) if e['name'] == 'heroes-gang-journal']
    first, last, done = events.index(verified[0]), events.index(verified[-1]), events.index(ready)
    require(len(pages) >= 2 and pages[0][0] < first < last < pages[-1][0] < done,
            'Missing gang journal before and after transfer')
    previous = -1
    for index, page in pages:
        post = index > last
        require(index < first or post and index < done, 'Unexpected mid-trade journal')
        start_at = max(previous, last if post else -1)
        segment = events[start_at + 1:index]
        clicks = [k for k,e in enumerate(segment) if e['name'] == 'clickComponent' and
                  e.get('kind') == 'action' and e['outcome'] == 'dispatched' and
                  e['parameters'].get('componentId') == 7363]
        reads = [k for k,e in enumerate(segment) if e['name'] == 'quest-journal-read']
        require(clicks and reads and clicks[-1] < reads[-1], 'Missing fresh journal click and read')
        click, read = segment[clicks[-1]], segment[reads[-1]]
        text = page.get('page', '')
        clean = ' '.join(re.sub(r'@[a-z0-9]{3}@', '', text.lower()).replace('|',' ').split())
        observed = next((j for j, phrase in markers if phrase.lower() in clean), None)
        low, high = ((verified[-1]['local']['tick'], ready['tick']) if post else
                     (start['tick'], verified[0]['local']['tick']))
        require(read.get('component') == 7363 and read.get('status') == 'in-progress' and
                read.get('outcome') == 'complete' and read.get('tail') == text[-400:] and
                page.get('lifeId') == start['lifeId'] and page.get('stage') == observed == stage and
                low <= click['before']['tick'] <= page['tick'] <= high, 'Invalid gang journal evidence')
        previous = index

    def candle_exit():
        """Require only the doors still ahead of Black Arm at the start of the trade."""
        x, z, plane = start['position']
        require(plane == 0, 'Wrong plane before the candle trade')
        doors = []
        if 2764 <= x <= 2773 and 3196 <= z <= 3199:
            doors.append((2621, (2764,3197), (2764,3197), (2763,3197)))
        if 2759 <= x <= 2782 and 3188 <= z <= 3199:
            doors.append((2627, (2774,3187), (2774,3188), (2774,3187)))
        crossings = [e for e in events if e['name'] == 'heroes-black-arm-crossed']
        require([e['id'] for e in crossings] == [door[0] for door in doors], 'Wrong Black Arm exit sequence')
        previous = pages[0][1]
        request = requests[0]
        proof = []
        for (door, loc, origin, destination), crossing in zip(doors, crossings):
            state = crossing['state']
            p = state['player']
            bag = inventory(state['inventory'])
            require(crossing['entering'] is False and crossing['lifeId'] == start['lifeId'] and
                    (crossing['x'],crossing['z']) == (p['x'],p['z']) == destination and p['plane'] == 0 and
                    previous['tick'] < crossing['tick'] == state['tick'] <= request['tick'] and
                    events.index(crossing) < events.index(request) and bag[1577] == 2 and bag[1588] == 1,
                    'Missing Black Arm exit landing or retained stock')
            packets = [e for e in events[events.index(previous)+1:events.index(crossing)]
                       if e['name'] == 'interactLoc' and e.get('kind') == 'action' and e.get('outcome') == 'dispatched'
                       and e['parameters'].get('locId') == door]
            require(packets, 'No SDK dispatch for the Black Arm exit')
            packet = packets[-1]
            params, before = packet['parameters'], packet['before']
            p = before['player']
            require((params['x'],params['z']) == loc and params['optionIndex'] == 1 and
                    (p['x'],p['z']) == origin and p['plane'] == 0 and
                    previous['tick'] <= before['tick'] < crossing['tick'], 'Wrong side of the Black Arm exit')
            proof.append(dict(door=door, dispatched=before['tick'], landed=crossing['tick'],
                              position=[*destination,0], candles=bag[1577], keyring=bag[1588]))
            previous = crossing
        return proof

    result = dict(account=account, partner=partner, stage=stage, itemId=item, before=before, after=after,
                  next=destination, position=position, screens=confirmed, offerCount=len(offers),
                  request=requests[0]['tick'], confirmed=accept[-1]['tick'], balanced=balance['tick'],
                  tick=ready['tick'], lifeId=end['lifeId'], fare=end['fare'])
    if step == 'share-candle':
        result['exits'] = candle_exit()
    return result


def delay_partner(game, task, step):
    """Wait for the first client's real rendezvous before launching its partner."""
    scene = game.case['fixture'].get('group') == 'grip'
    giving = step == 'give-key' and game.case['fixture'].get('fault') == 'key-reply'
    if scene:
        require(step in ('cupboard','grip') and game.case['scenarios']==['C01'], 'Unexpected Grip wait')
        signal = 'cupboard-ready' if step == 'cupboard' else 'phoenix-ready'
        position = [2775,3197,0] if step == 'cupboard' else [2780,3198,0]
        item, missing = 1588, 'ring'
    else:
        item = STEPS[step][2]
        require(giving or STEPS[step][1] == 'phoenix', 'Unexpected delayed trade')
        # J5 still owes the keyring handshake when resuming at the window.
        window = step == 'receive-candle' and game.case['fixture']['start'] == [2780,3198,0]
        signal = 'grip-defeated' if window else step
        position = [2780,3198,0] if window else [2784 if giving else 2785,3185,0]
        missing = 'key' if item == 1586 else 'candles'
    wait = None
    while True:
        require(task.poll() is None and game.lite.poll() is None and game.peer.lite.poll() is None and
                game.checkpoint_engine.poll() is None, 'Partner wait interrupted before the sender started')
        if not wait:
            prefix = '[rs-activity-audit] '
            with (game.directory / 'task.log').open() as log:
                events = (json.loads(line[len(prefix):]) for line in log if line.startswith(prefix) and line.endswith('\n'))
                wait = next((e for e in events if e['name'] == 'heroes-partner-wait'), None)
                if wait:
                    require(wait['signal'] == signal and wait['partner'] == game.peer.account and
                            [wait[k] for k in ('x', 'z', 'level')] == position and
                            wait[missing] == int(giving), 'Unexpected partner, stock or location before delayed rendezvous')
        if wait:
            state = game.state()
            if state and state['tick'] >= wait['tick'] + 4:
                p = state['player']
                require(state['inGame'] and p['name'].casefold() == game.account and
                        p['lifeId'] == wait['lifeId'] and not p['isDead'] and p['hp'] > 0 and
                        [p[k] for k in ('worldX','worldZ','level')] == position and
                        inventory(state['inventory'])[item] == int(giving) and not state.get('trade', {}).get('isOpen'),
                        'First account did not wait at Grip' if scene else
                        'Sender did not wait with the key' if giving else 'Receiver did not wait with an empty trade slot')
                if scene:
                    held = inventory(state['inventory'])
                    require(wait['key'] == held[1586] == int(step == 'grip') and held[1583] == held[2149] == 1,
                            'Grip prerequisites changed during the partner delay')
                return dict(wait=wait['tick'], released=state['tick'], itemId=item, signal=signal, position=position)
        time.sleep(0.1)


def run_pair(game, step, other, delay=False):
    """Launch both normal controllers and retain the partner's live result for the adapter."""
    peer = game.peer
    require(game.case['steps'][-1] == step and game.case['fixture']['peerStep'] == other,
            'Incorrect paired controller boundaries')
    run = secrets.token_hex(16)
    def launch(client, partner, stop):
        env = dict(RS_HEROES_STOP=stop, RS_ACTIVITY_HEROES_PARTNER=partner.account, RS_ACTIVITY_HEROES_RUN=run)
        f = game.case['fixture']
        if client is game and f.get('group') == 'gang-pair' and f.get('fault') == 'key-reply':
            from ice_bench import HERE
            env['HEROES_KEY_ACTOR'] = client.account
            return client.start_script(SCRIPT, env=env, preload=[HERE / 'key-reply.ts'])
        if f.get('group') == 'grip' and f.get('fault') and f['actor'] == stop and (client is game or stop == 'keyring'):
            from ice_bench import HERE
            env.update(HEROES_GRIP_ACTOR=client.account, HEROES_GRIP_FAULT=f['fault'])
            probes = [HERE / 'stale.ts'] if f['fault'] == 'stale' else []
            return client.start_script(SCRIPT, env=env, preload=[*probes, HERE / 'grip-faults.ts'])
        if stop == 'keyring' and game.case['fixture'].get('source') == 'retry':
            from ice_bench import HERE
            env['HEROES_RING_ACTOR'] = client.account
            return client.start_script(SCRIPT, env=env, preload=[HERE / 'keyring-expiry.ts'])
        return client.start_script(SCRIPT, env=env)
    first = launch(game, peer, step)
    delayed = delay_partner(game, first, step) if delay else None
    tasks = [first, launch(peer, game, other)]
    while any(task.poll() is None for task in tasks):
        require(game.lite.poll() is None and peer.lite.poll() is None and game.checkpoint_engine.poll() is None,
                'A partner client or the shared engine left during the exchange')
        require(all(task.poll() in (None, 0) for task in tasks), 'Partner controller failed during trade')
        time.sleep(0.1)
    require(all(task.returncode == 0 for task in tasks) and len(game.scripts) == len(peer.scripts) == 1,
            'Expected a single clean invocation per account')
    game.peer_live = peer.state()
    require(game.peer_live and game.peer_live.get('inGame'), 'Partner left before recording live state')
    write(peer.directory / 'final.json', snapshot(game.peer_live))
    game.peer_exit = tasks[1].returncode
    game.peer_calls = []
    if peer.scope:
        trace, = peer.scope['traces']
        lines = trace.read_text().splitlines()
        require(lines and lines[0] == 'ready', 'Missing partner SDK trace')
        game.peer_calls = sorted(set(lines[1:]))
    return delayed


def exercise(game, case, initial):
    step, = case['steps']
    other = PEER[step]
    peer = game.peer
    config = seed(case)
    verify_state(game.account, step, config, initial, initial=True)
    verify_state(peer.account, other, game.peer_config, game.peer_initial, initial=True)
    key_delay = case['fixture'].get('fault') == 'key-reply'
    delayed = run_pair(game, step, other, delay=key_delay or 'I02' in case['scenarios'])
    events = records(game.directory / 'task.log')
    peer_events = records(peer.directory / 'task.log')
    main = verify_transfer(game.account, peer.account, step, config, initial, game.state(), events)
    partner = verify_transfer(peer.account, game.account, other, game.peer_config, game.peer_initial,
                              game.peer_live, peer_events)
    partner.update(saveSha256=local.digest(peer.directory / 'initial.sav'), exit=game.peer_exit, sdkCalls=game.peer_calls)
    require(main['before'] + partner['before'] == main['after'] + partner['after'],
            'Trade did not conserve total stock')
    evidence = dict(primary=main, partner=partner)
    write(peer.directory / 'transfer.json', evidence)
    checks = {'handoff-1': evidence, 'both-balances': evidence}
    faults = {}
    if 'Q01' in case['scenarios']:
        require(config['position'] == dict(x=2785 if main['stage'] in (4,5) else 2784, z=3185, level=0) and
                game.peer_config['position'] == dict(x=2785 if partner['stage'] in (4,5) else 2784, z=3185, level=0),
                'Missing outside restart positions')
        faults['Q01'] = dict(primary=main['stage'], partner=partner['stage'], live=evidence)
    probe = ('heroes-key-reply-held', 'heroes-key-reply-renewed')
    replies = [e for e in events if e['name'] in probe]
    require(not any(e['name'] in probe for e in peer_events) and (key_delay or not replies),
            'Unexpected delayed key receipt')
    if key_delay:
        require(delayed and delayed['released'] >= delayed['wait'] + 4 and delayed['released'] <= main['request']
                and delayed['signal'] == step and delayed['itemId'] == 1586
                and delayed['position'] == [2784 if step == 'give-key' else 2785,3185,0],
                'Missing initial key rendezvous delay')
        require(tuple(e['name'] for e in replies) == probe, 'Expected one interrupted and renewed key reply')
        held, renewed = replies
        balance, = [e for e in events if e['name'] == 'heroes-trade-balance']
        settled = [e for e in events if e['name'] == 'heroes-partner-verified'][-1]
        require(events.index(balance) < events.index(held) < events.index(renewed) < events.index(settled)
                and main['balanced'] <= held['tick'] <= renewed['tick'] - 8
                and partner['balanced'] <= held['remote']['tick'] <= renewed['remote']['tick'] - 8
                and renewed['remote']['tick'] <= partner['tick'] and renewed['renewalMs'] >= 2000
                and renewed['tick'] == settled['local']['tick'] and renewed['remote'] == settled['remote'],
                'Missing fresh key balance after expiry')
        require(not any(e.get('kind') == 'action' or e['name'].startswith('heroes-trade-')
                        for e in events[events.index(balance)+1:events.index(settled)]),
                'Unexpected action while waiting for key balance')
        expected = inventory(config['inventory'])
        expected[1586] = main['after']
        for reply in replies:
            state, remote = reply['state'], reply['remote']
            p = state['player']
            require(reply['step'] == step and reply['partner'] == peer.account and reply['lifeId'] == main['lifeId']
                    and reply['tick'] == state['tick'] and p['hp'] > 0 and state['questPoints'] == 55
                    and [p[k] for k in ('x','z','plane')] == delayed['position']
                    and inventory(state['inventory']) == expected and remote['key'] == partner['after']
                    and remote['lifeId'] == partner['lifeId'] and remote['z'] == 3185
                    and remote['x'] == (2785 if step == 'give-key' else 2784) and remote['level'] == 0,
                    'Invalid key balance or partner during interruption')
        checks['renewed-key-reply'] = faults['C01'] = dict(arrival=delayed, held=held['tick'], tick=renewed['tick'],
            peerHeld=held['remote']['tick'], peerRenewed=renewed['remote']['tick'], renewalMs=renewed['renewalMs'],
            balances=[main['after'], partner['after']])
    elif delayed:
        target = case['supplyTarget']
        require(target['source'] == 'partner' and target['id'] == main['itemId'] and
                target['count'] == 1 and delayed['released'] <= main['request'] and
                main['before'] == 0 and main['after'] == 1 and partner['before'] - partner['after'] == 1,
                'Missing verified partner source')
        checks['source-partner'] = dict(delayed, source='partner', tick=main['balanced'], partner=partner)
        checks['required-items'] = dict(id=main['itemId'], count=main['after'])
        faults['I02'] = checks['source-partner']
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step=step, tick=main['tick'], evidence=evidence)])


def reload(game, case, live, reloaded):
    step, = case['steps']
    proof = {}
    for key, client, phase, config, before, after in (
            ('primary', game, step, seed(case), live, reloaded),
            ('partner', game.peer, PEER[step], game.peer_config, game.peer_live, game.peer_reloaded)):
        save = client.directory / 'checkpoint.sav'
        require(saved_stage(save) == STEPS[phase][0], 'Wrong gang stage in the saved profile')
        require(before['questJournal'] == after['questJournal'], 'Journal changed on reload')
        verify_state(client.account, phase, config, before)
        saved = verify_state(client.account, phase, config, after)
        proof[key] = dict(saved, checkpointSaveSha256=local.digest(save))
    return {'saved-checkpoint': proof}

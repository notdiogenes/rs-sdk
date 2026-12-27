"""The Dig Site. Check the cleared chamber, one tablet hand-in and the saved reward."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_realtime_loss
import dt_terminal
from suite import require

JOURNAL, SCRIPT = 7354, 'control/tasks/quests/the-dig-site.ts'
BARS = {2357: 2}
SKILLS = dict(Thieving=25, Agility=10, Herblore=10)
# quest_itexam.constant. Tea, both ropes, barrel, symbol, stamped letter.
CLEARED = sum(1 << bit for bit in (1, 2, 3, 4, 7, 9))


def seed_config(case):
    start = case['fixture']['start']
    if case['steps'] == ['completed']:
        extra = [954] * 25 + [(995, 1 + case['seed'] % 100)] if start == 'loaded' else []
        return dt.fixture(3253, 3420, dt.items(2357, 2357, *extra), dt.items(590),
                          {**SKILLS, 'Mining': 86, 'Herblore': 57},
                          {101: 2, 131: 9, 133: CLEARED | (1 << 5)})
    if case['steps'] == ['blockage', 'dig-site-tablet'] and start == 'poured':
        # digsite_blockage_run_sequence requires this exact starting tile.
        return dt.fixture(3379, 9826, dt.items(590), [], SKILLS, {131: 7, 133: CLEARED})
    require(case['steps'] == ['dig-site-tablet'] and start in ('held', 'missing'), 'Unwired Dig Site checkpoint')
    if start == 'held':
        return dt.fixture(3354, 3335, dt.items(699), [], SKILLS, {131: 8, 133: CLEARED | (1 << 5)})
    return dt.fixture(3368, 9767, [], [], SKILLS, {131: 8, 133: CLEARED})


def prepare_game(game, case):
    if 'C01' in case['scenarios']:
        return dt_realtime_loss.prepare_game(game, Path(__file__).with_name('loss.mjs'), case['fixture']['loss'])
    return dt_terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def tablet_deliveries(rows):
    """Only a verified pre-dispatch route failure can precede one replan."""
    sent, retries = [], []
    failed = replanned = None
    for row in rows:
        if row['name'] == 'quest-handoff-replan':
            require(failed is not None and replanned is None and row['itemId'] == 699 and row['npc'] == 619
                    and row['tick'] >= failed, 'Unexpected tablet replan')
            replanned = row['tick']
        elif row['name'] == 'useItemOnNpc':
            require(row['target']['id'] == 619 and row['item']['id'] == 699 and row['item']['count'] == 1,
                    'Expected one stone tablet on the expert')
            tick = row['before']['tick']
            if row['outcome'] == 'dispatched' and row.get('resultPhase') == 'dispatch':
                if failed is not None:
                    require(replanned is not None and tick > replanned, 'Expected a fresh tick after routing failure')
                    retries.append(dict(failed=failed, replanned=replanned, dispatched=tick))
                sent.append(row)
                failed = replanned = None
            else:
                require(failed is None and row['outcome'] == 'failed' and row.get('resultPhase') == 'routing'
                        and row.get('reason') == 'route_search_unavailable', 'Ambiguous or repeated tablet failure')
                failed = tick
    require(failed is None, 'Unresolved tablet routing failure')
    return sent, retries


def interrupted_dialogues(give, observed, replacements):
    # World ticks begin at engine startup. SDK ticks begin on attachment.
    # Match the ordered deaths by position, item and dialogue, never by clock offset.
    require(len(observed['deaths']) == len(observed['recovery']) == len(replacements) == len(give) - 1,
            'Each interrupted delivery needs one respawn and one replacement')
    previous = -1
    for attempt, death, recovery, replacement in zip(give, observed['deaths'], observed['recovery'], replacements):
        require(death['tick'] > previous, 'Out-of-order native deaths')
        previous = death['tick']
        before = recovery['before']
        require(death['tile'] == [before['player'][k] for k in ('x', 'z', 'plane')]
                and death['inventory'] == [[699, 1]] and dt.counts(before['inventory']) == {699: 1}
                and death['modal'] > 0 and before['dialog'], 'Expected the interrupted tablet dialogue')
        require(attempt['before']['tick'] <= before['tick'] < recovery['resumed']['tick'] < replacement['tick'],
                'Expected a fresh life before each replacement pickup')


def exercise(game, case, initial):
    config = seed_config(case)
    if case['steps'] == ['completed']:
        return dt_terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 2)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress', 0)
    final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 2, BARS)
    paired = case['steps'] == ['blockage', 'dig-site-tablet']
    require(dt.counts(final['inventory']) == ({590: 1, **BARS} if paired else BARS),
            'Tablet must be exchanged for two gold bars with any tinderbox retained')
    x, z, level = dt.tile(final)
    require(level == 0 and max(abs(x - 3355), abs(z - 3334)) <= 8, 'Expected the expert’s building')
    give, retries = tablet_deliveries(rows)
    plan = case['fixture'].get('loss')
    losses = plan['deaths'] if plan else 0
    require(len(give) == losses + 1, 'Expected one tablet dispatch per life with the archaeological expert')
    sent = give[-1]['before']['tick']
    proof = dict(tick=sent, given=699, recipient=619, bars=2, points=final['questPoints'], tile=dt.tile(final))
    checks = dict(handoff=proof, clock=dt_terminal.clock(game))
    if retries:
        checks['routingRetries'] = retries
    faults = {}
    handoffs = []
    picked = [r for r in rows if r['name'] == 'quest-ground-item-picked' and r['id'] == 699]
    if 'I02' in case['scenarios'] or paired:
        attempts = [r for r in rows if r['name'] == 'pickupItem' and r['parameters']['itemId'] == 699]
        expected = losses or 1
        require(len(attempts) == expected and [(r['x'], r['z']) for r in picked] == [(3374, 9747)] * expected,
                'Expected one pickup from the cleared chamber per shortage')
        exits = [r['before']['tick'] for r in rows if r['name'] == 'interactLoc' and r['parameters']['locId'] == 2353]
        require(len(exits) == expected, 'Expected one cave exit per replaced tablet')
        replacements = []
        for attempt, exit_tick, handoff in zip(attempts, exits, give[-expected:]):
            tick = attempt['before']['tick']
            delivery = handoff['before']['tick']
            require(tick < exit_tick < delivery, 'Expected cave exit between pickup and delivery')
            replacements.append(dict(tick=tick, tile=[3374, 9747], exitTick=exit_tick, giveTick=delivery))
        checks['source-cleared-cave'] = replacements[-1]
        checks['required-items'] = dict(id=699, count=give[-1]['item']['count'])
        if paired:
            ignition = [r for r in rows if r['name'] == 'useItemOnLoc']
            require(len(ignition) == 1 and ignition[0]['item']['id'] == 590 and
                    ignition[0]['parameters']['locId'] == 2362, 'Expected one ignition without another pour')
            lit = ignition[0]['before']['tick']
            landings = [r['before']['tick'] for r in rows if r['kind'] == 'action' and
                        (r.get('before') or {}).get('player') and lit < r['before']['tick'] < tick and
                        [r['before']['player'][k] for k in ('x', 'z', 'plane')] == [3368, 9767, 0]]
            require(landings, 'Missing forced chamber landing before tablet pickup')
            checks['ignition'] = dict(ignited=lit, landed=landings[0], tile=[3368, 9767, 0], tinderbox=1)
            handoffs.append(dict(step='blockage', tick=landings[0], evidence=checks['ignition']))
        else:
            faults = dict(I02=dict(carried=dt.counts(initial['inventory'])[699], bankEmpty=True), Q01=proof)
        if plan:
            observed = dt_realtime_loss.verify(game, rows, plan)
            interrupted_dialogues(give, observed, replacements)
            faults['C01'] = observed
            faults['I02'].update(lost=losses, replacements=replacements)
            checks['deliveries'] = [attempt['before']['tick'] for attempt in give]
    else:
        require(not picked, 'Attempted to replace a carried tablet')
    handoffs.append(dict(step='dig-site-tablet', tick=final['tick'], evidence=proof))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs)


def verify_reload(game, case, live, reloaded):
    if case['steps'] == ['completed']:
        return dt_terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    receipt = dt.reload_check(live, reloaded, JOURNAL, BARS)
    require(not dt.saved(game.directory / 'checkpoint.sav')[2], 'Unexpected bank change')
    return {'saved-checkpoint': dict(**receipt, bankEmpty=True)}

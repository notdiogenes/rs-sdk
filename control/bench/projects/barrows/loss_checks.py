"""Cross-check the Barrows engine intervention against the original controller."""
from collections import Counter
import json

from suite import require


KIT = Counter({952: 1, 2434: 9, 385: 7, 554: 1, 556: 3, 563: 1})
GEAR = {4151, 1127, 1079, 1163, 1201}
KEPT = Counter([4151, 1127, 1079])  # highest three oc_cost values in the fixture


def counts(items):
    """Normalize audit records, compact engine pairs and per-frame ID maps."""
    if isinstance(items, dict):
        return Counter({int(k): v for k, v in items.items() if v})
    result = Counter()
    for item in items:
        if isinstance(item, dict):
            result[item['id']] += item.get('count', 1)
        elif isinstance(item, int):
            result[item] += 1
        else:
            result[item[0]] += item[1]
    return result


def loadout(event):
    return counts(event['inventory']), counts(event['equipment'])


def progress(event):
    return {k: event[k] for k in ('layout', 'kills')}


def location(loss):
    x, z, level = loss['tile']
    require(level == 0 and loss['hp'] > 0 and loss['kills'] >= 0, 'Invalid loss entry')
    if loss['stage'] == 'prepare':
        require(loss['modal'] == 5292, 'Preparation interruption did not occur at an open bank')
    elif loss['stage'] == 'mounds':
        require(3520 <= x < 3584 and 3264 <= z < 3328 and loss['walking'],
                'Death did not interrupt movement at the mounds')
    else:
        require(loss['stage'] == 'tunnels' and 3520 <= x < 3584 and 9664 <= z < 9728 and
                (loss['walking'] or 2025 <= (loss['target'] or 0) <= 2037) and
                (loss['layout'] | loss['kills']) & 63 == 63 and not loss['layout'] & (1 << 26),
                'Expected an interrupted tunnel action with the crypt progress intact')


def kit_loss(loss, frames, config):
    require(loss['kind'] == 'kit' and loss['stage'] == 'prepare', 'Expected a single bank loss')
    after = loss['after']
    bag, worn = loadout(loss)
    require((bag, worn) == loadout(config), 'Kit changed before bank interruption')
    removed = (Counter([952]), Counter([1163])) if loss['partial'] else (KIT, Counter(GEAR | {1725}))
    expected = (bag - removed[0], worn - removed[1])
    require(loadout(after) == expected and bag - expected[0] == removed[0] and worn - expected[1] == removed[1]
            and after['hp'] == loss['hp'] and progress(after) == progress(loss) and
            counts(after['bank']) == counts(loss['bank']), 'Wrong kit removed or protected state changed')
    visible = [f for f in frames if f.get('bank') is not None and
               (counts(f['bag']), counts(f['worn'])) == expected and counts(f['bank']) == counts(after['bank'])]
    require(visible, 'Controller never observed the damaged kit and unchanged bank')
    return after, visible[0]['tick']


def native_loss(loss, spawn, life, interrupted, resumed, restart, frames, sent):
    """Engine and Lite clocks differ. Match ordered lives, location, items and game state."""
    require(loss['kind'] == 'death' and loss['hpAfter'] == 0 and not loss['protectItem'] and
            bool(loss['skullAtDeath']) != loss['partial'], 'Expected native lethal damage and requested skull state')
    require(spawn['attempt'] == loss['attempt'] and spawn['tick'] > loss['tick'] and spawn['hp'] > 0 and
            not spawn['skull'] and progress(spawn) == progress(loss) and counts(spawn['bank']) == counts(loss['bank']),
            'Native death did not preserve bank stock and Barrows progress')
    x, z, plane = spawn['tile']
    require(plane == 0 and max(abs(x - 3221), abs(z - 3218)) <= 2, 'Missing Lumbridge respawn')
    bag, worn = loadout(loss)
    retained = (bag + worn) & KEPT if loss['partial'] else Counter()
    require(loadout(spawn) == (retained, Counter()), 'Unexpected retained items after native death')

    prior, dead, fresh = interrupted['before'], interrupted['observed'], resumed['state']
    require(interrupted['reason'] == resumed['reason'] == 'death' and prior['life'] == dead['life'] == life and
            not prior['dead'] and prior['hp'] > 0 and dead['dead'] and dead['hp'] == 0 and
            not fresh['dead'] and fresh['hp'] > 0 and fresh['life'] == life + 1 and
            prior['tick'] <= dead['tick'] < fresh['tick'] <= restart['tick'] and
            prior['points'] == fresh['points'] and loadout(fresh) == loadout(spawn),
            'Controller did not cancel the old life and resume with retained items')
    dying = [f for f in frames if f['life'] == life and f['dead'] and f['hp'] == 0]
    alive = [f for f in frames if f['life'] == life + 1 and not f['dead'] and f['hp'] > 0
             and f['tick'] <= fresh['tick']]
    require(dying and dying[0]['tick'] == dead['tick'] and len({f['tick'] for f in alive}) >= 2 and
            all(f['tick'] > dying[-1]['tick'] for f in alive) and alive[-1]['tile'] == spawn['tile'] and
            alive[-1]['progress'] == progress(spawn) and
            (counts(alive[-1]['bag']), counts(alive[-1]['worn'])) == loadout(spawn),
            'Missing advancing living observations with the correct stock and checkpoint')
    require(not any(s['type'] != 'closeModal' and
                    (s['life'] == life and s['tick'] >= dead['tick'] or
                     s['life'] == life + 1 and s['tick'] < fresh['tick']) for s in sent),
            'Stale dispatch during death or before a confirmed new life')
    return dict(life=life, nextLife=life + 1, interrupted=dead['tick'], firstAlive=alive[0]['tick'],
                resumed=fresh['tick'], restarted=restart['tick'], retained=dict(retained),
                lost=dict(bag + worn - retained))


def refill(last, life, since, rows, frames, observed):
    ready = next((r for r in rows if r['name'] == 'barrows-ready' and r['tick'] >= since), None)
    require(ready and ready['source'] == 'bank' and ready['tick'] <= max(e['tick'] for e in observed.values()),
            'No verified bank preparation after the last loss')
    bag, worn = loadout(ready)
    require(bag == KIT and set(worn) in (GEAR, GEAR | {1725}) and all(n == 1 for n in worn.values()) and
            ready['freeSlots'] == 28 - len(ready['inventory']) == 8, 'Wrong restored gear or supplies')
    actions = [r for r in rows if r['kind'] == 'action' and r['outcome'] == 'dispatched'
               and since <= r['before']['tick'] <= ready['tick']]
    withdrawals = [r['before']['tick'] for r in actions if r['name'] == 'bankWithdraw']
    require(withdrawals, 'Replacements did not come from normal bank actions')

    stock = counts(last['bank']) + counts(last['inventory']) + counts(last['equipment'])
    pickup = None
    if stock[952] == 0:
        pickup = next((r['before']['tick'] for r in actions if r['name'] == 'pickupItem' and
                       r['parameters'].get('itemId') == 952 and
                       (r['parameters']['x'], r['parameters']['z']) in ((3120, 3359), (2981, 3369))), None)
        require(pickup is not None, 'No pickup of a replacement spade')
        stock[952] += 1
    stock.subtract(bag + worn)
    bank = [f for f in frames if f['life'] == life and since <= f['tick'] <= ready['tick'] and
            f.get('bank')]  # The closing frame can already have an empty item list.
    require(bank and counts(bank[-1]['bank']) == stock and stock[946] == 1,
            'Reloading the expedition kit did not conserve the observed bank, gear and supplies')
    return dict(tick=ready['tick'], inventory=dict(bag), equipment=dict(worn), bank=dict(+stock),
                withdrawals=withdrawals, pickup=pickup, bankTick=bank[-1]['tick'])


def check_loss(game, case, rows, probes, observed, config, initial, state):
    plan = case['fixture']['loss']
    deaths = plan['deaths']
    log = (game.directory / 'engine.log').read_text().splitlines()
    losses = [json.loads(line.split(' ', 1)[1]) for line in log if line.startswith('BARROWS_LOSS ')]
    spawns = [json.loads(line.split(' ', 1)[1]) for line in log if line.startswith('BARROWS_RESPAWN ')]
    require(len(losses) == max(1, deaths) and len(spawns) == deaths, 'Unexpected loss or respawn count')
    require(counts(losses[0]['bank']) == counts(config['bank']), 'Bank changed before first interruption')
    if plan['stage'] == 'prepare':
        require(loadout(losses[0]) == loadout(config), 'Changed kit before first bank interaction')
    for i, loss in enumerate(losses):
        require(loss['attempt'] == i + 1 and loss['partial'] == plan['partial'] and
                loss['stage'] == plan['stage'] and (not i or loss['tick'] > spawns[i - 1]['tick']),
                'Wrong loss trigger or repeated loss on the same life')
        location(loss)

    lifecycle = ['barrows-start', 'quest-interrupted', 'quest-resumed', 'barrows-resume']
    audit = [r for r in rows if r['name'] in lifecycle]
    require(len(game.scripts) == 1 and [r['name'] for r in audit] == lifecycle[:1] + lifecycle[1:] * deaths,
            'Unexpected task invocation, interrupted life or resumed controller')
    life = initial['player']['lifeId']
    player = state['player']
    require(player['lifeId'] == life + deaths and not player['isDead'] and player['hp'] > 0,
            'Missing final living player or unexpected additional death')
    frames = [p for p in probes if p['tag'] == 'frame']
    sent = [p for p in probes if p['tag'] == 'sent']
    require(frames and sent and all(life <= p['life'] <= life + deaths for p in frames + sent) and
            all(p['type'] == 'closeModal' or (p['hp'] > 0 and not p['dead']) for p in sent),
            'Missing controller evidence or an action was dispatched while dead')

    recovery = []
    if deaths:
        for i, (loss, spawn) in enumerate(zip(losses, spawns)):
            interrupted, resumed, restart = audit[1 + i * 3:4 + i * 3]
            recovery.append(native_loss(loss, spawn, life + i, interrupted, resumed, restart, frames, sent))
        last, since = spawns[-1], recovery[-1]['restarted']
    else:
        last, since = kit_loss(losses[0], frames, config)
        require(all(not f['dead'] and f['hp'] > 0 for f in frames), 'Unexpected death during kit loss')
    ready = refill(last, life + deaths, since, rows, frames, observed)
    return dict(stage=plan['stage'], partial=plan['partial'], deaths=deaths, invocations=1, losses=losses,
                respawns=spawns, recovery=recovery, restored=ready, actions=len(sent), frames=len(frames))

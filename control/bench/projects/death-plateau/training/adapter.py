"""Use Death Plateau's normal supply resolver at one level below the trout requirement."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
import dt_campaign as dt
import dt_terminal
from suite import require

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL = '8438'
TROUT, RAW, BREAD, IRON = 333, 335, 2309, 2351
REQUIRED = {'Cooking': 15, 'Fishing': 20}


def seed_config(case):
    skill = case['fixture']['train']
    levels = {name: target - int(skill in (name, None)) for name, target in REQUIRED.items()}
    trout = 9 if skill else 10
    bag = dt.items(*([TROUT] * trout), *([BREAD] * 10), IRON, (995, 3600))
    bank = dt.items(303, 305, 309, (314, 20))
    if skill == 'Cooking':
        # Raw mackerel is usable at 14. The one stored raw trout first requires 15.
        bank += dt.items((353, 20), RAW)
    return dt.fixture(2809, 3441, bag, bank, levels, {314: 10, 315: 1, 316: 100 << 9})


def prepare_game(game, case):
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def skills(state):
    return {s['name']: (s['baseLevel'], s['experience']) for s in state['skills'] if s['name'] in REQUIRED}


def verify_training(rows, skill, initial, live):
    requests = [(i, e) for i, e in enumerate(rows) if e['name'] == 'production-prerequisite']
    done = [(i, e) for i, e in enumerate(rows) if e['name'] == 'production-prerequisite-confirmed']
    levels = [(i, e) for i, e in enumerate(rows) if e['name'] == 'training-level']
    samples = [(i, e) for i, e in enumerate(rows) if e['name'] == 'plateau-before-trout']
    # The observer records the levels at call time. Match every observation to
    # the normal action audit so a phase label alone cannot satisfy the test.
    actions = [(i, e) for i, e in enumerate(rows)
               if (e['name'] == 'interactNpc' and (e.get('target') or {}).get('id') == 315)
               or (e['name'] == 'useItemOnLoc' and (e.get('item') or {}).get('id') == RAW)]
    require(len(samples) == len(actions), 'Trout action missing its level sample')
    for (i, sample), (j, action) in zip(samples, actions):
        name = 'interactNpc' if sample['action'] == 'fish' else 'useItemOnLoc'
        require(i < j and action['name'] == name and action['outcome'] == 'dispatched'
                and action['before']['tick'] == sample['tick'], 'Unconfirmed trout action')
    before, after = skills(initial), skills(live)
    if skill is None:
        require(not requests and not done and not levels and not samples and before == after,
                'A stocked kit must bypass training, fishing and cooking')
        return dict(skipped=True, levels=before)
    require(len(requests) == len(done) == len(levels) == 1 and samples, 'Expected one completed training task')
    requested, request = requests[0]
    checked, level = levels[0]
    completed, confirmation = done[0]
    threshold = REQUIRED[skill]
    require(requested < checked < completed < samples[0][0], 'Dependent action preceded level confirmation')
    require(request['requirements'] == [dict(type='level', skill=skill, level=threshold)]
            and request['work']['task'] == level['task'] == confirmation['task']
            and level['skill'] == skill and level['level'] == threshold and level['observed'] >= threshold,
            'Wrong skill provider or unconfirmed training')
    require(before[skill][0] == threshold - 1 and after[skill][0] >= threshold
            and after[skill][1] > before[skill][1], 'Expected a real level gain')
    casts, cooks = [], []
    for _, event in samples:
        require(event['alive'] and event['life'] == initial['player']['lifeId']
                and event['cooking'] >= 15, 'Invalid life or Cooking level at dispatch')
        if event['action'] == 'fish':
            require(event['target']['id'] == 315 and event['target']['option'].lower() == 'lure'
                    and event['fishing'] >= 20 and event['feathers'] > 0 and event['rods'] == 1,
                    'Invalid trout lure dispatch')
            casts.append(event)
        else:
            require(event['action'] == 'cook' and event['target'] == dict(id=2732, x=2893, z=3532, item=RAW)
                    and event['raw'] > 0 and event['cooked'] == 9, 'Unexpected trout cook dispatch')
            cooks.append(event)
    require(cooks, 'No raw trout used on the Burthorpe campfire')
    net = None
    if skill == 'Fishing':
        # A request or failed route is not a cast. Prove that the Catherby
        # trainer actually acquired Fishing XP before the fly-rod decision.
        net_casts = [(i, e) for i, e in enumerate(rows[requested:checked], requested)
                     if e['name'] == 'interactNpc' and e.get('option') == 'Net'
                     and (e.get('target') or {}).get('id') == 322 and e.get('outcome') == 'dispatched']
        require(net_casts, 'No verified Net dispatch during Fishing training')
        first, dispatched = net_casts[0]
        gains = [e for e in rows[first+1:checked] if e['name'].startswith('fishing-')
                 and e.get('xpGained', 0) > 0 and isinstance(e.get('spot'), dict)
                 and e['spot'].get('id') == 322]
        require(gains, 'No Fishing XP observed from the training cast')
        net = dict(dispatch=dispatched, firstGain=gains[0])
        require(casts and casts[0]['raw'] == 0 and casts[0]['tick'] < cooks[0]['tick'],
                'Missing verified fishing before cooking')
    else:
        require(samples[0][1]['action'] == 'cook', 'Expected the banked raw trout before any fishing')
    return dict(tick=samples[0][1]['tick'], provider=level, before=before, after=after, casts=casts, cooks=cooks, net=net)


def exercise(game, case, initial):
    cfg = seed_config(case)
    dt.check_entry(game, cfg, initial, int(JOURNAL), 'in-progress', 0)
    task = game.start_script(SCRIPT, env={'RS_DT_STOP': 'supplies'}, preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Did not stop at the planned Tenzing kit handoff')
    rows, live = dt.events(game), game.state()
    mark, = [e for e in rows if e['name'] == 'plateau-handoff' and e['step'] == 'supplies']
    bag = dt.counts(mark['inventory'])
    require(mark['hp'] > 0 and mark['journal'] == 'in-progress' and mark['points'] == 0
            and bag[TROUT] == bag[BREAD] == 10 and bag[IRON] == 1 and len(mark['inventory']) <= 26
            and dt.tile(live) == mark['player'] and dt.counts(live['inventory']) == bag,
            'Invalid Tenzing kit, slot count or live boundary')
    training = verify_training(rows, case['fixture']['train'], initial, live)
    checks = dict(handoff=mark, clock=dt_terminal.clock(game), training=training)
    faults = {}
    if target := case.get('supplyTarget'):
        require(dt.counts(initial['inventory'])[TROUT] == 9 and not dt.counts(cfg['bank'])[TROUT],
                'Expected a one-trout shortfall across inventory and bank')
        faults['I02'] = checks['source-' + target['source']] = training
        checks['required-items'] = dict(id=TROUT, count=bag[TROUT])
    return dict(outcome='pass', checks=checks, faults=faults,
                handoffs=[dict(step='supplies', tick=mark['tick'], evidence=mark)],
                plannedStops={'1': dict(step='supplies', exit=86, tick=mark['tick'])})


def verify_reload(game, case, live, reloaded):
    require(reloaded['inGame'] and not reloaded['player']['isDead'] and reloaded['player']['hp'] > 0
            and live['questJournal'][JOURNAL] == reloaded['questJournal'][JOURNAL] == 'in-progress'
            and live['questPoints'] == reloaded['questPoints'] == 0 and dt.tile(live) == dt.tile(reloaded)
            and not reloaded['modalOpen'] and not reloaded['dialog']['isOpen'], 'Changed journal, tile or UI')
    require(skills(live) == skills(reloaded), 'Changed skill proof on reload')
    for key in ('inventory', 'equipment'):
        require(dt.counts(live[key]) == dt.counts(reloaded[key]), 'Changed ' + key + ' on reload')
    return {'saved-checkpoint': dict(tile=dt.tile(reloaded), inventory=dt.counts(reloaded['inventory']),
                                     points=0, skills=skills(reloaded))}

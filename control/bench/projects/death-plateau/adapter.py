"""Death Plateau handoff fixtures. Completed replay uses a fresh, settled login."""
from importlib import import_module
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import dt_campaign as dt
import dt_terminal
import stages
import chain
import recovery
import supply.adapter as supplies
import training.adapter as training
import capacity.adapter as supply_capacity
import capacity.report.adapter as report_capacity
import navigation.adapter as navigation
from suite import require

life_path = import_module('life-path.adapter')
bank_fault = import_module('bank-fault.adapter')

SCRIPT = 'control/tasks/quests/death-plateau.ts'
JOURNAL, CLAWS = 8438, 3097
MAP, COMBINATION = 3104, 3102


def path_variant(case):
    name = case['id']
    if name not in ('north-control', 'north-miss', 'bank-kit-death-twice'):
        return None
    require(case['steps'] == ['path'], 'Path diagnostics must stop at the scouting handoff')
    if name == 'bank-kit-death-twice':
        require(case['supplyTarget'] == dict(id=333, count=10, source='bank') and
                set(case['scenarios']) == {'C01', 'I02'}, 'Wrong path loss or replacement target')
        return life_path, case
    return navigation, dict(case, id='clean') if name == 'north-control' else case


def prepare_game(game, case):
    if 'bankFault' in case['fixture']:
        require(case['steps'] == ['supplies'] and case['scenarios'] == ['A01'], 'Invalid bank fault boundary')
        return bank_fault.prepare_game(game, case)
    if selected := path_variant(case):
        provider, variant = selected
        return provider.prepare_game(game, variant)
    if fault := case['fixture'].get('fault'):
        helper, env = dt_terminal.prepare_game(game, Path(__file__).with_name('faults.mjs'))
        return helper, dict(env, RS_BENCH_PLATEAU_FAULT=fault)
    return dt_terminal.prepare_game(game, Path(__file__).with_name('engine.mjs'))


def capacity_adapter(case):
    if not case['fixture'].get('capacity'):
        return None
    require(len(case['steps']) == 1 and case['steps'][0] in ('supplies', 'report')
            and 'I01' in case['scenarios'] and 'supplyTarget' not in case,
            'Unexpected Death Plateau capacity checkpoint')
    return supply_capacity if case['steps'] == ['supplies'] else report_capacity


def supply_variant(case):
    fixture = case['fixture']
    if 'profile' not in fixture and 'train' not in fixture:
        return None
    require(case['steps'] == ['supplies'], 'Source probes must stop at the supplies boundary')
    if 'train' in fixture:
        require(fixture['train'] is None and not case['scenarios'] and 'supplyTarget' not in case,
                'Expected stocked training control')
        return training, case
    require('I02' in case['scenarios'] and 'supplyTarget' in case, 'Missing shortage target')
    profile = fixture['profile']
    if profile in ('raw-cook', 'catch'):
        mode = case['values'].get('training')
        require(mode in ('ready', 'train') and case['supplyTarget']['source'] == profile,
                'Unexpected trout source or training variant')
        if mode == 'train':
            skill = 'Cooking' if profile == 'raw-cook' else 'Fishing'
            return training, dict(case, fixture=dict(train=skill))
    return supplies, case


def seed_config(case):
    if 'bankFault' in case['fixture']:
        require(case['steps'] == ['supplies'] and case['scenarios'] == ['A01'], 'Invalid bank fault boundary')
        return bank_fault.seed_config(case)
    if selected := path_variant(case):
        provider, variant = selected
        return provider.seed_config(variant)
    if selected := supply_variant(case):
        provider, variant = selected
        return provider.seed_config(variant)
    if adapter := capacity_adapter(case):
        return adapter.seed_config(case)
    load = case['fixture']
    if load.get('staged'):
        return stages.seed(case)
    if case['steps'] == ['completed']:
        full = load.get('full')
        bag = dt.items(CLAWS, (995, 500), *([385] * 26)) if full else dt.items(CLAWS)
        worn = [dict(id=1101, count=1, slot=4)] if full else []
        return dt.fixture(3012, 3355, bag, dt.items((2309, 10)), varps={314: 80, 315: 8}, equipment=worn)
    if case['steps'] == ['path', 'report']:
        # The equipment and path journals can progress independently.
        bag = dt.items(COMBINATION, 2351, *([2309, 333] * 10))
        if not load.get('lostBoots'):
            bag += dt.items(3105)
        if not load.get('lostCertificate'):
            bag += dt.items(3114)
        return dt.fixture(2809, 3441, bag, [], varps={314: 70, 315: 4, 316: chain.AFTER_WAGER})
    require(case['steps'] == ['report'], 'Unwired Death Plateau stage')
    missing = load.get('missing')
    bank = dt.items(missing) if load.get('bank') else []
    submitted = (1 << (27 if missing == MAP else 26)) if load.get('delivered') else 0
    bag = [] if submitted else dt.items(*(i for i in (MAP, COMBINATION) if i != missing))
    return dt.fixture(2896, 3528, bag, bank, varps={314: 70, 315: 8, 316: chain.AFTER_WAGER | submitted})


def exercise(game, case, initial):
    if 'bankFault' in case['fixture']:
        require(case['steps'] == ['supplies'] and case['scenarios'] == ['A01'], 'Invalid bank fault boundary')
        return bank_fault.exercise(game, case, initial)
    if selected := path_variant(case):
        provider, variant = selected
        return provider.exercise(game, variant, initial)
    if selected := supply_variant(case):
        provider, variant = selected
        result = provider.exercise(game, variant, initial)
        if case['values'].get('training') == 'ready':
            levels = training.skills(initial)
            require(all(levels[skill][0] == 99 for skill in training.REQUIRED)
                    and not any(e['name'] in ('production-prerequisite', 'training-level') for e in dt.events(game)),
                    'Eligible trout supply unexpectedly required training')
            result['checks']['training'] = dict(skipped=True, levels=levels)
        return result
    if adapter := capacity_adapter(case):
        return adapter.exercise(game, case, initial)
    if case['fixture'].get('staged'):
        return stages.exercise(game, case, initial, SCRIPT)
    config = seed_config(case)
    if case['steps'] == ['completed']:
        return dt_terminal.exercise(game, case, initial, config, SCRIPT, JOURNAL, 1)
    dt.check_entry(game, config, initial, JOURNAL, 'in-progress', 0)
    cut = None
    if case['fixture'].get('interrupt'):
        final, rows, cut = recovery.restart(game, initial, SCRIPT, JOURNAL, CLAWS)
    else:
        final, rows = dt.finish(game, SCRIPT, initial, JOURNAL, 1, {CLAWS: 1, MAP: 0, COMBINATION: 0})
    x, z, level = dt.tile(final)
    require(not level and abs(x - 2898) <= 6 and abs(z - 3529) <= 6, 'Unexpected Denulth landing')
    def attack(state):
        return next(s['experience'] for s in state['skills'] if s['name'] == 'Attack')
    earned = attack(final) - attack(initial)
    require(earned > 0, 'Missing Attack reward')
    proof = dict(tile=dt.tile(final), points=final['questPoints'], claws=1, attackXp=earned)
    checks = {'handoff': proof, 'clock': dt_terminal.clock(game)}
    faults = {}
    recovered = [e for e in rows if e['name'] == 'death-plateau-document']
    stops = {}
    if cut:
        faults['R01'] = faults['Q01'] = stops['1'] = cut
    if fault := case['fixture'].get('fault'):
        faults['D01'] = recovery.proof(game, fault)
    handoffs = []
    target = case.get('supplyTarget')
    if case['steps'][0] == 'path':
        lost = case['fixture']
        expected = ([3114] if lost.get('lostCertificate') else []) + ([3105] if lost.get('lostBoots') else []) + [3107]
        exchanges = [e for e in rows if e['name'] == 'death-plateau-exchange']
        require([e['itemId'] for e in exchanges] == expected and all(e['carried'] == 1 for e in exchanges),
                'Missing or repeated exchange')
        scouted, = [e for e in rows if e['name'] == 'death-plateau-scouted']
        require(not recovered and scouted['map'] == 1 and exchanges[-1]['tick'] <= scouted['tick'],
                'Expected one map after trading the boots')
        require(not any(dt.counts(final['inventory'])[item] for item in (3114, 3105, 3107, 2351, 2309, 333)),
                'Expected the bar, certificate, meals and boots to be consumed')
        handoffs.append(dict(step='path', tick=scouted['tick'], evidence=dict(exchanges=exchanges, scout=scouted)))
        if target:
            event, = [e for e in exchanges if e['itemId'] == target['id']]
            require(target['source'] == event['source'].lower(), 'Unexpected exchange source')
            require(not dt.counts(initial['inventory'])[target['id']], 'Missing item already carried')
            faults['I02'] = dict(missing=expected[:-1], bankEmpty=not config['bank'])
            checks['source-' + target['source']] = dict(tick=event['tick'], event=event)
            checks['required-items'] = dict(id=event['itemId'], count=event['carried'])
    elif target:
        event, = recovered
        require(event['itemId'] == target['id'] and event['source'].lower() == target['source']
                and event['carried'] == 1 and event['outcome'] == 'recovered', 'Wrong replacement')
        require(not dt.counts(initial['inventory'])[target['id']], 'Document already held')
        faults['I02'] = dict(missing=target['id'], banked=dt.counts(config['bank'])[target['id']],
                             previousDelivery=config['varps'][316] & (3 << 26))
        checks['source-' + target['source']] = dict(tick=event['tick'], event=event)
        checks['required-items'] = dict(id=event['itemId'], count=event['carried'])
    else:
        require(not recovered, 'Unexpected document replacement')
    handoffs.append(dict(step='report', tick=final['tick'], evidence=proof))
    return dict(outcome='pass', checks=checks, faults=faults, handoffs=handoffs, plannedStops=stops)


def verify_reload(game, case, live, reloaded):
    if 'bankFault' in case['fixture']:
        require(case['steps'] == ['supplies'] and case['scenarios'] == ['A01'], 'Invalid bank fault boundary')
        return bank_fault.verify_reload(game, case, live, reloaded)
    if selected := path_variant(case):
        provider, variant = selected
        return provider.verify_reload(game, variant, live, reloaded)
    if selected := supply_variant(case):
        provider, variant = selected
        return provider.verify_reload(game, variant, live, reloaded)
    if adapter := capacity_adapter(case):
        return adapter.verify_reload(game, case, live, reloaded)
    if case['fixture'].get('staged'):
        return stages.reload(game, case, live, reloaded)
    if case['steps'] == ['completed']:
        return dt_terminal.verify_reload(game, case, live, reloaded, JOURNAL)
    proof = dt.reload_check(live, reloaded, JOURNAL, {CLAWS: 1, MAP: 0, COMBINATION: 0})
    require(not dt.saved(game.directory / 'checkpoint.sav')[2], 'Document left in storage')
    return {'saved-checkpoint': proof}

"""One seeded, local-only diagnostic for the first intercepted Rellekka fish pull.

Run from repo root: python3 -B control/bench/projects/heroes-quest/viking_guard.py OUTPUT --engine .
The regular suite, existing case, and replay ledger are never written. Keep this output separate.
"""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
TOOLS = HERE.parents[1] / 'script-project'
BASE = '377-stall-viking'
PROBE = BASE + '-interrupted'
COHORT = 'ice-kit'
ROUTE = 'stall-viking-377'
SEED = 193


def verify_retreats(events, require):
    """One actual outbound trip, safe wait and return between each pair of clicks."""
    def at(frame, x, z, tolerance=0):
        player = frame['player']
        return player['plane'] == 0 and max(abs(player['x'] - x), abs(player['z'] - z)) <= tolerance

    target = dict(locId=4277, x=2638, z=3672, optionIndex=2)
    clicks = [i for i, e in enumerate(events) if e.get('name') == 'interactLoc' and
              e.get('kind') == 'action' and e.get('outcome') == 'dispatched' and
              all(e['parameters'].get(k) == v for k, v in target.items())]
    actions = [events[i] for i in clicks]
    retreats = [i for i, e in enumerate(events) if e.get('name') == 'food-stall-retreat']
    require(len(clicks) == len(retreats) + 1 >= 2 and not any(e.get('name') == 'food-stall-miss' for e in events),
            'Expected a retreat for every missed pull and no incidental fish')
    require(all(a.get('option') == 'Steal-from' and at(a['before'], 2637, 3672) for a in actions),
            'Wrong option or stand at fish stall')
    cycles = []
    for n, (begin, start, stop) in enumerate(zip(clicks, retreats, clicks[1:]), 1):
        retreat = events[start]
        attempt, retry = events[begin]['before'], events[stop]['before']
        require(begin < start < stop and retreat['source'] == ROUTE and retreat['itemId'] == 377 and
                attempt['tick'] < retreat['state']['tick'] < retry['tick'] and not retry['player']['inCombat'],
                f'Wrong setback, dispatch order or combat on retry after pull {n}')
        legs = [e for e in events[start + 1:stop] if e.get('name') == 'quest-travel']
        require(len(legs) == 2 and all(e.get('outcome') == 'complete' for e in legs),
                f'Missing travel after pull {n}')
        out, back = legs
        require(out['destination'] == dict(x=2629, z=3692, level=0, tolerance=1) and
                back['destination'] == dict(x=2637, z=3672, level=0, tolerance=0) and
                at(out['after'], 2629, 3692, 1) and at(back['before'], 2629, 3692, 1) and
                at(back['after'], 2637, 3672) and back['before']['player']['hp'] > 15 and
                not back['before']['player']['inCombat'] and
                retreat['state']['tick'] <= out['before']['tick'] <= out['after']['tick'] and
                out['after']['tick'] + 10 <= back['before']['tick'] <= back['after']['tick'] <= retry['tick'],
                f'Missing safe ten-tick wait at longship or return to stand after pull {n}')
        cycles.append(dict(retreat=retreat, travel=legs))

    thefts = [(i, e) for i, e in enumerate(events) if e.get('name') == 'food-theft']
    require(len(thefts) == 1, 'Expected exactly one successful theft')
    index, theft = thefts[0]
    require(clicks[-1] < index and theft['source'] == ROUTE and theft['itemId'] == 377 and theft['acquired'] == 1 and
            cycles[-1]['travel'][1]['after']['tick'] <= theft['before']['tick'] <=
            actions[-1]['before']['tick'] <= theft['after']['tick'], 'Missing final successful return pull')
    return dict(actions=actions, cycles=cycles, theft=theft)


def verify_guard(events, require):
    """Check native hunt and speech independently of the client's clock."""
    result = verify_retreats(events, require)
    engine = [e for e in events if e.get('name') == 'heroes-meal-engine' and
              e.get('event') in ('viking-pull', 'viking-caught', 'stall-roll')]
    count = len(result['actions'])
    require([e['event'] for e in engine] ==
            ['viking-pull', 'viking-caught'] * (count - 1) + ['viking-pull', 'stall-roll', 'stall-roll'],
            'Missing native challenge on a miss, missing hunt, or premature stall reward')
    pulls, challenges = engine[:-2:2], engine[1:-2:2]
    require(all(p['fish'] == [0, 0, 0] and p['attempt'] == n and p['expired'] == (n > 1)
                for n, p in enumerate(pulls, 1)), 'Unexpected inventory, guard lifetime or pull order')
    for n, (pull, challenge, retry) in enumerate(zip(pulls, challenges, pulls[1:]), 1):
        require(pull['tick'] == challenge['tick'] < retry['tick'] and challenge['attempt'] == n and
                challenge['injected'] == (n == 1) and
                (challenge['npc'], challenge['role']) in ((1317, 'guard'), (1315, 'owner')) and
                (n > 1 or (challenge['npc'] == 1317 and challenge['guard'] == pull['guard'])),
                f'Unconfirmed native guard or owner attribution for pull {n}')
    require(pulls[-1]['tick'] <= engine[-2]['tick'] <= engine[-1]['tick'] and
            [(e['loc'], e['raw'], e['bound'], e['selected']) for e in engine[-2:]] ==
            [(4277, 377, 20, 0), (4277, 377, 6, 0)], 'Missing final native reward sequence')
    return dict(result, pulls=pulls, challenges=challenges)


def instrument(world, verify):
    # The real meal verifier still checks source ordering, inventory, reward rolls, cooking and kit.
    from suite import require

    def meal_world(case):
        require(case['id'] == PROBE, 'Diagnostic world is limited to the intercepted Viking case')
        return dict(world(case), guardPull=True)

    def verify_meal(case, initial, events, final):
        result = verify(case, initial, events, final)
        result['checks']['guard-recovery'] = verify_guard(events, require)
        return result

    return meal_world, verify_meal


def stage(directory):
    from suite import fallback_sources, load, plan, require, write
    spec = load(HERE / 'suite.json')
    case, = [c for c in spec['cohorts'][COHORT]['cases'] if c['id'] == BASE]
    source, = [s for row, s in fallback_sources(spec, COHORT) if row['itemId'] == 377 and s['case'] == BASE]
    fixture = case['fixture']
    require(fixture['mealRoute'] == ROUTE and fixture['stallRoll'] == {'loc': 4277, 'raw': 377},
            'Unexpected base case')
    source['case'] = case['id'] = PROBE
    source['fault'] += ' Introduce one short-lived guard during the first native guard check.'
    fixture['stimulus'] = source['fault']
    fixture['guardPull'] = True
    case['checks'].append('guard-recovery')
    helpers = ['viking_guard.py', 'viking-guard.ts']
    spec['adapterFiles'].extend(helpers)
    spec['dependencyScopes']['stages'][COHORT].extend(helpers)
    for name in ['adapter.py', *spec['adapterFiles']]:
        shutil.copyfile(HERE / name, directory / name)
    # Instrument only the temporary adapter. All additions are covered by its input hashes.
    with (directory / 'meal_cases.py').open('a') as handle:
        handle.write('\nfrom viking_guard import instrument\nmeal_world, verify_meal = instrument(meal_world, verify_meal)\n')
    with (directory / 'meal-stock.ts').open('a') as handle:
        handle.write("\nawait import('./viking-guard.ts');\n")
    write(directory / 'suite.json', spec)
    target, = [c for c in plan(spec, COHORT, SEED) if c['id'] == PROBE]
    return target['seed']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--engine', type=Path, required=True)
    parser.add_argument('--bun', default='bun')
    args = parser.parse_args()
    sys.path.insert(0, str(TOOLS))
    # Relative imports of tasks and SDK modules require a sibling project directory.
    with TemporaryDirectory(dir=HERE.parent, prefix='.heroes-viking-') as staging:
        directory = Path(staging)
        fixture = stage(directory)
        return subprocess.call([sys.executable, '-B', TOOLS / 'main.py', 'run', directory / 'suite.json',
                                COHORT, args.output, '--engine', args.engine, '--bun', args.bun,
                                '--seed', str(SEED), '--fixture-seed', str(fixture), '--jobs', '1'])


if __name__ == '__main__':
    sys.exit(main())

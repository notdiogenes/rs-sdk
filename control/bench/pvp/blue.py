"""Fit safety-50 meal and escape options by mode and depth, then respond to Red."""
import argparse
from collections import Counter
import json
from pathlib import Path

from arena import fleet_match, round_policy
from field_rl import episodes
from hybrid import GROUPS, MODES, record

HERE = Path(__file__).resolve().parent
START = {1: 93000000, 2: 93001000}
COUNT = 8
HISTORY = (*GROUPS, 'frontier')
# Each pair is (meal HP, retreat HP after food) ordered by observed enemy HP
# hidden/>75, 56–75, 41–55, 26–40, <=25. Burst and strength stay unchanged.
OPTIONS = {
    'frontier': None,
    'sustain': [(54, 32), (48, 28), (46, 24), (42, 20), (38, 14)],
    'press': [(40, 28), (34, 20), (30, 16), (26, 12), (22, 8)],
    'bank': [(66, 36), (62, 32), (56, 28), (46, 20), (34, 10)],
}


def context(deep, deathmatch):
    return f'{MODES[int(deathmatch)]}/{30 if deep else 1}'


def release(name, deep, deathmatch):
    kits, actor = fleet_match(name, 50, deep, deathmatch)
    kit = dict(kits[1], deep=deep, deathmatch=deathmatch)
    return kit, round_policy(actor['policy'], deathmatch)


def option(name, deep, deathmatch):
    kit, plan = release('frontier', deep, deathmatch)
    if name != 'frontier':
        rows = [[burst, meal, 0 if deathmatch else retreat, strength]
                for (burst, _, _, strength), (meal, retreat)
                in zip(plan['tickRows'], OPTIONS[name], strict=True)]
        plan = dict(plan, tickRows=rows)
    return kit, plan


def checkpoint(version):
    return HERE / ('blue-initial.json' if version == 1 else 'blue-model.json')


def load(version):
    model = json.loads(checkpoint(version).read_text())
    if model['version'] != version or model['safety'] != 50:
        raise ValueError('Blue checkpoint mismatch')
    return model


def selection(version, deep, deathmatch):
    return load(version)['choices'][context(deep, deathmatch)]


def initial(deep, deathmatch):
    return option(selection(1, deep, deathmatch), deep, deathmatch)


def policy(deep, deathmatch):
    return option(selection(2, deep, deathmatch), deep, deathmatch)


def rank(details, incumbent, red_weight):
    scores = {}
    for name in OPTIONS:
        score = 0
        for rival, stats in details[name].items():
            weight = red_weight if rival == 'red' else 1
            score += weight * (5*stats['wins'] + 4*stats['survived'])
        scores[name] = score
    # Ties prefer the incumbent, then declaration order.
    return max(OPTIONS, key=lambda k: (scores[k], k == incumbent)), scores


def ablation(deep, deathmatch):
    """Re-select on the same second-generation history, excluding the Red reward."""
    table = load(2)['details'][context(deep, deathmatch)]
    incumbent = selection(1, deep, deathmatch)
    choice, _ = rank(table, incumbent, red_weight=0)
    return option(choice, deep, deathmatch)


def schedule(version):
    games, networks = [], {}
    for dm in (False, True):
        for deep in (False, True):
            ctx = context(deep, dm)
            opponents = {k: release(k, deep, dm) for k in HISTORY}
            if version == 2:
                import red
                opponents['red'] = red.initial(deep, dm)

            def actor(key, fighter):
                kit, raw = fighter
                plan = dict(raw)
                agent = None
                if 'network' in plan:
                    agent = f'{key}/{ctx}'
                    networks[agent] = plan.pop('network')
                return kit, plan, agent

            rivals = {name: actor(name, field) for name, field in opponents.items()}
            candidates = {k: actor(f'blue-{k}', option(k, deep, dm)) for k in OPTIONS}
            first = START[version] + (2*int(dm) + int(deep))*COUNT
            for seed in range(first, first+COUNT):
                for rival, foe in rivals.items():
                    for name, own in candidates.items():
                        for side in (0, 1):
                            pair = [own, foe][::1-2*side]
                            gear, mobile, agents = (list(x) for x in zip(*pair, strict=True))
                            games.append(dict(seed=seed, safety=50, side=side, candidate=name,
                                              rival=rival, agents=agents, mobile=mobile, gear=gear))
    return games, networks


def fit(version, rows):
    rivals = HISTORY if version == 1 else (*HISTORY, 'red')
    expected = {(START[version] + i, side, name, rival) for i in range(4*COUNT)
                for side in (0, 1) for name in OPTIONS for rival in rivals}
    choices, scores, details = {}, {}, {}
    for row in rows:
        seed, side, name, rival = (row[k] for k in ('seed', 'side', 'candidate', 'rival'))
        key = seed, side, name, rival
        if key not in expected:
            raise ValueError(f'Unexpected or duplicate Blue start {key}')
        expected.remove(key)
        cell = (seed - START[version]) // COUNT
        ctx = context(cell % 2, cell // 2)
        own_dead, foe_dead = row['dead']
        counts = details.setdefault(ctx, {}).setdefault(name, {}).setdefault(rival, Counter())
        counts.update(starts=1, wins=int(not own_dead and foe_dead), survived=int(not own_dead))
    if expected:
        raise ValueError('Missing Blue training starts')
    for dm in (False, True):
        for deep in (False, True):
            ctx = context(deep, dm)
            incumbent = 'frontier' if version == 1 else selection(1, deep, dm)
            choices[ctx], scores[ctx] = rank(details[ctx], incumbent, red_weight=len(HISTORY))
    return dict(version=version, safety=50, firstSeed=START[version], seedsPerCell=COUNT,
                choices=choices, scoreFifths=scores, details=details)


def train(root, version, jobs):
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    games, networks = schedule(version)
    path = root / f'blue-{version}.jsonl'
    with path.open('x') as out:
        for game, row in episodes(root, games, jobs, size=len(games), networks=networks):
            out.write(json.dumps(record(game, row), separators=(',', ':')) + '\n')
    with path.open() as results:
        model = fit(version, map(json.loads, results))
    checkpoint(version).write_text(json.dumps(model, indent=2) + '\n')
    print(model['choices'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('version', type=int, choices=START)
    parser.add_argument('--jobs', type=int, default=6, choices=range(1, 9))
    args = parser.parse_args()
    train(args.out.resolve(), args.version, args.jobs)

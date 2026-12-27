"""Local, resumable population-based policy search for pre-exit melee KOs."""
import argparse
from collections import defaultdict
from copy import deepcopy
import json
from itertools import count
from pathlib import Path
from random import Random
from statistics import fmean
from tempfile import TemporaryDirectory

from arena_model import selections
from league import POOL
from learn import load, paired_interval, simulate
from loadouts import CONTENDERS
from mobile import SAFETY, check_row, outcome, tactic, utility

ARENA = {str(s): item['policy'] for s, item in selections()['bis'].items()}
KEYS = [(kit, str(s)) for kit in CONTENDERS for s in SAFETY]


def start(s, cutoff=2):
    # HP bands descending. Prefer a dagger burst at or below the cutoff band.
    return dict(tactic(32, 0, [], False, 0),
                tickRows=[[2 if i >= cutoff else 0, 32, {0: 0, 50: 20, 100: 43}[s], 1]
                          for i in range(5)])


def initial():
    return {kit: {str(s): start(s) for s in SAFETY} for kit in CONTENDERS}


def population(champion, s, rng):
    result = [champion]
    # Explore the timing of the first special, including pure whip pressure.
    for cutoff in rng.sample([0, 1, 2, 3, 4, 5], 3):
        candidate = deepcopy(champion)
        for i, row in enumerate(candidate['tickRows']):
            row[0] = 2 if i >= cutoff else 0
        if candidate not in result:
            result.append(candidate)
    retreats = {0: [0, 0, 6], 50: [6, 12, 18, 23, 28], 100: [38, 43, 48, 53]}
    while len(result) < 7:
        candidate = deepcopy(champion)
        for row in rng.sample(candidate['tickRows'], rng.randint(2, 5)):
            for col, options in enumerate(([0, 1, 2], [22, 28, 32, 38, 44], retreats[s], [0, 1])):
                if rng.random() < 0.55:
                    row[col] = rng.choice(options)
        if candidate not in result:
            result.append(candidate)
    return result


def rivals(state, kit, s, seed):
    current = state['champions'][kit]
    archive = state['archive'] or [state['champions']]
    rng = Random(seed)
    return {
        'mirror': current[s],
        'champion': current[rng.choice([x for x in current if x != s])],
        'past': rng.choice(archive)[kit][rng.choice(list(ARENA))],
        'arena100': ARENA['100'],
        'earlyExit': start(100, 1),
        'script': POOL[rng.choice(['tank', 'duelist', 'guard', 'finisher'])],
    }


def schedule(state, choices, seeds, test=False):
    for i, seed in enumerate(seeds):
        for kit, s in KEYS:
            opponents = panel(state, kit) if test else rivals(state, kit, s, seed)
            if test == 'timing':
                opponents = {k: opponents[k] for k in ('arena50', 'arena100', 'tick50', 'tick100')}
            for j, (name, foe) in enumerate(opponents.items()):
                if not test and j != i % len(opponents):
                    continue
                for index, actor in enumerate(choices[kit, s]):
                    for side in (0, 1):
                        yield dict(seed=seed, side=side, group=kit, safety=int(s),
                                   candidate=index, rival=name, gear=[CONTENDERS[kit]]*2,
                                   mobile=[actor, foe][::1-2*side])


def play(root, state, choices, seeds, jobs, test=False):
    matches = list(schedule(state, choices, seeds, test))
    scores = defaultdict(list)
    # Only discard the worker files after validating the complete schedule.
    with TemporaryDirectory(dir=root) as tmp:
        folder = Path(tmp)/'duels'
        try:
            simulate(folder, matches, jobs)
            rows = load(folder, matches, mobile=True)
            for m, row in zip(matches, rows, strict=True):
                check_row(row)
                if m['gear'] != row['gear']:
                    raise ValueError('Changed gear')
                side = m['side']
                win, alive, _ = outcome(row, side)
                exit_foe = row['outcome'] == 'exit' and row['records'][1-side]['events'][-1][2] < 3520
                scores[m['group'], str(m['safety']), m['candidate']].append(
                    (win, alive, int(exit_foe), m['seed'], m['rival'], side))
        except Exception:
            folder.rename(root/('failed-' + Path(tmp).name))
            raise
    return scores


def value(data, s):
    # All wins are live KOs. Give double weight to the two early escape opponents.
    return sum(utility(d[:3], s) * (2 if d[4] in ('arena100', 'earlyExit') else 1)
               for d in data)


def pick(scores, key, count):
    return max(range(count), key=lambda i: value(scores[(*key, i)], int(key[1])))


def training_seeds(n):
    # Separate the two phases, leaving all evaluation seeds below 10 million.
    base = 10000000 + n * 1000
    return range(base, base+18), range(base+500, base+524)


def generation(root, state, jobs):
    n = state['generation']
    train, validate = training_seeds(n)
    current = state['champions']
    rng = Random(235 + n)
    candidates = {k: population(current[k[0]][k[1]], int(k[1]), rng) for k in KEYS}
    train_scores = play(root, state, candidates, train, jobs)
    pairs = {k: [options[0], options[pick(train_scores, k, len(options))]]
             for k, options in candidates.items()}
    scores = play(root, state, pairs, validate, jobs)
    winners = deepcopy(current)
    changes = []
    for k in KEYS:
        kit, s = k
        baseline, new = (scores[(*k, i)] for i in range(2))
        if s == '100' and sum(d[1] for d in new) < sum(d[1] for d in baseline):
            continue
        if pick(scores, k, 2):
            winners[kit][s] = pairs[k][1]
            changes.append([kit, s])
    print('generation', n+1, 'replacements', changes, flush=True)
    return dict(generation=n+1, champions=winners, archive=(state['archive']+[current])[-8:],
                changes=changes)


def train(root, jobs, generations):
    path = root/'checkpoint.json'
    state = (json.loads(path.read_text()) if path.exists() else
             dict(generation=0, champions=initial(), archive=[]))
    for _ in count() if generations is None else range(generations):
        state = generation(root, state, jobs)
        temp = root/'checkpoint.tmp'
        temp.write_text(json.dumps(state, indent=2)+'\n')
        temp.replace(path)
    return state


def panel(state, kit):
    return {**{'arena'+s: plan for s, plan in ARENA.items()},
            **{'tick'+s: plan for s, plan in state['champions'][kit].items()},
            'script': POOL['guard']}


def counts(rows):
    return dict(fights=len(rows), wins=sum(r[0] for r in rows),
                survived=sum(r[1] for r in rows), foeCrossings=sum(r[2] for r in rows))


def comparison(old, new):
    if not old or [r[3:] for r in old] != [r[3:] for r in new]:
        raise ValueError('Unpaired evaluation')
    result = dict(arena=counts(old), tick=counts(new))
    for i, name in enumerate(('win', 'survival')):
        diffs = defaultdict(list)
        for a, b in zip(old, new):
            diffs[a[3]].append(b[i]-a[i])
        result[name+'Delta95'] = paired_interval([2*fmean(d) for d in diffs.values()])
    return result


def evaluate(root, state, jobs, seeds):
    choices = {(kit, s): [ARENA[s], state['champions'][kit][s]] for kit, s in KEYS}
    scores = play(root, state, choices, seeds, jobs, test=True)
    report = dict(generation=state['generation'], seeds=[min(seeds), max(seeds)],
                  opponents=list(panel(state, 'hide')), results={})
    for s in ARENA:
        old, new = ([row for kit in CONTENDERS for row in scores[kit, s, i]] for i in (0, 1))
        by_kit = {k: comparison(scores[k, s, 0], scores[k, s, 1]) for k in CONTENDERS}
        by_rival = {r: comparison([a for a in old if a[4] == r], [b for b in new if b[4] == r])
                    for r in report['opponents']}
        report['results'][s] = dict(comparison(old, new), kits=by_kit, rivals=by_rival)
    return report


def timing(root, state, jobs, seeds):
    # Diagnostic only. Hold all other decisions fixed, including survival settings.
    choices = {}
    for kit, s in KEYS:
        actor = state['champions'][kit][s]
        variants = [actor, deepcopy(actor), deepcopy(actor)]
        for cutoff, variant in enumerate(variants[1:], 3):
            for i, row in enumerate(variant['tickRows']):
                row[0] = 2 if i >= cutoff else 0
        choices[kit, s] = variants
    data = play(root, state, choices, seeds, jobs, test='timing')
    results = {}
    for s in ARENA:
        results[s] = {}
        for i, name in enumerate(('trained', 'at40', 'at25')):
            rows = [r for kit in CONTENDERS for r in data[kit, s, i]]
            results[s][name] = {n: counts([r for r in rows if r[4] == n])
                                for n in ('arena50', 'arena100', 'tick50', 'tick100')}
    return dict(seeds=[min(seeds), max(seeds)], generation=state['generation'], results=results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 10), default=4)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--generations', type=int)
    mode.add_argument('--continuous', action='store_true')
    mode.add_argument('--evaluate', type=int, metavar='FIRST_SEED')
    mode.add_argument('--timing', type=int, metavar='FIRST_SEED')
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(mode=0o700, exist_ok=True)
    first = args.timing if args.timing is not None else args.evaluate
    if first is not None:
        if not 2000000 <= first <= 9999936:
            parser.error('Use fresh evaluation seeds in [2000000, 9999999]')
        state = json.loads((root/'checkpoint.json').read_text())
        study = timing if args.timing is not None else evaluate
        target = root/f'{study.__name__}-{first}.json'
        for prefix in ('evaluate', 'timing'):
            for previous in root.glob(f'{prefix}-*.json'):
                if abs(int(previous.stem.split('-')[-1])-first) < 64:
                    parser.error('Select a fresh seed block')
        report = study(root, state, args.jobs, range(first, first+64))
        target.write_text(json.dumps(report, indent=2)+'\n')
    else:
        if not args.continuous and args.generations < 1:
            parser.error('Expected a positive generation count')
        train(root, args.jobs, args.generations)


if __name__ == '__main__':
    main()

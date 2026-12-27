"""Paired local PvP evaluation and two-stage Monte Carlo control."""
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from run import run

TRAIN = range(10001, 10129)
OPTIONS = (18, 32, 46, 74)

SAFETIES = (0, 50, 100)
TEST = range(90001, 90257)


def evaluation(seeds, model=None):
    return [dict(seed=seed, side=side, safety=safety, opponent=50,
                 model=model[str(safety)]["policy"] if model else None)
            for seed in seeds for safety in SAFETIES for side in (0, 1)]


def simulate(out, matches, jobs, networks=None):
    out.mkdir(mode=0o700)
    start = time.monotonic()
    slices = [matches[i*len(matches)//jobs:(i+1)*len(matches)//jobs] for i in range(jobs)]
    with ThreadPoolExecutor(jobs) as pool:
        work = [pool.submit(run, out / str(i), "direct", batch[0]["seed"], len(batch),
                            2, [50, 50], batch, networks=networks, mobile=batch[0].get("mobile"),
                            gear=batch[0].get("gear")) for i, batch in enumerate(slices)]
        batches = [task.result() for task in work]
    seconds = time.monotonic() - start
    ticks = sum(batch['ticks'] for batch in batches)
    stats = dict(jobs=jobs, rounds=len(matches), ticks=ticks, seconds=seconds, tps=ticks/seconds)
    # Each worker writes result.json immediately after stopping its timer.
    # Include startup skew and stragglers in the estimated active window.
    ends = [(out / str(i) / 'result.json').stat().st_mtime for i in range(jobs)]
    window = max(ends) - min(end - batch['ms']/1000 for end, batch in zip(ends, batches))
    if window > 0:
        stats['estimatedActiveTps'] = ticks / window
    print(out.name, stats, flush=True)
    (out / 'timing.json').write_text(json.dumps(stats))


def exploration(seeds):
    # Every action pair gets identical seeds and both positions. The same
    # second-stage action covers whichever state the first meal reveals.
    return [dict(seed=seed, side=side, safety=50, opponent=50, model=[a, b, b])
            for seed in seeds for a in OPTIONS for b in OPTIONS for side in (0, 1)]


def load(out, matches, mobile=False):
    rows = []
    for path in sorted(out.glob('*/result.json')):
        schedule = json.loads((path.parent / 'schedule.json').read_text())
        result = json.loads(path.read_text())
        batch = result['results']
        if (result['mode'] != 'direct' or result['food'] != 2 or len(batch) != result['rounds']
                or sum(row['ticks'] for row in batch) != result['ticks']):
            raise ValueError('Wrong fixture or incomplete worker results')
        if schedule != matches[len(rows):len(rows) + len(batch)]:
            raise ValueError('Unexpected schedule')
        for match, row in zip(schedule, batch):
            if row['seed'] != match['seed'] or (not mobile and not any(row["dead"])) or len(row['records']) != 2:
                raise ValueError('Invalid result')
            rows.append(row)
    if len(rows) != len(matches):
        raise ValueError('Missing results')
    return rows


def score(row, side):
    alive = not row['dead'][side]
    return int(alive and row['dead'][1-side]), int(alive), row['records'][side]['exposed']


def reward(row, side, safety):
    win, alive, exposed = score(row, side)
    risk = safety / 100
    return (win + risk * alive) / (1 + risk) - 0.20 * risk * min(exposed / 10, 1)


def state(row, side):
    meals = row['records'][side]['meals']
    if not meals:
        return 'terminal'
    return 'low' if 0 <= meals[0][2] <= 45 else 'other'


def fit(matches, rows, safety):
    """Finite horizon Monte Carlo control with full exploration of both options."""
    from statistics import fmean
    if len(matches) != len(rows):
        raise ValueError('Incomplete exploration')
    values = {}
    for match, row in zip(matches, rows):
        a, b, _ = match['model']
        side = match['side']
        key = (match['seed'], side)
        outcomes = values.setdefault(a, {}).setdefault(key, {})
        if b in outcomes:
            raise ValueError('Duplicate exploration')
        outcomes[b] = state(row, side), reward(row, side, safety)
    table = {}
    for a in OPTIONS:
        groups = values[a]
        if groups.keys() != values[OPTIONS[0]].keys():
            raise ValueError('Unbalanced exploration')
        by_state = {'low': [], 'other': [], 'terminal': []}
        for outcomes in groups.values():
            if outcomes.keys() != set(OPTIONS) or len({s for s, _ in outcomes.values()}) != 1:
                raise ValueError('Second option changed the initial state or was missing')
            by_state[outcomes[OPTIONS[0]][0]].append(outcomes)
        second = {}
        selected = []
        for name, subset in by_state.items():
            if name == 'terminal':
                selected.extend(outcomes[OPTIONS[0]][1] for outcomes in subset)
                continue
            q = {b: fmean(o[b][1] for o in subset) for b in OPTIONS} if subset else {}
            best = max(q, key=q.get) if q else 46
            second[name] = dict(count=len(subset), q=q, action=best)
            selected.extend(o[best][1] for o in subset)
        table[a] = dict(q=fmean(selected), second=second)
    first = max(table, key=lambda a: table[a]['q'])
    policy = [first] + [table[first]['second'][s]['action'] for s in ('low', 'other')]
    return dict(policy=policy, values=table)


def train(out):
    matches = exploration(TRAIN)
    rows = load(out / 'train', matches)
    model = {str(s): fit(matches, rows, s) for s in SAFETIES}
    with (out / 'model.json').open('x') as stream:
        json.dump(model, stream, indent=2)
        stream.write('\n')


def paired_interval(deltas):
    """Resample seeds, keeping both positions and policies together."""
    from random import Random
    rng = Random(235)
    draws = sorted(sum(rng.choices(deltas, k=len(deltas))) / (2 * len(deltas))
                   for _ in range(5000))
    return [draws[125], draws[4874]]


def summarize(scores):
    wins, survived, exposed = zip(*scores)
    return dict(fights=len(scores), wins=sum(wins), survived=sum(survived),
                seat_wins=[sum(wins[i::2]) for i in (0, 1)],
                exposed_ticks=sum(exposed))


def report(out):
    model = json.loads((out / 'model.json').read_text())
    baseline = evaluation(TEST)
    script = load(out / 'script', baseline)
    learned = load(out / 'learned', evaluation(TEST, model))
    summary = {}
    for safety in SAFETIES:
        indices = [i for i, match in enumerate(baseline) if match['safety'] == safety]
        left, right = [[score(data[i], baseline[i]['side']) for i in indices]
                       for data in (script, learned)]
        results = dict(script=summarize(left), learned=summarize(right))
        for j, name in enumerate(('wins', 'survived')):
            diff = [b[j]-a[j] for a, b in zip(left, right)]
            results[name] = dict(delta=sum(diff)/len(diff),
                                 interval=paired_interval([x+y for x, y in zip(diff[::2], diff[1::2])]))
        summary[str(safety)] = results
    return summary


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, default=4, choices=range(1, 9))
    parser.add_argument('--replay-training', action='store_true',
                        help='Only benchmark exploration and verify the frozen model')
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(mode=0o700)
    if set(TEST).intersection(TRAIN):
        raise ValueError('Training and test seeds overlap')
    if not args.replay_training:
        simulate(out / 'script', evaluation(TEST), args.jobs)
    simulate(out / 'train', exploration(TRAIN), args.jobs)
    train(out)
    model = json.loads((out / 'model.json').read_text())
    if args.replay_training:
        if model != json.loads(Path(__file__).with_name('model.json').read_text()):
            raise ValueError('Model did not reproduce')
        print('Frozen model reproduced')
        return
    simulate(out / 'learned', evaluation(TEST, model), args.jobs)
    results = report(out)
    (out / 'report.json').write_text(json.dumps(results, indent=2) + '\n')
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    main()

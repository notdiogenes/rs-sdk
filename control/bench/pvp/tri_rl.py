"""Fitted Q iteration over combat options with a supervised prayer forecast."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from learn import load, simulate
from mobile import SAFETY, check_row, outcome
from tribrid import MELEE, actor, initial, schedule

BASE = initial()
N = 22
STATES = 108
TRAIN = 72100000
VALID = 72200000
TEST = 72300000


def empty():
    return dict(q=[[0.]*(N+7) for _ in range(4)], forecast={})


def panel(test=False):
    # Frozen opponents. Evaluation leaves all policies unchanged.
    return {
        'release50': BASE[50], 'release100': BASE[100], 'melee100': MELEE['100'],
        'melee0': MELEE['0'],
        'darts': actor(0, [1, 0, 2], 7 if test else 5, 2, 35, 1),
        'robes': actor(50, [2, 0, 1], 16 if test else 11, 2, 45, 0),
        'rush': actor(0, [0, 1, 2], 6 if test else 9, 1, 55, 1),
        'exit': actor(100, [1, 2, 0], 13 if test else 18, 1, 25, 0),
    }


def batch(root, matches, networks, jobs):
    with TemporaryDirectory(dir=root) as tmp:
        path = Path(tmp)/'episodes'
        try:
            simulate(path, matches, jobs, networks=networks)
            rows = load(path, matches, mobile=True)
            for m, row in zip(matches, rows, strict=True):
                check_row(row, allow_timeout=m.get("recordTimeout", False))
                if row['gear'] != m['gear']:
                    raise ValueError('Changed kit')
            return rows
        except Exception:
            path.rename(root/('failed-' + Path(tmp).name))
            raise


def training(g, count):
    rivals = panel()
    rivals.update({f'self{s}': BASE[s] for s in SAFETY})
    rivals['past'] = BASE[50]
    seeds = range(TRAIN+g*10000, TRAIN+g*10000+count)
    for m in schedule({s: [BASE[s]] for s in SAFETY}, rivals, seeds):
        foe = m['rival']
        other = foe[4:] if foe.startswith('self') else 'past' if foe == 'past' else None
        m.update(agents=[str(m['safety']), other][::1-2*m['side']],
                 epsilon=[1., .45, .25, .15][min(g, 3)])
        yield m


def league(models, past):
    return {**{str(s): models[s] for s in SAFETY}, 'past': past[50]}


def forecast(histories):
    # Context key = 27*protection + 9*ownStyle + 3*foeStyle + age.
    # Shrink rare contexts toward the last observed overhead and weapon.
    counts = np.zeros((STATES, 7))
    for key in range(STATES):
        counts[key, key//27] = counts[key, 4+key//3%3] = 4
    for history in histories:
        for a, b, c in zip(history, history[1:], history[2:]):
            counts[a, c//27] += 1
            counts[a, 4+b//3%3] += 1
    return counts / counts[:, :4].sum(axis=1, keepdims=True)


def sequences(history):
    prior = before = 3
    start = 0
    for t, key in enumerate(history):
        weapon = key//3 % 3
        if weapon != prior:
            before, prior, start = prior, weapon, t
        yield (before*15 + min(t-start, 14))*STATES + key


def anticipate(histories):
    # Keep only switches that beat a three-count persistence prior.
    counts = defaultdict(lambda: np.zeros(3, dtype=int))
    for h in histories:
        for seq, nxt in zip(sequences(h), h[1:]):
            counts[seq][nxt//3 % 3] += 1
    switches = {}
    for seq, freq in counts.items():
        current = seq//3 % 3
        freq[current] += 3
        if freq.max() > freq[current]:
            switches[str(seq)] = int(freq.argmax())
    return switches


def transitions(m, row):
    side = m['side']
    win, alive, _ = outcome(row, side)
    choices = row['trial']['choices']
    history = row['trial']['history']
    if len(history) != row['ticks'] or not choices:
        raise ValueError('Incomplete observation history')
    hp = row['health']
    weight = .05 + 1.5*m['safety']/100
    for i, (tick, key, x, mask, action) in enumerate(choices):
        last = i+1 == len(choices)
        end = row['ticks'] if last else choices[i+1][0]
        if history[tick] != key or len(x) != N or not mask & (1 << action) or end <= tick:
            raise ValueError('Invalid decision trace')
        # Training-only reward. Credit actual damage, excluding heals.
        def loss(j):
            return sum(max(0, hp[t][j]-hp[t+1][j]) for t in range(tick, end))
        reward = (loss(1-side) - (.4+.45*weight)*loss(side))/100
        if last:
            reward += win - weight*(1-alive)
        yield key, x, mask, action, reward, 0 if last else .98**(end-tick)


def fit(samples, probabilities):
    keys, x, masks, actions, reward, discount = map(np.asarray, zip(*samples))
    features = np.column_stack((x, probabilities[keys]))
    allowed = (masks[:, None] & (1 << np.arange(4))) != 0
    q = np.zeros((4, features.shape[1]))
    # Reuse the ridge projection for every Bellman backup.
    project = []
    for i in range(4):
        subset = features[actions == i]
        if len(subset) < 50:
            raise ValueError('Insufficient exploration')
        project.append(np.linalg.solve(subset.T @ subset + 12*np.eye(q.shape[1]), subset.T))
    for _ in range(14):
        value = np.where(allowed, features @ q.T, -np.inf).max(axis=1)
        target = reward + discount * np.roll(value, -1)
        for i, matrix in enumerate(project):
            q[i] = matrix @ target[actions == i]
    if not np.isfinite(q).all():
        raise ValueError('Invalid option values')
    return dict(q=q.round(7).tolist(), forecast={str(k): p for k, p in enumerate(probabilities.round(7).tolist())})


def train(root, jobs):
    models = past = {s: empty() for s in SAFETY}
    history, samples, checkpoints = [], defaultdict(list), []
    for g in range(4):
        matches = list(training(g, 192))
        rows = batch(root, matches, league(models, past), jobs)
        for m, row in zip(matches, rows, strict=True):
            if m['seed'] != row['seed'] or m['gear'] != row['gear']:
                raise ValueError('Incorrect pairing')
            history.append(row['trial']['history'])
            samples[m['safety']].extend(transitions(m, row))
        if g == 0:
            (root/'anticipate.json').write_text(json.dumps(anticipate(history)))
        probs = forecast(history)
        past, models = models, {s: fit(samples[s], probs) for s in SAFETY}
        checkpoints.append(models)
        counts = {s: len(samples[s]) for s in SAFETY}
        print('generation', g+1, counts, flush=True)
        (root/f'g{g+1}.json').write_text(json.dumps(models))
    return checkpoints


def candidates(root):
    return [{int(k): v for k, v in json.loads((root/f'g{i}.json').read_text()).items()}
            for i in range(1, 5)]


def contest(root, jobs, actors, seeds, test=False):
    rivals = panel(test)
    choices = {s: [BASE[s]] * len(actors) for s in SAFETY}
    matches = list(schedule(choices, rivals, seeds, True))
    names = list(actors)
    nets = {f'{name}-{s}': model[s] for name, model in actors.items() if model for s in SAFETY}
    for m in matches:
        name = names[m['candidate']]
        agent = f"{name}-{m['safety']}" if actors[name] else None
        m['agents'] = [agent, None][::1-2*m['side']]
        if test and agent:
            m['epsilon'] = 0.
    scores = defaultdict(list)
    for m, row in zip(matches, batch(root, matches, nets, jobs), strict=True):
        win, alive, _ = outcome(row, m['side'])
        scores[m['safety'], names[m['candidate']]].append(
            (win, alive, m['seed'], m['side'], m['rival'], row.get('trial')))
    return scores


def counts(rows):
    return dict(fights=len(rows), wins=sum(r[0] for r in rows), survived=sum(r[1] for r in rows))


def select(root, jobs, checkpoints):
    actors = {str(i): net for i, net in enumerate(checkpoints, 1)}
    rows = contest(root, jobs, actors, range(VALID, VALID+16))
    selected = {}
    for s in SAFETY:
        scores = {k: counts(rows[s, k]) for k in actors}
        def value(k):
            c = scores[k]
            return c['wins'] + (.05+.015*s)*c['survived']
        best = max(scores, key=value)
        print('validation', s, scores, best, flush=True)
        selected[s] = dict(generation=int(best), validation=scores, policy=dict(BASE[s], network=actors[best][s]))
    (root/'tri-rl-model.json').write_text(json.dumps(selected, indent=2)+'\n')
    return selected


def diagnostics(rows, network):
    # Hold out the entire episode. Compare forecasts with simply repeating
    # the last visible overhead and weapon, including ticks with no change.
    acc = np.zeros((2, 5), dtype=int)
    choices = np.zeros((3, 4), dtype=int)
    for *_, trial in rows:
        history = trial['history']
        for seq, key, b, c in zip(sequences(history), history, history[1:], history[2:]):
            p = network['forecast'][str(key)]
            for j, (actual, last, probs) in enumerate(((c//27, key//27, p[:4]),
                                                       (b//3%3, key//3%3, p[4:]))):
                prediction = last if j and probs[last] == max(probs) else int(np.argmax(probs))
                if j:
                    prediction = network.get('anticipate', {}).get(str(seq), prediction)
                hit = prediction == actual
                acc[j] += [1, hit, last == actual, last != actual, hit and last != actual]
        for _, _, x, mask, action in trial['choices']:
            if not mask & (1 << action):
                raise ValueError('Illegal option')
            choices[0 if x[13] else 1 if x[16] else 2, action] += 1
    return dict(prediction=dict(zip(('overhead2', 'weapon1'), acc.tolist())),
                actions=dict(zip(('hidden', 'atMost38', 'above38'), choices.tolist())))


def paired(a, b):
    deltas = defaultdict(lambda: np.zeros(3))
    for x, y in zip(a, b, strict=True):
        if x[2:5] != y[2:5]:
            raise ValueError('Unpaired comparison')
        deltas[x[2]] += [y[0]-x[0], y[1]-x[1], 1]
    blocks = np.array(list(deltas.values()))
    draw = np.random.default_rng(235).choice(len(blocks), (5000, len(blocks)))
    sums = blocks[draw].sum(axis=1)
    interval = np.percentile(100*sums[:, :2]/sums[:, 2:], [2.5, 97.5], axis=0)
    return dict(zip(('win', 'survival'), interval.round(3).T.tolist()))


def evaluate(root, jobs, selected, offset=0):
    nets = {s: selected[s]['policy']['network'] for s in SAFETY}
    scores = contest(root, jobs, {'live': None, 'rl': nets}, range(TEST+offset, TEST+offset+48), True)
    report = {}
    for s in SAFETY:
        a, b = scores[s, 'live'], scores[s, 'rl']
        report[s] = dict(live=counts(a), rl=counts(b), intervalsPP=paired(a, b),
                         **diagnostics(b, nets[s]), opponents={
            name: {label: counts([r for r in rows if r[4] == name])
                   for label, rows in [('live', a), ('rl', b)]} for name in panel(True)})
        print('test', s, counts(a), counts(b), report[s]['intervalsPP'], flush=True)
    (root/'tri-rl-report.json').write_text(json.dumps(report, indent=2)+'\n')


def ablation(root, jobs, selected):
    # Same policies, kits, seeds and seats as the final comparison. Only
    # remove the sequence-based defensive prayer override.
    nets = {s: {k: v for k, v in selected[s]['policy']['network'].items() if k != 'anticipate'}
            for s in SAFETY}
    scores = contest(root, jobs, {'without': nets}, range(TEST+10000, TEST+10048), True)
    result = {}
    for s in SAFETY:
        rows = scores[s, 'without']
        result[s] = dict(**counts(rows), **diagnostics(rows, nets[s]))
        print('without history', s, counts(rows), flush=True)
    (root/'tri-rl-ablation.json').write_text(json.dumps(result, indent=2)+'\n')


def confirm(root, jobs, selected):
    (root/'tri-rl-report.json').rename(root/'tri-rl-first.json')
    switches = json.loads((root/'anticipate.json').read_text())
    for entry in selected.values():
        entry['policy']['network']['anticipate'] = switches
    (root/'tri-rl-model.json').write_text(json.dumps(selected, indent=2)+'\n')
    evaluate(root, jobs, selected, offset=10000)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--jobs', type=int, choices=range(1, 9), default=4)
    args = parser.parse_args()
    out = args.root.resolve()
    out.mkdir(mode=0o700)
    chosen = select(out, args.jobs, train(out, args.jobs))
    evaluate(out, args.jobs, chosen)
    confirm(out, args.jobs, chosen)
    ablation(out, args.jobs, chosen)

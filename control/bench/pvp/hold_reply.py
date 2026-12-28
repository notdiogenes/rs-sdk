"""Fit a one-attack reply and a Red counter, then freeze both for evaluation."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import blue
import pivot
import rush_gate as gate
import short_reply as short
import tick_reply as tick
from hybrid import GROUPS
from hybrid_report import key, totals
from referee import describe, paired

HERE = Path(__file__).resolve().parent
MODEL = HERE/'hold-model.json'
RESULTS = HERE/'hold-results.json'
FROZEN = json.loads(tick.MODEL.read_text())['blue']['weights']
POOL = (tick.BASE, tick.WEAVE, '9/whip/11', '6/darts/4')
RED = ('6/weave/18', '8/feint/14', '9/flames/14', '7/counter/20', '6/darts/17', '10/wave/12')
RESERVED = ('8/darts/13/cast', '10/weave/15/weapon', '7/whip/10/prayer')
TRAIN = ('screen', 'validation', 'red', 'final')
TEST = ('primary', 'rematch', 'ordinary', *pivot.HISTORY, 'explicit')
AUDITS = ('primary', 'explicit')


def fighter(name):
    if name == 'rush':
        return short.fighter(short.BASE)
    if name == 'frontier':
        return blue.release('frontier', True, False)
    if name in ('free', 'held', 'explicit'):
        mode, weights = {'held': 'repeat', 'explicit': 'explicit'}.get(name), FROZEN
    else:
        mode, weights = 'once', candidates()[name]
    kit, plan = tick.policy(weights)
    if mode:
        plan['rushRead']['recheck']['hold'] = mode
    return kit, plan


def candidates():
    # Paired perturbations of the frozen attack head. Cross each with either
    # continuous learned protection or the inherited Rush protection policy.
    rng = np.random.default_rng(23501)
    attack = np.array(FROZEN['attack'])
    variants = [attack]
    for noise in rng.normal(0, .65, (3, *attack.shape)):
        variants.extend((attack + noise, attack - noise))
    return {f'once-{i}-{p}': dict(attack=w.round(5).tolist(),
                                 protect=FROZEN['protect'] if p else [[0]*18 for _ in range(3)])
            for i, w in enumerate(variants) for p in (0, 1)}


def train_batch(stage, state):
    if stage == 'screen':
        return tick.schedule(101000000, 6, {a: fighter(a) for a in candidates()}, POOL)
    if stage == 'validation':
        actors = {a: fighter(a) for a in ('rush', 'held', *state['finalists'])}
        return tick.schedule(101001000, 16, actors, POOL)
    actors = {a: fighter(a) for a in ('rush', state['challenger'])}
    if stage == 'red':
        return tick.schedule(101002000, 10, actors, RED)
    if stage == 'final':
        return tick.schedule(101003000, 24, actors, state['redFinalists'])
    raise ValueError(stage)


def checked(raw, batch):
    rows = tick.checked(raw, batch)
    for g in batch[0]:
        row = rows[key(g)]
        rule = g['mobile'][g['side']].get('rushRead', {}).get('recheck', {})
        mode = rule.get('hold')
        log = row.get('holdStats')
        if mode and 'reply' in row:
            if not log or set(log) != {'started', 'completed', 'heldTicks'}:
                raise ValueError('Missing hold log')
            starts, done = log['started'], log['completed']
            if (not 0 <= done <= starts <= done+1 or (mode == 'once' and starts > 1)
                    or not 0 <= log['heldTicks'] <= row['tickStats']['ticks']-starts):
                raise ValueError('Impossible hold')
        elif log is not None:
            raise ValueError('Unexpected hold')
    return rows


def rank(rows, names, red=False):
    scores, seen = {}, set()
    distinct = []
    for name in names:
        part = [r for k, r in sorted(rows.items()) if k[2 if red else 1] == name]
        if red:
            a, b = [pivot.fifths([r for r in part if (r['candidate'] == 'rush') == flag])
                    for flag in (True, False)]
            scores[name] = dict(rush=a, challenger=b, objective=a-2*b)
        else:
            scores[name] = short.stats(part)
    order = sorted(scores, key=lambda n: -scores[n]['objective'] if red else
                   (-scores[n]['score5'], scores[n]['deaths']))
    for name in order:
        sig = tuple((tuple(r['dead']), r['ticks'], tuple(r['direct']), tuple(r['poison']), r['result'])
                    for k, r in sorted(rows.items()) if k[2 if red else 1] == name)
        if sig not in seen:
            seen.add(sig)
            distinct.append(name)
    return scores, distinct


def fit(read):
    state = dict(safety=50)
    for stage in TRAIN:
        batch = train_batch(stage, state)
        rows = checked(read(stage, batch), batch)
        red = stage in ('red', 'final')
        names = list(dict.fromkeys(k[2 if red else 1] for k in rows))
        table, distinct = rank(rows, names, red)
        state[stage] = table
        if stage == 'screen':
            state['finalists'] = distinct[:3]
        elif stage == 'validation':
            winner = min(state['finalists'], key=lambda a: (-table[a]['score5'], table[a]['deaths']))
            state.update(challenger=winner, weights=candidates()[winner],
                         selected=winner if table[winner]['score5'] > table['rush']['score5'] else 'rush')
        elif stage == 'red':
            state['redFinalists'] = distinct[:3]
        else:
            state['counter'] = distinct[0]
    return state


def combat(g, result):
    # Keep the referee out of the client policy. Include terminal hitmarks.
    i = g['side']
    audit = result['audit']
    inputs = []
    for t, actions in enumerate(audit['commands']):
        a = actions[i] or {}
        if 'equip' in a:
            inputs.append([t, 'e', a['equip']])
        elif 'cast' in a:
            inputs.append([t, 'c', a['component']])
        elif 'attack' in a:
            inputs.append([t, 'a', a['attack']])
    rolls = [[r['tick'], r['style'], int(r['accurate'])] for r in audit['rolls'] if r['side'] == i]
    return dict(inputs=inputs, rolls=rolls, hits=result['landed'][i])


def fixtures(stage, state):
    if stage in pivot.HISTORY:
        deep, dm = not stage.endswith('1'), stage.startswith('deathmatch')
        frontier = blue.release('frontier', deep, dm)
        actors = {'frontier': frontier}
        if deep and not dm:
            actors.update(held=fighter('held'), once=fighter(state['challenger']))
        else:
            actors['fallback'] = frontier
        rivals = {b: blue.release(b, deep, dm) for b in GROUPS}
        direct = [(a, 'frontier') for a in actors if a != 'frontier']
        return pivot.schedule(1014000000+32*pivot.HISTORY.index(stage), 32, actors, rivals, deep, dm, direct)
    actors = {a: fighter(a) for a in ('frontier', 'rush', 'free', 'held')}
    actors['once'] = fighter(state['challenger'])
    if stage == 'explicit':
        actors = {a: fighter(a) for a in ('rush', 'free', 'held', 'explicit')}
    first, rivals = {'explicit': (1015000000, RESERVED), 'primary': (1011000000, RESERVED), 'rematch': (1012000000, [state['counter']]),
                     'ordinary': (1013000000, [pivot.OPEN])}[stage]
    games, nets = tick.schedule(first, 64, actors, rivals)
    if stage in AUDITS:
        for g in games:
            g['measureCombat'] = True
    return games, nets


def collect(root, stage, batch, jobs):
    return pivot.collect(root, stage, batch, jobs, size=1920, detail=combat if stage in AUDITS else None)


def audit_row(r):
    # Commands precede same-tick rolls. A positive hit can arrive later, even
    # in the final observation. Count a two-roll dagger as one attacking tick.
    ticks = r['ticks']
    inputs, rolls, hits = r['inputs'], r['rolls'], r['hits']
    if (inputs != sorted(inputs) or len({t for t, _, _ in inputs}) != len(inputs)
            or any(t < 0 or t >= ticks or op not in ('a', 'c', 'e') for t, op, _ in inputs)
            or any(t < 0 or t >= ticks or ok not in (0, 1) for t, _, ok in rolls)
            or any(t < 1 or t > ticks or hp <= 0 for t, hp in hits)
            or sum(hp for _, hp in hits) != r['direct'][0]):
        raise ValueError('Invalid combat trace')
    attacks = {t for t, _, _ in rolls}
    pending = None
    replaced = 0
    # Count requests to equip a different weapon before any subsequent roll.
    for t, op, value in inputs:
        if op != 'e' or value not in (4151, 811, 2417, 1231):
            continue
        if pending and value != pending[1] and not any(x in attacks for x in range(pending[0], t)):
            replaced += 1
        pending = t, value
    return dict(equips=sum(op == 'e' for _, op, _ in inputs),
                weapons=sum(op == 'e' and v in (4151, 811, 2417, 1231) for _, op, v in inputs),
                replacements=replaced, attacks=sum(op == 'a' for _, op, _ in inputs),
                casts=sum(op == 'c' for _, op, _ in inputs), rolls=len(rolls),
                attackTicks=len(attacks), accurate=sum(ok for _, _, ok in rolls), positiveHits=len(hits),
                firstRoll=min(attacks, default=ticks), firstHit=min((t for t, _ in hits), default=ticks),
                waitFromCue=min((t for t in attacks if t >= 5), default=ticks)-5,
                postCueHitWait=min((t for t, _ in hits if t > 5), default=ticks)-5, noHit=int(not hits))


def summarize(stage, raw, state):
    rows = checked(raw, fixtures(stage, state))
    seeds = sorted({k[0] for k in rows})
    n = len(seeds)
    weights = np.random.default_rng(235).multinomial(n, np.full(n, 1/n), 5000)
    actors = list(dict.fromkeys(k[1] for k in rows))
    rivals = list(dict.fromkeys(k[2] for k in rows if k[2] != 'frontier'))

    def group(players, foes):
        stats, values, traces = {}, {}, {}
        for a in players:
            fights = [[rows[s, a, b, i] for b in foes for i in (0, 1)] for s in seeds]
            all_rows = [r for pair in fights for r in pair]
            values[a] = np.stack([totals(pair) for pair in fights])
            f = stats[a] = describe(values[a].sum(axis=0))
            f['replies'] = sum('reply' in r for r in all_rows)
            for field in ('started', 'completed', 'heldTicks'):
                f[field] = sum(r.get('holdStats', {}).get(field, 0) for r in all_rows)
            if 'frontier' in players:
                f['changedFromFrontier'] = sum(not gate.same(r, rows[r['seed'], 'frontier', r['rival'], r['side']])
                                                for r in all_rows)
            if stage in AUDITS:
                logs = [audit_row(r) for r in all_rows]
                f['combat'] = {k: sum(v[k] for v in logs) for k in logs[0]}
                f['damagePerHit'] = round(f['dealt']/f['combat']['positiveHits'], 6) if f['combat']['positiveHits'] else None
                f['styles'] = {style: sum(k == style for r in all_rows for _, k, _ in r['rolls'])
                               for style in ('melee', 'ranged', 'flames', 'bind', 'wave', 'dagger')}
                if sum(f['styles'].values()) != f['combat']['rolls']:
                    raise ValueError('Unknown attack style')
                traces[a] = {k: np.array([v[k] for v in logs]).reshape(n, -1).sum(axis=1)
                             for k in logs[0]}
        comparisons = {}
        for a, b in (('held', 'free'), ('held', 'rush'), ('once', 'rush'), ('free', 'rush'),
                     ('held', 'frontier'), ('once', 'frontier'), ('once', 'held'),
                     ('explicit', 'held'), ('explicit', 'free'), ('explicit', 'rush')):
            if a in players and b in players:
                comparisons[a+'-'+b] = paired(values[a], values[b], weights)
        result = dict(fighters=stats, comparisons=comparisons)
        if stage in AUDITS:
            # Rates per 100 observed ticks account for unequal fight lengths.
            left, right = ('held', 'free') if stage == 'primary' else ('explicit', 'held')
            diffs = result[left+'Minus'+right.title()+'Combat'] = {}
            for k in traces['held']:
                def rate(a, w):
                    if k in ('waitFromCue', 'postCueHitWait', 'firstHit', 'firstRoll', 'noHit'):
                        return (w @ traces[a][k]) / len(all_rows)
                    return 100 * (w @ traces[a][k]) / (w @ values[a][:, 6])
                def delta(w):
                    return rate(left, w) - rate(right, w)
                diffs[k] = dict(delta=round(float(delta(np.ones(n))), 6),
                                interval95=np.quantile(delta(weights), [.025, .975]).round(6).tolist())
        return result

    block = dict(first=seeds[0], last=seeds[-1], starts=len(rows), panel=group(actors, rivals))
    if stage in pivot.HISTORY:
        block['direct'] = group(actors[1:], ['frontier'])
    if stage in AUDITS:
        block['against'] = {b: group(actors, [b]) for b in rivals}
    return block


def archive(stage):
    return gzip.decompress((HERE/'league'/f'hold-{stage}.jsonl.gz').read_bytes())


def report(state, raw):
    seen = set()
    hashes = {}
    counts = {}
    results = {}
    for stage in (*TRAIN, *TEST):
        data = raw(stage)
        hashes[stage] = hashlib.sha256(data).hexdigest()
        counts[stage] = len(data.splitlines())
        seeds = {json.loads(line)['seed'] for line in data.splitlines()}
        if seeds & seen:
            raise ValueError('Overlapping seed blocks')
        seen.update(seeds)
        if stage in TEST:
            results[stage] = summarize(stage, data, state)
    return dict(safety=50, seeds=len(seen), training=sum(counts[s] for s in TRAIN),
                evaluation=sum(counts[s] for s in TEST), starts=counts, sha256=hashes, **results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    frozen = json.loads(MODEL.read_text())
    if args.action == 'verify':
        state = fit(lambda stage, batch: archive(stage))
        if state != frozen or report(state, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed policies or evaluation')
        print('Reproduced the hold searches and evaluation')
        return
    if not args.root:
        parser.error('Specify an output directory')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        state = fit(lambda stage, batch: collect(root, stage, batch, args.jobs))
        gate.save(root/MODEL.name, state)
        return
    if json.loads((root/MODEL.name).read_text()) != frozen or fit(lambda s, b: raw(s)) != frozen:
        raise ValueError('Expected frozen choices')
    for stage in TEST:
        batch = fixtures(stage, frozen)
        checked(collect(root, stage, batch, args.jobs), batch)
    gate.save(root/RESULTS.name, report(frozen, raw))


if __name__ == '__main__':
    main()

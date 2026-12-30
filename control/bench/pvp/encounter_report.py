"""Convert direct-clock evidence into paired seed-level comparisons."""
from collections import defaultdict
import csv
import gzip
import io
import json
from pathlib import Path

import numpy as np

from encounter import ARMS, BASE, CELLS, SIZES, audit_seeds, schedule, start

ICE = ('blitz', 'barrage')
MAGIC = ('flames', 'bind', 'wave', 'strike', *ICE)


def interrupted_holds(frames, crossings):
    # pvp_frozen clears the timer when the caster is over 11 tiles away.
    # Only accept observed resets at a verified stair crossing.
    ends=set()
    for t in range(1,len(frames)):
        prev,now=frames[t-1:t+1]
        if prev[4]<=0 or now[4]>=0:
            continue
        if (now[4]>=-5 or t not in crossings or
            max(abs(prev[0]-prev[2]),abs(prev[1]-prev[3]))<=11):
            raise ValueError('Unexplained early freeze reset')
        ends.add(t-1+prev[4])
    return ends


def measure(r):
    i, n = r['side'], r['ticks']
    us, them = r['dead'][::1-2*i]
    f = r['sample']['frames']
    end = f[-1]
    if len(f) != n + 1:
        raise ValueError('Missing frames')
    win = int(them and not us)
    outcome = r['outcome']
    if (outcome == 'ko') != (us or them):
        raise ValueError('Bad death flags')
    if outcome == 'exit' and min(end[1], end[3]) >= 3520:
        raise ValueError('No crossing')
    if outcome == 'draw' and max(abs(end[j] - end[j+2]) for j in (0, 1)) < 12:
        raise ValueError('No separation')
    own, received = r['landed'][::1-2*i]
    attacks = [a for a in r['rolls'] if a['side'] == i]
    other = [a for a in r['rolls'] if a['side'] != i]
    # A self-play record adds the rival's four evaluation columns. Policy
    # names need not match spell names. Check the actual Ancient rune kit.
    ancient = len(f[0]) in (27,31) and f[0][23:26]==[800,400,1200]
    casts = [a for a in attacks if a['style'] in ICE] if ancient else [a for a in attacks if a['style']=='bind']
    success = [a['tick'] for a in casts if a['accurate']]
    if ((400-end[24])/2 if ancient else end[9]) != len(casts):
        raise ValueError('Rune or cast count')
    timers = [t for t in range(1, n+1) if f[t][4] > 0 and f[t][4] != f[t-1][4] - 1]
    if ancient:
        # The ice graphic also appears on damage-only hits. Only a newly
        # armed private timer confirms a hold, one/two ticks after the roll.
        actual = [t-1-i for t in timers]
        matching = {a['tick']:a['style'] for a in casts if a['accurate']}
        if not set(actual)<=set(success) or any(
                f[t][4]!=(23 if matching[t-1-i]=='blitz' else 31) for t in timers):
            raise ValueError('Unmatched ice hold')
        success = actual
    elif any(f[t][4] not in (11, 23) or not {t-2, t-1}.intersection(success) for t in timers):
        raise ValueError('Freeze without an accurate cast')
    def gap(t):
        return max(abs(f[t][0]-f[t][2]), abs(f[t][1]-f[t][3]))

    # Only positive hitmarks delivered by termination count toward DPS.
    # Match in order against server damage rolls. Damage still in flight
    # must never enter the numerator.
    positive = [q for q in other if q.get('damage')]
    if len(positive) < len(received):
        raise ValueError('Missing damage rolls')
    magic = 0
    for j, (a, (tick, damage)) in enumerate(zip(positive, received)):
        delay = tick-a['tick']-(1-i)
        spell = a['style'] in MAGIC
        # Barrage uses Ancient spell timing. Fire Wave can arrive a tick early.
        minimum = 2 if a['style']=='barrage' else 3 if a['style']=='wave' else 4
        # Player.applyDamage caps at HP on delivery. An earlier projectile
        # may still be in flight at roll time. Poison is recorded separately.
        capped = False
        if damage < a['damage'] and tick == n and (us or r.get('hp', [None,None])[i] == 1):
            intervening = sum(d for t,d in received[:j] if t>a['tick'])
            capped = 0 <= a['hp'] - damage - intervening <= r['poison'][1-i]
        if (damage != a['damage'] and not capped) or not ((minimum <= delay <= 7) if spell else (1 <= delay <= 3)):
            raise ValueError(('Damage attribution', r['seed'], i, a, tick, damage))
        magic += spell * damage
    interrupted = interrupted_holds(f,r['stairs']['crossings']) if ancient and r['stairs'] else set()
    thaws = [t+f[t][4] for t in timers if t+f[t][4] < n and t+f[t][4] not in interrupted]
    # Two map coordinates separated by 6,400 are on different floors.
    # Keep the time-based denominator, measure distance only on one floor.
    together = [t for t in thaws if (f[t][1] > 6400) == (f[t][3] > 6400)]
    legal = [t+5 for t in thaws if t+5 < n]
    if any(f[t][4] != -5 for t in legal):
        raise ValueError('Unexpected immunity')
    held = {t for t in range(n) if f[t][4] > 0}
    whips = [q for q in attacks if q['style'] == 'melee' and f[q['tick']+1][6] == 4151]
    flashes = [q for q in whips if (t := q['tick']) > 0 and f[t-1][6] == 4151 and f[t][6] in (2415,2417,4675)]
    spells = [a['tick'] for a in attacks if a['style'] in MAGIC and a['tick']+4 <= n]
    robe_casts = [t for t in spells if not f[t+1][10]]
    returns = sum(t in held and t >= 1 and t+2 <= n and gap(t-1) == 0 and gap(t) == 1 and gap(t+2) == 0
                  for t in {a['tick'] for a in attacks})
    s = r['stairs'] or {}
    transitions = s.get('crossings', [])
    lost, found = s.get('lost', []), s.get('regained', [])
    logout = outcome == 'logout'
    if logout != (s.get('accepted') == n) or (logout and not (s['requests'] and 1 <= n-s['requests'][-1] <= 3)):
        raise ValueError('No accepted request')
    if not 0 <= magic <= sum(d for _, d in received):
        raise ValueError('Bad incoming spell damage')
    if s and transitions != [t for t in range(1, n) if (f[t][3] > 6400) != (f[t-1][3] > 6400)]:
        raise ValueError('Missing stair confirmation')
    last = transitions[-1] if transitions else n
    stair_rejoin = any(t >= last for t in found)
    new_attack = any(q['tick'] >= last for q in attacks)
    return dict(seed=r['seed'], side=i, rival=r['rival'], arm=r['arm'], result=outcome,
                win=win, dead=int(us), mutual=int(us and them), ticks=n,
                changes=r['sample']['changes'] + len(s.get('follows', [])),
                robeCasts=len(robe_casts), restored=sum(f[t+4][10] for t in robe_casts),
                dealt=sum(d for _, d in own), taken=sum(d for _, d in received), hits=len(own), incomingHits=len(received),
                poison=r['poison'][i], attacks=len(attacks), accurate=sum(a['accurate'] for a in attacks),
                incomingMagic=magic, spells=sum(q['style'] in MAGIC for q in other),
                whips=len(whips), protected=sum(q['protected'] for q in whips),
                displays=len(flashes), unprotectedWhips=sum(not q['protected'] for q in flashes),
                displayedDamage=sum(q.get('damage', 0) for q in flashes),
                casts=len(casts), holds=len(timers), impacts=len(timers) if ancient else sum(a[8] for a in f),
                held=len(held), heldIn=sum(d for t, d in received if t-1 in held),
                heldOut=sum(d for t, d in own if t-1 in held), cycles=returns,
                shared=sum(gap(t) == 0 for t in held), thaws=len(thaws),
                sameFloor=len(together), ahead=sum(f[t][1]<f[t][3] for t in together),
                gap=sum(gap(t) for t in together),
                legal=len(legal), attempted=sum(q['tick'] in legal for q in casts),
                refrozen=sum(t in success for t in legal),
                retry=sum(any(t <= a['tick'] < t+10 for a in casts) for t in legal),
                repeat=sum(any(t <= a < t+10 for a in success) for t in legal),
                enemyExit=int(end[3] < 3520), ownExit=int(end[1] < 3520),
                stairs=len(transitions), losses=len(lost), regained=len(found),
                followed=sum((f[t][1]>6400)!=(f[t-1][1]>6400) for t in range(1, n+1)),
                reacquired=int(stair_rejoin), resumed=int(new_attack),
                latency=sum(b-a for a,b in zip(lost,found)), requests=len(s.get('requests', [])),
                accepted=int(logout), stopped=int(bool(transitions) and win))


def raw_rows(folder):
    for p, count in SIZES.items():
        for c in CELLS:
            for b in range(2):
                seed = start(p, c, b)
                with gzip.open(folder / f'{seed}.gz') as src:
                    for line in src:
                        yield dict(panel=p, cell=c, block=b, **measure(json.loads(line)))


def csv_bytes(rows):
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator='\n')
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue().encode()


def read(folder, filename='starts.csv.gz'):
    with gzip.open(folder/filename, 'rt') as src:
        return [{k: v if k in ('panel','cell','rival','arm','result') else int(v) for k,v in r.items()}
                for r in csv.DictReader(src)]


def validate(rows):
    it = iter(rows)
    for p, n in SIZES.items():
        for c in CELLS:
            for b in range(2):
                games, _ = schedule(p, c, start(p, c, b), n)
                controls = {}
                for g in games:
                    r = next(it)
                    key = r['seed'], r['rival'], r['side']
                    if (p,c,b,g['candidate'],g['seed'],g['rival'],g['side']) != (r['panel'],r['cell'],r['block'],r['arm'],*key):
                        raise ValueError('Unpaired schedules')
                    if r['arm'] == 'control':
                        controls[key] = r
                    if p == 'duel' and r['arm'] == 'follow' and dict(r, arm='control') != controls[key]:
                        raise ValueError('Stair policy changed ordinary fights')
                    if r['result'] not in ('ko','exit','draw','logout','timeout') or (
                        r['win']+r['dead'] != int(r['result']=='ko') or
                        r['accepted'] != int(r['result']=='logout') or r['ticks'] <= 0 or
                        r['incomingMagic'] > r['taken'] or r['restored'] > r['robeCasts']
                    ):
                        raise ValueError('Bad result')
                    if r['accepted'] and (p != 'stairs' or not r['requests'] or not r['stairs']):
                        raise ValueError('Invalid logout')
                    if r['refrozen'] > r['attempted'] or r['attempted'] > r['legal']:
                        raise ValueError('Invalid rebind counts')
    if next(it, None) is not None:
        raise ValueError('Extra rows')


def rate(a, b, scale=1):
    return round(a*scale/b, 5) if b else None


def metrics(rows):
    n = len(rows)
    def total(key):
        return sum(r[key] for r in rows)
    def count(key):
        return sum(bool(r[key]) for r in rows)
    def prop(key):
        return rate(total(key), n, 100)
    seconds = total('ticks')*.4
    frozen = count('impacts')
    return dict(starts=n, wins=total('win'), deaths=total('dead'), mutual=total('mutual'),
                winPct=prop('win'), survivalPct=round(100-prop('dead'),5),
                score=rate(5*total('win')+4*(n-total('dead')), 5*n) if rows[0]['cell'].startswith('escape') else rate(total('win'), n),
                changedStarts=count('changes'), meanTicks=rate(total('ticks'), n),
                dps=rate(total('dealt'), seconds), incomingDps=rate(total('taken'), seconds),
                netDps=rate(total('dealt')-total('taken'), seconds), poison=total('poison'),
                hits=total('hits'), hitsTaken=total('incomingHits'), attacks=total('attacks'),
                damagePerAttack=rate(total('dealt'),total('attacks')),
                magicInDps=rate(total('incomingMagic'),seconds), spellsFaced=total('spells'),
                robeCasts=total('robeCasts'), restored=total('restored'),
                restoredPct=rate(total('restored'),total('robeCasts'),100),
                whips=total('whips'), protectedPct=rate(total('protected'),total('whips'),100),
                displays=total('displays'), unprotected=total('unprotectedWhips'),
                displayDamage=rate(total('displayedDamage'),total('displays')),
                casts=total('casts'), holds=total('holds'), freezeFights=frozen,
                conversionPct=rate(sum(r['win'] for r in rows if r['impacts']), frozen, 100),
                heldTicks=total('held'), underTicks=total('shared'), cycles=total('cycles'),
                heldIncoming=total('heldIn'), heldInPerHold=rate(total('heldIn'),total('holds')),
                heldDpsIn=rate(total('heldIn'),total('held')*.4), heldDpsOut=rate(total('heldOut'),total('held')*.4),
                thaws=total('thaws'), sameFloor=total('sameFloor'),
                southPct=rate(total('ahead'),total('sameFloor'),100),
                thawGap=rate(total('gap'),total('sameFloor')), legal=total('legal'),
                timely=total('attempted'), firstLegal=total('refrozen'),
                refreezePct=rate(total('refrozen'),total('legal'),100),
                next10Pct=rate(total('repeat'),total('legal'),100),
                ownExits=total('ownExit'), rivalExits=total('enemyExit'),
                lost=sum(r['result']=='draw' for r in rows), timeout=sum(r['result']=='timeout' for r in rows),
                stairStarts=count('stairs'), stairMoves=total('stairs'), hunterMoves=total('followed'),
                rejoined=total('reacquired'), resumed=total('resumed'), postStairWins=total('stopped'),
                lostSight=total('losses'), seenAgain=total('regained'),
                rejoinTicks=rate(total('latency'),total('regained')),
                requested=count('requests'), logouts=total('accepted'),
                logoutPct=rate(total('accepted'),count('requests'),100))


def summarize(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[r['panel'],r['cell'],r['arm']].append(r)
    for (p,c,a), group in groups.items():
        yield dict(panel=p,cell=c,arm=a,**metrics(group))


def effects(rows):
    """Resample whole seeds, preserving seats, runner types and blocks."""
    rng = np.random.default_rng(235)
    groups = defaultdict(list)
    for r in rows:
        groups[r['panel'],r['cell'],r['arm']].append(r)
    for p, n in SIZES.items():
        weights = np.hstack([rng.multinomial(n, np.full(n, 1/n), size=5000) for _ in range(2)])
        for c in CELLS:
            def samples(arm):
                sub = groups[p,c,arm]

                def values(key):
                    return np.array([r[key] for r in sub], float).reshape(2*n, -1).sum(1)
                starts = len(sub)/(2*n)
                one = np.full(2*n, starts)
                wins = values('win')
                alive = one-values('dead')
                data = dict(winPP=(100*wins, one), survivalPP=(100*alive, one),
                            score=(wins+.8*alive if c.startswith('escape') else wins, one),
                            dps=(values('dealt'), values('ticks')*.4),
                            incomingDps=(values('taken'), values('ticks')*.4),
                            heldDpsIn=(values('heldIn'), values('held')*.4),
                            damagePerAttack=(values('dealt'), values('attacks')),
                            magicInDps=(values('incomingMagic'), values('ticks')*.4),
                            refreezePP=(100*values('refrozen'), values('legal')),
                            logoutPP=(100*values('accepted'),one))
                out = {}
                for key, (num, den) in data.items():
                    if den.sum() == 0:
                        continue
                    halves = [slice(0,n), slice(n,None)]
                    with np.errstate(invalid='ignore'):
                        out[key] = (np.array([num.sum()/den.sum()] + [num[h].sum()/den[h].sum() for h in halves]),
                                    (weights @ num)/(weights @ den))
                return out
            control = samples('control')
            for arm in ARMS[p][1:]:
                treatment = samples(arm)
                for metric, (values, draws) in treatment.items():
                    if metric not in control or metric == 'logoutPP' and p != 'stairs':
                        continue
                    base, orig = control[metric]
                    delta, b1, b2 = values-base
                    valid = (draws-orig)[np.isfinite(draws-orig)]
                    lo, hi = np.quantile(valid, [.025,.975]) if len(valid) >= 4900 else (None, None)
                    def fmt(x):
                        return None if x is None or not np.isfinite(x) else round(float(x), 5)
                    yield dict(panel=p, cell=c, arm=arm, metric=metric, delta=fmt(delta),
                               block1=fmt(b1), block2=fmt(b2), low=fmt(lo), high=fmt(hi), draws=len(valid))


def report(folder, verify):
    rows = read(folder)
    validate(rows)
    detail = defaultdict(list)
    for r in rows:
        detail[r['panel'],r['cell'],r['arm'],r['rival'],r['block']].append(r)
    splits = [dict(panel=p,cell=c,arm=a,rival=r,block=b+1,**metrics(group))
              for (p,c,a,r,b),group in detail.items()]
    for name, data in [('scores',list(summarize(rows))), ('paired',list(effects(rows))), ('splits', splits)]:
        path = folder / f'{name}.csv'
        blob = csv_bytes(data)
        if verify:
            if path.read_bytes() != blob:
                raise ValueError('Score mismatch in ' + name)
        else:
            path.write_bytes(blob)
    print(len(rows), 'paired starts,', sum(r['ticks'] for r in rows), 'ticks,', len(splits), 'splits')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw', type=Path)
    parser.add_argument('--output', type=Path, default=BASE)
    args = parser.parse_args()
    audit_seeds()
    if args.raw:
        rows = list(raw_rows(args.raw))
        validate(rows)
        args.output.mkdir(exist_ok=True, parents=True)
        (args.output/'starts.csv.gz').write_bytes(gzip.compress(csv_bytes(rows),mtime=0))
    report(args.output, not args.raw)

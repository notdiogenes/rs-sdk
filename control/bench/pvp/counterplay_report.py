"""Score server frames before stripping private clocks and raw roll data."""
from collections import defaultdict
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

from counterplay import BASE, ARMS, audit_seeds, cases, schedule
from encounter_report import measure as original, metrics as standard, csv_bytes, read, rate, MAGIC


def measure(row):
    r = original(row)
    f = row['sample']['frames']
    i = row['side']
    attacks = [a for a in row['rolls'] if a['side'] == i]
    def dist(t):
        return max(abs(f[t][j] - f[t][j+2]) for j in (0,1))
    def restored(t):
        return f[t][6] == 4151 and f[t][10]
    def magic(t):
        return f[t][6] in (2415,2417,4675) and f[t][13]
    # An audit roll at decision t resolves in server snapshot t+1.
    spells = [a for a in attacks if a['style'] in MAGIC]
    eligible = [a['tick'] for a in spells if a['tick']+2 < len(f)]
    peeks = [a for a in attacks if (t := a['tick']) >= 1 and t+2 < len(f)
             and f[t][4] > 0 and dist(t-1) == 0 and dist(t) == 1 and dist(t+2) == 0]
    exact = [a for a in attacks if (t := a['tick']) > 0 and t+2 < len(f)
             and f[t][4] > 0 and dist(t) == 0 and dist(t+1) == 1 and dist(t+2) == 0]
    displays = [t for t in range(1,len(f)-1) if f[t-1][6] == 4151 and f[t][6] in (2415,2417,4675)
                and f[t+1][6] == 4151 and f[t][7] == 8]
    # Count visible stun effects independently of energy usage or attack accuracy.
    received = [t for t,v in enumerate(f) if v[11]]
    dealt = [t for t,v in enumerate(f) if v[12]]
    delays = [min(a['tick']+1-t for a in attacks if a['tick'] >= t)
              for t in received if any(a['tick'] >= t for a in attacks)]
    r.update(spellRolls=len(spells), blockedMagic=sum(a['protected'] for a in spells),
             wave=sum(a['style']=='wave' for a in spells), flames=sum(a['style']=='flames' for a in spells),
             visibleCasts=len(eligible), kitOnCast=sum(magic(t+1) for t in eligible),
             nextRestore=sum(restored(t+2) for t in eligible),
             concealed=sum(restored(t) and magic(t+1) and restored(t+2) for t in eligible),
             magicCycles=sum(a['style'] in MAGIC for a in peeks),
             exactCycles=len(exact), exactMagic=sum(a['style'] in MAGIC for a in exact),
             probes=len(displays), reactions=sum(f[t+1][7]==32 for t in displays),
             shoves=len(dealt), displaced=sum(f[t][2:4]!=f[t-1][2:4] for t in dealt),
             stunned=len(received), recoveryTicks=sum(delays), returned=len(delays),
             quick=sum(d<=7 for d in delays),
             departed=int(any(f[0][3]-v[3]>=2 and v[3]<6400 for v in f)),
             contact=int(r['result']=='draw' or r['enemyExit'] or r['accepted']),
             castKOs=int(r['win'] and r['impacts']>0))
    return r


def raw_rows(folder):
    for p,c,b,seed,_ in cases():
        with gzip.open(folder / f'{seed}.gz') as src:
            for line in src:
                yield dict(panel=p, cell=c, block=b, **measure(json.loads(line)))


def validate(rows, cases=cases, schedule=schedule):
    it = iter(rows)
    for p,c,b,first,n in cases():
        games, _ = schedule(p,c,first,n)
        for g in games:
            r = next(it, {})
            if (p,c,b,g['candidate'],g['seed'],g['rival'],g['side']) != tuple(
                    r.get(k) for k in ('panel','cell','block','arm','seed','rival','side')):
                raise ValueError('Unpaired schedules')
            if (r['result'] not in ('ko','exit','draw','logout','timeout') or
                r['win']+r['dead'] != int(r['result']=='ko') or r['ticks'] <= 0 or
                r['incomingMagic'] > r['taken'] or r['restored'] > r['robeCasts'] or
                r['accepted'] != int(r['result']=='logout') or
                r['accepted'] and (p!='stairs' or not r['requests'] or not r['stairs']) or
                not (0 <= r['refrozen'] <= r['attempted'] <= r['legal']) or
                not (0 <= r['concealed'] <= r['nextRestore'] <= r['visibleCasts']) or
                not (0 <= r['quick'] <= r['returned'] <= r['stunned']) or
                r['shoves'] > int(r['arm']=='spear') or r['stunned'] > int(p=='recovery') or
                r['arm']=='control' and r['changes']):
                raise ValueError('Bad result')
    if next(it, None) is not None:
        raise ValueError('Extra rows')


def metrics(rows):
    r = standard(rows)
    def total(key):
        return sum(x[key] for x in rows)
    for key in ('spellRolls','blockedMagic','wave','flames','visibleCasts','kitOnCast','nextRestore',
                'concealed','magicCycles','exactCycles','exactMagic','probes','reactions','shoves',
                'displaced','stunned','returned','quick','departed','castKOs','accurate','dealt','taken'):
        r[key] = total(key)
    after = [x for x in rows if x["panel"]=="retreat" and x["ticks"]>80]
    r.update(retreatStarts=len(after), afterWins=sum(x["win"] for x in after),
             afterDeaths=sum(x["dead"] for x in after), afterExits=sum(x["enemyExit"] for x in after),
             afterLost=sum(x["result"]=="draw" for x in after))
    r.update(accuracyPct=rate(r['accurate'], r['attacks'], 100),
             spellProtectionPct=rate(r['blockedMagic'],r['spellRolls'],100),
             hiddenPct=rate(r['concealed'],r['visibleCasts'],100),
             returnPct=rate(r['nextRestore'],r['visibleCasts'],100),
             responsePct=rate(r['reactions'],r['probes'],100),
             recoveryDelay=rate(total('recoveryTicks'),r['returned']),
             escapeOrLostPct=rate(total('contact'),len(rows),100))
    return r


def _comparisons(p,c):
    pairs = [('control',a) for a in ARMS[p][1:]]
    if p in ('duel','reactive'):
        pairs.append(('staff','adapt'))
    if p == 'duel':
        pairs.append(('cycle','peek'))
    if p == 'timing':
        pairs += [('earlyKit','lateKit'), ('rapid','conceal')]
    return pairs


def effects(rows, cases=cases, comparisons=_comparisons, arms=lambda p,c:ARMS[p], extra=False, per_start=()):
    """Resample whole seeds within each block. Pair rivals, seats and arms."""
    rng = np.random.default_rng(235)
    groups = defaultdict(list)
    for r in rows:
        groups[r['panel'],r['cell'],r['arm']].append(r)
    for p,c,block,_,n in cases():
        if block:
            continue
        weights = np.hstack([rng.multinomial(n, np.full(n, 1/n), size=5000) for _ in range(2)])

        def samples(arm):
            sub = groups[p,c,arm]
            def values(key):
                return np.array([r[key] for r in sub], float).reshape(2*n, -1).sum(1)
            one = np.full(2*n, len(sub)/(2*n))
            wins = values('win')
            alive = one-values('dead')
            data = dict(winPP=(100*wins, one), survivalPP=(100*alive, one),
                        score=(wins+.8*alive if c.startswith('escape') else wins, one),
                        dps=(values('dealt'), values('ticks')*.4),
                        incomingDps=(values('taken'), values('ticks')*.4),
                        netDps=(values('dealt')-values('taken'), values('ticks')*.4),
                        heldDpsIn=(values('heldIn'), values('held')*.4),
                        damagePerAttack=(values('dealt'), values('attacks')),
                        magicInDps=(values('incomingMagic'),values('ticks')*.4),
                        refreezePP=(100*values('refrozen'), values('legal')),
                        escapesPP=(100*values('contact'),one), exitsPP=(100*values('enemyExit'),one),
                        logoutPP=(100*values('accepted'),one))
            if extra:
                data.update(conversionPP=(100*values('castKOs'),values('froze')),
                            next10PP=(100*values('repeat'),values('legal')),
                            protectedPP=(100*values('protected'),values('whips')),
                            spellProtectionPP=(100*values('blockedMagic'),values('spellRolls')),
                            fasterReturnPP=(100*values('quick'),values('stunned')),
                            heldDpsOut=(values('heldOut'),values('held')*.4),
                            postRetreatPP=(100*values('postWin'),values('postStart')))
            for key in per_start:
                data[key] = (values(key), one)
            out = {}
            for key,(num,den) in data.items():
                if not den.sum() or key == 'logoutPP' and p != 'stairs':
                    continue
                halves = [slice(0,n), slice(n,None)]
                with np.errstate(invalid='ignore'):
                    out[key] = (np.array([num.sum()/den.sum()] + [num[h].sum()/den[h].sum() for h in halves]),
                                (weights @ num)/(weights @ den))
            return out
        pairs = comparisons(p,c)
        samples_by_arm = {arm:samples(arm) for arm in arms(p,c)}
        for reference,arm in pairs:
            control = samples_by_arm[reference]
            for metric,(values,draws) in samples_by_arm[arm].items():
                if metric not in control:
                    continue
                base,orig = control[metric]
                delta,b1,b2 = values-base
                valid = (draws-orig)[np.isfinite(draws-orig)]
                lo,hi = np.quantile(valid, [.025,.975]) if len(valid)>=4900 else (None,None)
                def fmt(x):
                    return None if x is None or not np.isfinite(x) else round(float(x),5)
                yield dict(panel=p,cell=c,arm=arm,reference=reference,metric=metric,delta=fmt(delta),
                           block1=fmt(b1),block2=fmt(b2),low=fmt(lo),high=fmt(hi),draws=len(valid))


def group_rows(rows, split=False, metrics=metrics):
    groups = defaultdict(list)
    for r in rows:
        key = r['panel'], r['cell'], r['arm']
        if split:
            key += (r['rival'], r['block']+1)
        groups[key].append(r)
    for (panel,cell,arm,*extra),group in groups.items():
        detail = dict(rival=extra[0],block=extra[1]) if extra else {}
        yield dict(panel=panel,cell=cell,arm=arm,**detail,**metrics(group))


def report(folder, raw=None):
    audit_seeds()
    rows = list(raw_rows(raw)) if raw else read(folder)
    validate(rows)
    if raw:
        folder.mkdir(exist_ok=True, parents=True)
        (folder/'starts.csv.gz').write_bytes(gzip.compress(csv_bytes(rows), mtime=0))
    for name,data in [('scores',group_rows(rows)),('paired',effects(rows)),('splits',group_rows(rows,True))]:
        path = folder/f'{name}.csv'
        blob = csv_bytes(list(data))
        if raw:
            path.write_bytes(blob)
        elif path.read_bytes() != blob:
            raise ValueError('Score mismatch in '+name)
    print(len(rows), 'starts,', sum(r['ticks'] for r in rows), 'ticks')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw', type=Path)
    parser.add_argument('--output', type=Path, default=BASE)
    args = parser.parse_args()
    report(args.output, args.raw)

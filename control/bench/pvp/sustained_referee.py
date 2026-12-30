"""Score the frozen pursuit successor on a revised field and the original gates."""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path

import numpy as np

import fixed_referee as original
import sustained as study
from fixed_referee import common, metrics, ref, RUNNERS, EXTRA
from sustained import BASE, MODES, ix

ARMS = ('v9','fixed','sustained')
RACES = ('fixed','sustained')


def annotate(raw):
    row = original.annotate(raw)
    i = raw['side']
    # Damage marks use end-of-tick numbers. Attacks use zero-based engine ticks.
    row.update(lateTicks=max(0,raw['ticks']-30),
               lateDealt=sum(d for tick,d in raw['landed'][i] if tick>30),
               lateTaken=sum(d for tick,d in raw['landed'][1-i] if tick>30),
               lateAttacks=sum(a['side']==i and a['tick']>=30 for a in raw['rolls']))
    return row


def extract_one(path,name,spec,models):
    roster = {}
    for m,policy in models.items():
        if name=='revised':
            rivals = study.opponents(m)
        elif name.startswith('gate-'):
            rivals = dict.fromkeys((g['rival'] for g in study.schedule(models,name,*spec[0])[0]),ix.V9)
        else:
            adaptive = study.prior.models(m)['adaptive']
            rivals = dict(adaptive=adaptive, **{k:adaptive if k in ('double','late') else dict(pressure={})
                                             for k in (*RUNNERS,*EXTRA)})
        roster[m] = dict(rivals,v9=ix.V9,**policy)
    rows = ref.extract(path,roster,design=spec,arms=ARMS if name=='revised' or name.startswith('gate-') else RACES,
                       control=None,challengers=(),annotate=annotate,turn_rivals=('double','turn'))
    for r in rows:
        r['panel'] = name
    ref.verify_ledger(rows,RACES)
    return rows


def check(rows,name,spec,models,*,schedule=study.schedule,tracked=RACES,expected_gear=None):
    expected = (g for c,s,n in spec for g in schedule(models,name,c,s,n)[0])
    for r,g in zip(rows,expected,strict=True):
        cell = r['cell']
        kit = dict(ix.GOONDELF,deep=True,studyLevel=int(cell[-2:]),deathmatch=cell.startswith('deathmatch'))
        kits = expected_gear(g,kit) if expected_gear else [kit,kit]
        if (g['safety']!=50 or g['gear']!=kits or r['panel']!=name or
            (r['seed'],r['side'],r['rival'],r['arm'])!=(g['seed'],g['side'],g['rival'],g['candidate']) or
            r['ticks']<=0 or r['result'] not in ('ko','exit','logout','draw','timeout') or
            r['dead']+r['win']!=int(r['result']=='ko') or r['accepted']!=int(r['result']=='logout') or
            r['accepted'] and not (r['stairs'] and r['requests']) or
            not 0<=r['caughtAfter']<=r['moved']<=r['reached'] or r['movedWin']>r['win'] or
            r['lateTicks']!=max(0,r['ticks']-30) or r['lateDealt']>r['dealt'] or
            r['lateTaken']>r['taken'] or r['lateAttacks']>r['attacks'] or
            r['rivalStock']!=r['rivalHP']+20*(2-r['rivalMeals'])):
            raise ValueError(('Invalid start',name,cell,r['seed'],r['arm']))
    ref.verify_ledger(rows,tracked)


def score(rows):
    result = metrics.score(rows)
    def total(key):
        return sum(r[key] for r in rows)
    elapsed = 0.4*total('lateTicks')
    opening = 0.4*(total('ticks')-total('lateTicks'))
    result.update(openingDps=common.rate(total('dealt')-total('lateDealt'),opening),
                  lateStarts=sum(r['lateTicks']>0 for r in rows),
                  lateSeconds=round(elapsed,1),lateDps=common.rate(total('lateDealt'),elapsed),
                  lateIncomingDps=common.rate(total('lateTaken'),elapsed),
                  lateNetDps=common.rate(total('lateDealt')-total('lateTaken'),elapsed),
                  lateAttacksPerMinute=common.rate(total('lateAttacks'),elapsed,60),
                  unusedSharks=common.rate(2*len(rows)-total('meals'),len(rows)),
                  damagePerMeal=common.rate(total('dealt'),total('meals')))
    return result


def comparisons(rows):
    for cell in (*MODES,*ix.CELLS):
        pool = [r for r in rows if r['cell'].startswith(cell)]
        for name in ('revised','gate-field','gate-direct','gate-south'):
            part = [r for r in pool if r['panel']==name]
            if not part:
                continue
            yield name,cell,'all',part,ARMS
            if name!='gate-direct':
                for rival in sorted({r['rival'] for r in part}):
                    yield name,cell,rival,[r for r in part if r['rival']==rival],ARMS
            if name=='revised':
                mode = next(m for m in MODES if cell.startswith(m))
                held = set(study.opponents(mode))-set(study.train_rivals()[mode])
                yield name,cell,'heldOut',[r for r in part if r['rival'] in held],ARMS
        tests = [r for r in pool if r['panel'] in study.prior.study.GROUPS]
        for rival in ('adaptive','runners',*RUNNERS,*EXTRA):
            subset = [r for r in tests if (r['rival'] in RUNNERS if rival=='runners' else r['rival']==rival)]
            yield 'current',cell,rival,subset,RACES


def rate_intervals(group,base):
    """Resample paired seeds within levels, retaining the time denominator."""
    cols = ('dealt','taken','ticks','lateDealt','lateTaken','lateTicks','meals')
    rng = np.random.default_rng(235)
    def totals(rows):
        out = defaultdict(lambda:defaultdict(lambda:np.zeros(len(cols))))
        for r in rows:
            out[r['cell']][r['seed']] += [r[k] for k in cols]
        return out
    same = totals(group)
    other = totals(base)
    draws = np.zeros((5000,2*len(cols)))
    for cell in sorted(same):
        seeds = sorted(same[cell])
        values = np.array([np.r_[same[cell][s],other[cell][s]] for s in seeds])
        weights = rng.multinomial(len(seeds), np.full(len(seeds),1/len(seeds)), size=5000)
        draws += weights @ values
    def rates(sample):
        out,inc,ticks,late,received,duration,meals = sample.T
        with np.errstate(invalid='ignore',divide='ignore'):
            return dict(dps=out/(ticks*.4),incomingDps=inc/(ticks*.4),
                        lateDps=late/(duration*.4),lateIncomingDps=received/(duration*.4),
                        meals=meals/len(group))
    candidate,reference = map(rates,np.hsplit(draws,2))
    result = {}
    for k,v in candidate.items():
        diff = v-reference[k]
        if not np.isfinite(diff).all():
            result[k+'Low'] = result[k+'High'] = None
            continue
        result[k+'Low'],result[k+'High'] = [round(float(a),5) for a in np.quantile(diff,[.025,.975])]
    return result


def tables(rows,*,groups_for=comparisons,measure=score,candidate='sustained'):
    scores,changes,paired = [],[],[]
    for panel,cell,rival,chunk,arms in groups_for(rows):
        label = dict(panel=panel,cell=cell,rival=rival)
        groups = {a:[r for r in chunk if r['arm']==a] for a in arms}
        data = {a:measure(g) for a,g in groups.items()}
        for a,result in data.items():
            scores.append(dict(**label,arm=a,**result))
            if a==candidate:
                continue
            new = data[candidate]
            change = {k:None if v is None or result[k] is None else round(v-result[k],5)
                      for k,v in new.items() if k not in ('low','high')}
            changes.append(dict(**label,reference=a,**change))
            g,h = groups[candidate],groups[a]
            effects = metrics.previous.effects(g,h)
            effects.update(rate_intervals(g,h))
            paired.append(dict(**label,reference=a,**effects))
    return dict(scores=scores,differences=changes,paired=paired)


def overlap(rows):
    return [dict(panel=panel,**r) for panel in ('gate-field','revised')
            for r in original.compare_field(rows,panel)]


def qualify(scores,rows):
    # Use only the published historical field, direct and southbound gates.
    gates = [dict(r,panel=r['panel'].removeprefix('gate-'),
                  arm='fixed' if r['arm']=='sustained' else 'v9')
             for r in scores if r['panel'].startswith('gate-') and r['arm']!='fixed']
    candidate = [dict(r,arm='fixed') for r in rows if r['arm']=='sustained']
    return original.qualify(gates,candidate)


def report(folder=None):
    study.audit()
    models = study.fit()
    stored = common.read(BASE) if not folder else None
    rows = []
    for name,spec in study.groups():
        if folder:
            group = extract_one(folder/name/f'{spec[0][1]}.gz',name,spec,models)
        else:
            group = [r for r in stored if r['panel']==name]
        check(group,name,spec,models)
        print('Verified',name,len(group),flush=True)
        rows.extend(group)
    if stored is not None and rows!=stored:
        raise ValueError('Unscheduled or unordered starts')
    if folder:
        (BASE/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    output = tables(rows)
    output['overlap'] = overlap(rows)
    for name,data in output.items():
        ix.write_or_check(BASE/(name+'.csv'),common.csv_bytes(data),bool(folder))
    decision = qualify(output['scores'],rows)
    decision.update(verificationStarts=len(rows),verificationSeeds=len({r['seed'] for r in rows}),
                    ticks=sum(r['ticks'] for r in rows),timeouts=sum(r['result']=='timeout' for r in rows))
    ix.write_or_check(BASE/'qualification.json',(json.dumps(decision,indent=2)+'\n').encode(),bool(folder))
    print(decision,flush=True)
    return decision


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=('train','run','reduce','verify'))
    p.add_argument('--raw',type=Path)
    p.add_argument('--jobs',type=int,default=5)
    args = p.parse_args()
    if args.action!='verify' and not args.raw:
        p.error('Specify --raw for engine traces')
    if args.jobs<1:
        p.error('Expected positive worker count')
    if args.action=='train':
        study.audit()
        study.fit(args.raw.resolve(),args.jobs)
    else:
        if args.action=='run':
            study.run(args.raw.resolve(),args.jobs)
        report(None if args.action=='verify' else args.raw)

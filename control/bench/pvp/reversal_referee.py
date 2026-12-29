"""Matched Sustained comparison, with an audit of visible reversal decisions."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

import sustained_referee as base
import reversal_study as study
from reversal_study import BASE, MODES, ARMS, common, ix
from sustained_referee import ref, metrics, RUNNERS, EXTRA

ALL = ('v9',*ARMS)
TIMINGS = tuple(study.rivals(MODES[0],True))
TURNS = tuple(k for k in TIMINGS if k.startswith('turn'))


def prefix(raw):
    return 'sustained', next(iter(raw['sample'].get('reversals',[])),None)


def turn_trace(raw,plan):
    frames = raw['sample']['frames']
    steps = raw['sample'].get('spacing',[])
    actions = raw['sample'].get('reversals',[])
    stairs = raw['stairs'] or {}
    hidden = set()
    for a,b in zip(stairs.get('lost',[]),[*stairs.get('regained',[]),raw['ticks']]):
        hidden.update(range(a,b))
    active = set()
    turns = []
    high = last = None
    south = until = -100
    guard = 0
    for t,f in enumerate(frames):
        if t in hidden:
            last = None
            continue
        z = f[3]
        guard = guard+1 if f[7]==8 else 0
        if last is None:
            high = last = z
            south = until = -100
        if z < last:
            until = -1
            if high-z >= 2:
                south = t
        elif z > last:
            if t-south <= 40:
                turns.append(t)
                if plan:
                    until = t+plan['duration']-1
            high = z
            south = -100
        if plan and t<=until and guard>=plan['guard']:
            active.add(t)
        last = z
    if (not set(actions)<=active or actions!=sorted(set(actions)) or
        not set(steps)<=set(actions) or steps and plan['response'] not in ('space','hold')):
        raise ValueError(('Unsubstantiated reversal',raw['arm'],raw['seed']))
    return turns,actions,steps


def annotate(raw,plan):
    row = base.annotate(raw)
    rival = raw['rival']
    if rival in TURNS or rival=='feint':
        start = 22 if rival=='feint' else int(rival[4:])
        row.update(metrics.annotate(raw,departure=start))
    turns,actions,steps = turn_trace(raw,plan)
    frames = raw['sample']['frames']
    us = raw['side']
    first = turns[0] if turns else -1
    def after(side):
        return sum(d for tick,d in raw['landed'][side] if first<tick<=first+20) if turns else 0
    def distance(frame):
        return max(abs(frame[0]-frame[2]),abs(frame[1]-frame[3]))
    end = frames[first:first+20] if turns else []
    return dict(row,turnTick=first,observed=int(bool(turns)),ordered=int(bool(actions)),
                responseTicks=len(actions),firstResponse=actions[0] if actions else -1,
                spacingStarts=int(bool(steps)),spacingOrders=len(steps),
                turnOut=after(us),turnIn=after(1-us),turnTicks=len(end),
                turnDistance=sum(distance(f)>1 for f in end),
                turnHeld=sum(f[4]>0 and distance(f)>1 for f in end),
                turnMelee=sum(h['side']!=us and h['style']=='melee' and first<=h['tick']<first+20
                              for h in raw['rolls']) if turns else 0)


def extract_one(path,name,spec,models):
    roster = {}
    cells = {s+j:c for c,s,n in spec for j in range(n)}
    for m,pair in models.items():
        if name=='revised':
            foes = study.parent.opponents(m)
        elif name=='duel':
            foes = dict(champion=pair['sustained'])
        elif name=='turns':
            foes = {k:v.get('rivalPolicy',ix.V9) for k,v in study.rivals(m,True).items()}
        elif name.startswith('gate-'):
            foes = dict.fromkeys((g['rival'] for g in study.schedule(models,name,*spec[0])[0]),ix.V9)
        else:
            adaptive = study.prior.models(m)['adaptive']
            foes = dict(adaptive=adaptive,**{k:adaptive if k in ('double','late') else dict(pressure={})
                                           for k in (*RUNNERS,*EXTRA)})
        roster[m] = dict(foes,v9=ix.V9,**pair)
    def record(a):
        mode = cells[a['seed']][:-2]
        plan = roster[mode][a['arm']]['pressure'].get('reversal')
        return annotate(a,plan)
    arms = ALL if name=='revised' or name.startswith('gate-') else ARMS
    rows = ref.extract(path,roster,design=spec,arms=arms,control='sustained',challengers=('reversal',),
                       annotate=record,turn_rivals=('turn','double','feint',*TURNS),match_prefix=prefix)
    for r in rows:
        r['panel'] = name
    return rows


def check(rows,name,spec,models):
    base.check(rows,name,spec,models,schedule=study.schedule,tracked=ARMS)
    matched = {}
    for r in rows:
        key = r['seed'],r['side'],r['rival']
        if r['arm']=='sustained':
            matched[key] = r
        if r['arm']=='reversal':
            other = matched.pop(key)
            if (r['turnTick']!=other['turnTick'] or
                (not r['ordered'] and dict(r,arm='sustained')!=other) or
                r['ordered'] and not 0<=r['turnTick']<=r['firstResponse']<r['ticks'] or
                not 0<=r['spacingOrders']<=r['responseTicks']<=r['ticks']):
                raise ValueError(('Unexpected change',key))
    if matched:
        raise ValueError('Unpaired Sustained starts')


def score(rows):
    data = base.score(rows)
    def total(k):
        return sum(r[k] for r in rows)
    for key in ('observed','ordered','responseTicks','spacingStarts','spacingOrders','turnTicks',
                'turnOut','turnIn','turnMelee','turnHeld','turnDistance'):
        data[key] = total(key)
    n = total('observed')
    data.update(turnWin=sum(r['win']*r['observed'] for r in rows),
                turnDeaths=sum(r['dead']*r['observed'] for r in rows),
                turnNet=common.rate(total('turnOut')-total('turnIn'),n),
                turnHitsFaced=common.rate(total('turnMelee'),n),
                turnGapPct=common.rate(total('turnDistance'),total('turnTicks'),100),
                turnHeldPct=common.rate(total('turnHeld'),total('turnTicks'),100),
                turnWinPct=common.rate(sum(r['win']*r['observed'] for r in rows),n,100))
    return data


def comparisons(rows):
    for cell in (*MODES,*ix.CELLS):
        pool = [r for r in rows if r['cell'].startswith(cell)]
        for name in ('turns','duel','revised','gate-field','gate-direct','gate-south'):
            part = [r for r in pool if r['panel']==name]
            if not part:
                continue
            arms = ARMS if name in ('turns','duel') else ALL
            if name=='turns':
                yield name,cell,'timings',[r for r in part if r['rival'] in TURNS],arms
            else:
                yield name,cell,'all',part,arms
            if name not in ('gate-direct','duel'):
                for rival in sorted({r['rival'] for r in part}):
                    yield name,cell,rival,[r for r in part if r['rival']==rival],arms
            if name=='revised':
                yield name,cell,'heldOut',[r for r in part if r['rival'] in ('whipOnly','blue4','adaptive')],arms
        races = [r for r in pool if r['panel'] in study.prior.study.GROUPS]
        for rival in ('adaptive','runners',*RUNNERS,*EXTRA):
            chunk = [r for r in races if (r['rival'] in RUNNERS if rival=='runners' else r['rival']==rival)]
            yield 'current',cell,rival,chunk,ARMS


def qualify(scores,rows):
    # Apply the existing gate only to v9 and the challenger.
    def rename(data):
        return [dict(r,arm='sustained' if r['arm']=='reversal' else 'v9')
                for r in data if r['arm']!='sustained']
    return base.qualify(rename(scores),rename(rows))


def observed_effects(chunk):
    """Ratio intervals for the matched subset that actually showed a return."""
    pairs = {}
    for r in chunk:
        if r['arm'] in ARMS:
            key = r['cell'],r['seed'],r['side'],r['rival']
            pairs.setdefault(key,{})[r['arm']] = r
    clusters = {}
    counts = [0,0,0]
    for (cell,seed,_,_),arms in pairs.items():
        old,new = (arms[a] for a in ARMS)
        if old['turnTick']!=new['turnTick']:
            raise ValueError('First visible return differs')
        block = clusters.setdefault(cell,{}).setdefault(seed,np.zeros(5))
        if not new['observed']:
            continue
        counts[0] += old['win']
        counts[1] += new['win']
        counts[2] += 1
        def change(key):
            return new[key]-old[key]
        block += [1,100*change('win'),change('turnOut')-change('turnIn'),
                  change('turnMelee'),change('turnHeld')]
    rng = np.random.default_rng(235)
    samples = np.zeros((5000,5))
    point = np.zeros(5)
    for _,seeds in sorted(clusters.items()):
        values = np.array([row for _,row in sorted(seeds.items())])
        n = len(seeds)
        point += values.sum(axis=0)
        samples += rng.multinomial(n,np.full(n,1/n),size=5000) @ values
    result = dict(starts=len(pairs),observed=counts[2],sustainedWins=counts[0],reversalWins=counts[1])
    for j,k in enumerate(('winPP','netDamage','incomingMelee','heldAtRange'),1):
        result[k] = common.rate(point[j],point[0])
        if np.all(samples[:,0]):
            bounds = np.quantile(samples[:,j]/samples[:,0],[.025,.975])
            result[k+'Low'],result[k+'High'] = [round(float(x),5) for x in bounds]
        else:
            result[k+'Low'] = result[k+'High'] = None
    return result


def tables(rows):
    output = base.tables(rows,groups_for=comparisons,measure=score,candidate='reversal')
    output['observed'] = [dict(panel=name,cell=cell,rival=k,**observed_effects(part))
                          for name,cell,k,part,_ in comparisons(rows)
                          if name=='turns' or name=='current' and k in ('turn','double')]
    return output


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
    output["overlap"] = base.overlap(rows)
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

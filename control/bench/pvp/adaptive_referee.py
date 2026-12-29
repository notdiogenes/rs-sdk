"""Matched Referee for adaptive counterplay and four archived controls."""
import argparse
import gzip
import json
from pathlib import Path

import adaptive_counter as study
from adaptive_counter import BASE, CONTROLS, MODES, TEST, common, duel, ix, ref
import refinements as rf

RIVALS=tuple(CONTROLS['escape'])
ARMS=(*RIVALS,'adaptive')


def extract(path,models,*,design=TEST,arms=ARMS,control='barrage',challengers=('adaptive',),annotate=None,turn_rivals=(),match_prefix=None):
    rows=rf.standard.reduce_block(path,'counter','mixed',0,arms,triggers=True)
    cells={s+i:c for c,s,n in design for i in range(n)}
    pending={}
    with gzip.open(path) as src:
        for r,a in zip(rows,map(json.loads,src),strict=True):
            r['cell']=cells[r['seed']]
            m=r['cell'][:-2]
            i=r['side']
            f=a['sample']['frames']
            log=a['sample'].get('counters',[])
            key=r['seed'],i,r['rival']
            if r['arm']==control:
                pending[key]={control:a}
            if r['arm'] in challengers:
                parent,stop=match_prefix(a) if match_prefix else (control,log[0][0] if log else None)
                baseline=pending[key][parent]
                if match_prefix:
                    pending[key][r['arm']]=a
                def before_detection(raw):
                    # Idle timers count down from world startup. Keep every
                    # relevant cooldown and all five post-thaw immunity ticks.
                    frames=[v.copy() for v in raw['sample']['frames'][:stop]]
                    for v in frames:
                        v[4]=max(-5,v[4])
                        v[5]=max(0,v[5])
                        if len(v)==31:
                            v[27]=max(-5,v[27])
                    return frames,[h for h in raw['rolls'] if stop is None or h['tick']<stop]
                if before_detection(a)!=before_detection(baseline):
                    raise ValueError(('Changed before detection',key))
                if r['arm']==challengers[-1]:
                    pending.pop(key)
            if annotate:
                r.update(annotate(a))
            r.update(rf.observe(a,'turn' if r['rival'] in turn_rivals else 'counter'))
            r.update(utility=5*r['win']+4*int(m=='escape' and not r['dead']),
                     first=log[0][0] if log else -1,reply=sum(x[1] for x in log),
                     cycle=sum(x[2] for x in log),switches=sum(x[3] for x in log),
                     overlap=sum(v[:2]==v[2:4] for v in f))
            for seat,k in [(i,r['arm']),(1-i,r['rival'])]:
                p=models[m][k]
                if p['pressure'].get('ice'):
                    ref.ledger(a,seat,p)
            for side,prefix in ((i,'out'),(1-i,'in')):
                rolls=[hit for hit in a['rolls'] if hit['side']==side]
                magic=[h for h in rolls if h['style']!='melee']
                melee=[h for h in rolls if h['style']=='melee']
                for name,seq in (('Magic',magic),('Melee',melee)):
                    key=prefix+name
                    r[key]=len(seq)
                    r[key+'Protected']=sum(h['protected'] for h in seq)
                    r[key+'Accurate']=sum(h['accurate'] for h in seq)
    if pending:
        raise ValueError("Unmatched control starts")
    return rows


def verify(rows,models,*,design=TEST,rivals=CONTROLS,tracked=('adaptive',)):
    duel.check(rows,design,models,rivals)
    verify_ledger(rows,tracked)


def verify_ledger(rows,tracked):
    for r in rows:
        if (r['outMagic']!=r['spellRolls'] or r['outMelee']<r['whips'] or r['outMelee']+r['outMagic']!=r['attacks'] or
            r['outMagicProtected']!=r['blockedMagic'] or r['inMeleeProtected']!=r['guardedIn'] or
            r['inMagic']!=r['spells'] or r['stock']!=r['endHP']+20*(2-r['meals']) or
            (r['first']>=0)!=(r['cycle']+r['reply']>0) or
            (r['first']>=0 and r['arm'] not in tracked)):
            raise ValueError(('Bad counter ledger',r['seed']))


def score(group):
    metrics=rf.metrics(group)
    n=len(group)
    def count(k):
        return sum(r[k] for r in group)
    def avg(k):
        return common.rate(count(k),n)
    starts=[r['first'] for r in group if r['first']>=0]
    low,high=ref.interval(group,lambda r:100*r['win'])
    metrics.update(seeds=len({r['seed'] for r in group}),low=low,high=high,
                   draws=sum(r['result']=='draw' for r in group),
                   timeouts=sum(r['result']=='timeout' for r in group),
                   exits=count('enemyExit'),meanHeld=avg('held'),overlap=avg('overlap'),
                   meanHits=avg('hits'),meanHitsIn=avg('incomingHits'),firstSwing=avg('swing'),
                   detected=len(starts),meanFirst=common.rate(sum(starts),len(starts)),
                   replyStarts=sum(r['reply']>0 for r in group),
                   cycleStarts=sum(r['cycle']>0 for r in group),
                   replyTicks=count('reply'),cycleTicks=count('cycle'),protectSignals=count('switches'),
                   seat0wins=sum(r['win'] for r in group if r['side']==0),
                   seat1wins=sum(r['win'] for r in group if r['side']==1))
    for k in ('outMagic','outMelee','inMagic','inMelee'):
        metrics[k]=count(k)
        for label in ('Protected','Accurate'):
            metrics[k+label]=count(k+label)
            metrics[k+label+'Pct']=common.rate(count(k+label),count(k),100)
    return metrics


def paired(g,h):
    result=ref.compare(g,h)
    def key(r):
        return r['seed'],r['side'],r['rival']
    base={key(r):r for r in h}
    for metric,fn in (('netStock',lambda r:r['stock']-r['rivalStock']),
                      ('swing',lambda r:r['swing']),('netDamage',lambda r:r['dealt']-r['taken'])):
        delta=lambda r:fn(r)-fn(base[key(r)])
        lo,hi=ref.interval(g,delta)
        result.update({metric:common.rate(sum(map(delta,g)),len(g)),metric+'Low':lo,metric+'High':hi})
    return result


def tables(rows):
    scores,diffs,effects=[],[],[]
    for c in (*MODES,*duel.bt.CELLS):
        for b in ('all',*RIVALS):
            group=[r for r in rows if r['cell'].startswith(c) and (b=='all' or r['rival']==b)]
            groups={a:[r for r in group if r['arm']==a] for a in ARMS}
            results={a:score(g) for a,g in groups.items()}
            for a,metrics in results.items():
                scores.append(dict(cell=c,rival=b,arm=a,**metrics))
                if a=='adaptive':
                    continue
                delta={k:None if v is None or results['adaptive'][k] is None else round(results['adaptive'][k]-v,5)
                       for k,v in metrics.items() if k not in ('low','high')}
                diffs.append(dict(cell=c,rival=b,reference=a,**delta))
                effects.append(dict(cell=c,rival=b,reference=a,**paired(groups['adaptive'],groups[a])))
    return [('scores',scores),('differences',diffs),('paired',effects)]


def report(path=None,dest=BASE,models=None):
    if models is None:
        models=study.fit(dest=dest)
    rows=extract(path,models) if path else common.read(dest)
    verify(rows,models)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',sum(r['ticks'] for r in rows),
          'ticks',sum(r['result']=='timeout' for r in rows),'timeouts',flush=True)
    if path:
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    for name,table in tables(rows):
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(table),bool(path))
        print(name,len(table),len(table[0]),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','test','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args=parser.parse_args()
    if args.action!='verify' and not args.raw:
        parser.error('Pass a scratch directory with --raw')
    if args.jobs<1:
        parser.error('Expected at least one worker')
    if args.action=='train':
        study.fit(args.raw.resolve(),args.jobs)
    else:
        models=study.fit()
        if args.action=='test':
            study.play(args.raw.resolve(),args.jobs,'test',TEST,models)
        report(None if args.action=='verify' else args.raw/f'{TEST[0][1]}.gz',models=models)

"""Paired, single-change comparisons against frozen Adaptive Counterplay."""
import argparse
import gzip
from pathlib import Path

import adaptive_referee as ref
import counter_trials as study
from counter_trials import ARMS, BASE, MODES, RIVALS, TEST, common, ix

FIELD=tuple(study.parent.CONTROLS['escape'])


def annotate(raw):
    log=raw['sample'].get('counters',[])
    decisions={x[0]:x[1:] for x in log}
    estimates=raw['sample']['estimates']
    # The stair wrapper bypasses the policy while the target is out of view.
    stairs=raw.get('stairs') or {}
    hidden=set()
    for start,stop in zip(stairs.get('lost',[]),[*stairs.get('regained',[]),raw['ticks']]):
        hidden.update(range(start,stop))
    ticks=[t for t in range(raw['ticks']) if t not in hidden]
    if len(estimates)!=len(ticks) or len(log)!=len(decisions) or not decisions.keys()<=set(ticks):
        raise ValueError('Missing estimate or repeated decision')
    paused=False
    behind=pauses=resumes=falseStarts=0
    for t,lead in zip(ticks,estimates,strict=True):
        reply,cycle,protect,stop,offense,recorded=decisions.get(t,(0,0,0,0,0,lead))
        if lead!=recorded or (stop and (protect or offense)):
            raise ValueError('Inconsistent decision trace')
        if raw['arm']=='confirm' and protect and not (reply and cycle):
            raise ValueError('Unconfirmed prayer switch')
        behind=behind+1 if (reply or cycle) and lead<=-10 else 0
        expected=raw['arm'] in ('reserve','reserveSplit') and (behind>=5 or (paused and lead<0))
        if bool(stop)!=expected:
            raise ValueError('Unexpected suspension')
        if stop and not paused:
            pauses+=1
            # True reserves are Referee-only, never read by the fighters.
            f=raw['sample']['frames'][t]
            falseStarts+=int(ref.rf.reserve(f)>-10)
        if paused and not stop:
            resumes+=1
        paused=bool(stop)
    return dict(pauses=pauses,resumes=resumes,falseStarts=falseStarts,
                inactive=sum(x[4] for x in log),offensive=sum(x[5] for x in log),
                both=sum(x[3]*x[5] for x in log),firstPause=next((x[0] for x in log if x[4]),-1))


def score(group):
    result=ref.score(group)
    for k in ('pauses','resumes','falseStarts','inactive','offensive','both'):
        result[k]=sum(r[k] for r in group)
        result[k+'Starts']=sum(r[k]>0 for r in group)
    return result


def tables(rows):
    scores,changes,effects=[],[],[]
    for cell in (*MODES,*study.bt.CELLS):
        selected=[r for r in rows if r['cell'].startswith(cell)]
        for rival in ('adaptive','field',*FIELD):
            group=[r for r in selected if (r['rival'] in FIELD if rival=='field' else r['rival']==rival)]
            groups={a:[r for r in group if r['arm']==a] for a in ARMS}
            baseline=score(groups['adaptive'])
            for a,g in groups.items():
                result=score(g) if a!='adaptive' else baseline
                label=dict(cell=cell,rival=rival,arm=a)
                scores.append(dict(**label,**result))
                if a!='adaptive':
                    delta={k:None if v is None or baseline[k] is None else round(v-baseline[k],5)
                           for k,v in result.items() if k not in ('low','high')}
                    changes.append(dict(**label,**delta))
                    effects.append(dict(**label,**ref.paired(g,groups['adaptive'])))
    return [('scores',scores),('differences',changes),('paired',effects)]


def extract(path,models):
    sides={m:{**RIVALS[m],**models[m]} for m in MODES}
    return ref.extract(path,sides,design=TEST,arms=ARMS,control='adaptive',
                       challengers=ARMS[1:],annotate=annotate)


def report(path=None,models=None,dest=BASE):
    if models is None:
        models=study.fit(dest=dest)
    rows=extract(path,models) if path else common.read(dest)
    ref.verify(rows,models,design=TEST,rivals=RIVALS,tracked=ARMS)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',
          sum(r['ticks'] for r in rows),'ticks',sum(r['result']=='timeout' for r in rows),'timeouts',flush=True)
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

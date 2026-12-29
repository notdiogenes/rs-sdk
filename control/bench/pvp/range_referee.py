"""Reversal vs learned freeze positioning. Test receipts never enter selection."""
import argparse
import gzip
import json
from pathlib import Path

import range_study as study
import reversal_referee as previous
from range_study import BASE, MODES, OPTIONS, CONTEXTS, MARGINS, common, ix

ARMS = ('reversal','range')


def prefix(raw):
    return 'reversal', next(iter(raw['sample'].get('rangeMoves', [])),None)


def annotate(raw, plan):
    ledger = raw['sample']
    frames = ledger['frames']
    row = previous.annotate(raw,plan['reversal'])
    moves = ledger.get('rangeMoves',[])
    t,staff,behind,option = ledger.get('rangeChoice',[-1,-1,-1,'base'])
    if moves!=sorted(set(moves)) or moves and not 0<=t<=moves[0]<=moves[-1]<raw['ticks']:
        raise ValueError('Invalid option history')
    stairs = raw.get('stairs') or {}
    hidden = set()
    for start,end in zip(stairs.get('lost',[]),[*stairs.get('regained',[]),raw['ticks']]):
        hidden.update(range(start,end))
    visible = [i for i in range(raw['ticks']) if i not in hidden]
    if t>=0:
        table = plan['frozenRange']
        if (staff not in (0,1) or behind not in (0,1) or t>=raw['ticks']
            or option!=table[CONTEXTS[staff]][MARGINS[behind]] or
            t in hidden or int(ledger['estimates'][visible.index(t)]<-10)!=behind):
            raise ValueError('Option differs from frozen model')
    def gap(f):
        return max(abs(f[0]-f[2]),abs(f[1]-f[3]))
    for j in moves:
        ticks = 10 if option=='patient' else 4
        seen = [i for i in visible if i<=j]
        if (option=='base' or j in hidden or len(seen)<ticks or any(frames[i][7]!=8 for i in seen[-ticks:])
            or not 1<=gap(frames[j])<=9):
            raise ValueError('Option without visible protection')
    held = {i for i,f in enumerate(frames) if i not in hidden and f[4]>0 and gap(f)>1}
    side = raw['side']
    def free_damage(i):
        return sum(d for tick,d in raw['landed'][i] if tick-1 in held)
    row.update(choiceTick=t,staff=staff,behind=behind,option=OPTIONS.index(option),
               firstMove=moves[0] if moves else -1,moves=len(moves),
               stepOut=sum(gap(frames[j])==1 for j in moves),heldOutside=len(held),
               outsideDamage=free_damage(side),outsideTaken=free_damage(1-side))
    return row


def extract(folder,name,spec,models):
    roster = {}
    for mode, pair in models.items():
        rivals = dict(champion=study.OLD[mode], **study.prior.parent.opponents(mode))
        rivals.update({k:v.get('rivalPolicy',ix.V9) for k,v in study.prior.rivals(mode,True).items()})
        rivals.update({k:rivals['adaptive'] if k in ('double','late') else dict(pressure={})
                       for k in previous.RUNNERS})
        roster[mode] = dict(rivals, **pair)
    cells = {s+j:c[:-2] for c,s,n in spec for j in range(n)}
    def record(a):
        return annotate(a,models[cells[a['seed']]][a['arm']]['pressure'])
    rows = previous.ref.extract(folder/name/f'{spec[0][1]}.gz',roster,design=spec,arms=ARMS,
                    control='reversal',challengers=('range',),match_prefix=prefix,annotate=record,
                    turn_rivals=('turn','double','feint',*previous.TURNS))
    for row in rows:
        row['panel'] = name
    return rows


def check(rows,name,spec,models):
    previous.base.check(rows,name,spec,models,schedule=study.schedule,tracked=ARMS)
    pending = {}
    for r in rows:
        key = r['seed'],r['side'],r['rival']
        if (not 0<=r['stepOut']<=r['moves']<=r['ticks'] or
            not 0<=r['heldOutside']<=r['ticks'] or
            r['outsideDamage']>r['dealt'] or r['outsideTaken']>r['taken']):
            raise ValueError('Impossible spacing counts')
        if r['arm']=='reversal':
            if r['moves'] or r['choiceTick']!=-1:
                raise ValueError('Changed Reversal')
            pending[key] = r
            continue
        other = pending.pop(key)
        if r['moves']:
            if not 0<=r['choiceTick']<=r['firstMove']<r['ticks'] or not r['option']:
                raise ValueError('Activation without a decision')
        elif any(r[k]!=v for k,v in other.items() if k not in ('arm','choiceTick','staff','behind','option')):
            raise ValueError(('Changed before triggering',key))
    if pending:
        raise ValueError('Missing paired start')


def score(rows):
    result = previous.score(rows)
    def total(k):
        return sum(r[k] for r in rows)
    n = len(rows)
    result.update(decisions=sum(r['choiceTick']>=0 for r in rows),
                  moveStarts=sum(r['moves']>0 for r in rows), stepStartsRange=sum(r['stepOut']>0 for r in rows),
                  gapOrders=total('moves'),stepsOut=total('stepOut'))
    for k in ('heldOutside','outsideDamage','outsideTaken','endHP','endPrayer','rivalHP','rivalPrayer'):
        result[k+'Mean'] = common.rate(total(k),n)
    result['outsideNetMean'] = common.rate(total('outsideDamage')-total('outsideTaken'),n)
    return result


def panels(rows):
    for cell in (*MODES,*ix.CELLS):
        subset = [r for r in rows if r['cell'].startswith(cell)]
        for name in ('turns','direct','field','runners'):
            part = [r for r in subset if ('runners' if r['panel'] in study.RACES else r['panel'])==name]
            if not part:
                continue
            if name=='turns':
                yield name,cell,'timings',[r for r in part if r['rival'] in previous.TURNS],ARMS
            else:
                yield name,cell,'all',part,ARMS
            if name!='direct':
                for rival in sorted({r['rival'] for r in part}):
                    yield name,cell,rival,[r for r in part if r['rival']==rival],ARMS


def report(folder=None):
    study.audit()
    models = study.fit()
    saved = common.read(BASE) if not folder else None
    rows = []
    for name,spec in study.groups():
        batch = (extract(folder,name,spec,models) if folder else
                 [r for r in saved if r['panel']==name])
        check(batch,name,spec,models)
        print('Verified',name,len(batch),flush=True)
        rows.extend(batch)
    if saved is not None and rows!=saved:
        raise ValueError('Unscheduled results')
    if folder:
        (BASE/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    output = previous.base.tables(rows,groups_for=panels,measure=score,candidate='range')
    for name,data in output.items():
        ix.write_or_check(BASE/(name+'.csv'),common.csv_bytes(data),bool(folder))
    summary = dict(safety=50,starts=len(rows),seeds=len({r['seed'] for r in rows}),
                   ticks=sum(r['ticks'] for r in rows),timeouts=sum(r['result']=='timeout' for r in rows))
    ix.write_or_check(BASE/'study.json',(json.dumps(summary,indent=2)+'\n').encode(),bool(folder))
    print(summary,flush=True)
    return summary


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','run','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args = parser.parse_args()
    if (args.action!='verify')!=bool(args.raw) or args.jobs < 1:
        parser.error('Use a fresh --raw directory for training and simulation, and positive --jobs.')
    if args.action=='train':
        study.audit()
        study.fit(args.raw.resolve(),args.jobs)
    else:
        if args.action=='run':
            study.audit()
            study.run(args.raw.resolve(),args.jobs)
        report(args.raw.resolve() if args.raw else None)

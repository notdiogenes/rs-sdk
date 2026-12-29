"""Apply the released v9 qualification gates and compare matched contemporary controls."""
import argparse
import gzip
import json
from pathlib import Path

import interceptor_v10 as historical
import mode_intercept_referee as metrics
import fixed_pursuit as trial
from field_overlap import compare as compare_field
from fixed_pursuit import ARMS, BASE, GATE, LEGACY, MODES, ix, study
from mode_intercept_referee import RUNNERS, EXTRA, common, ref


def prefix(raw):
    events=raw['sample']
    changes=[*events.get('breaks',[]),*(raw.get('stairs') or {}).get('reengage',[])]
    if raw['arm']=='fixed':
        return 'reserveSplit',min(changes,default=None)
    return 'adaptive',min([*changes,*(e[0] for e in events.get('counters',[]))],default=None)


def annotate(raw):
    start={'immediate':1,'short':12,'reactive':24}.get(raw['rival'].split('/')[0])
    return metrics.annotate(raw,start,legacy=raw['arm']=='v9')


CONTROLS=('reserveSplit','previous')


def groups():
    yield 'controls',LEGACY['field'],True
    for panel,spec in LEGACY.items():
        yield panel,spec,True
    for group in study.GROUPS:
        yield group,trial.blocks(group),False


def extract_one(path,panel,spec,legacy):
    if legacy:
        actual='field' if panel=='controls' else panel
        rivals={g['rival'] for g in trial.legacy(actual,spec[0][0],spec[0][1],1)[0]}
        pool={m:{**dict.fromkeys(rivals,ix.V9),'v9':ix.V9,**trial.models(m)} for m in MODES}
        rows=ref.extract(path,pool,design=spec,arms=CONTROLS if panel=='controls' else GATE,control=None,challengers=(),annotate=annotate)
    else:
        pool={m:{**p,**{k:p['adaptive'] if k in ('double','late') else dict(pressure={})
                       for k in (*RUNNERS,*EXTRA)}} for m in MODES for p in [trial.models(m)]}
        rows=ref.extract(path,pool,design=spec,arms=ARMS,control='adaptive',challengers=ARMS[1:],
                         annotate=annotate,turn_rivals=('double','turn'),match_prefix=prefix)
    for r in rows:
        r['panel']=('gate-' if legacy else '')+panel
    return rows


def extract(folder):
    rows=[]
    for panel,spec,legacy in groups():
        path=(folder/'gate' if legacy and panel!='controls' else folder)/panel/f'{spec[0][1]}.gz'
        batch=extract_one(path,panel,spec,legacy)
        print(panel,len(batch),flush=True)
        rows.extend(batch)
    return rows


def fixtures():
    for panel,spec,legacy in groups():
        for c,s,n in spec:
            if panel=='controls':
                games,nets=trial.field_controls(c,s,n)
            else:
                games,nets=(trial.legacy if legacy else trial.schedule)(panel,c,s,n)
            kit=dict(ix.GOONDELF,deep=True,deathmatch=c.startswith('deathmatch'),studyLevel=int(c[-2:]))
            if any(nets[a]!=nets[games[0]['candidate']] for a in {g['candidate'] for g in games}):
                raise ValueError('Mismatched network weights')
            for g in games:
                if g['gear']!=[kit,kit] or g['safety']!=50:
                    raise ValueError('Unmatched kit or safety')
                yield ('gate-' if legacy else '')+panel,c,g['seed'],g['rival'],g['side'],g['candidate']


def validate(rows):
    pairs={}
    for r,expected in zip(rows,fixtures(),strict=True):
        actual=tuple(r[k] for k in ('panel','cell','seed','rival','side','arm'))
        if (actual!=expected or r['ticks']<=0 or r['result'] not in ('ko','draw','exit','logout','timeout')
                or r['win']+r['dead']!=int(r['result']=='ko')
                or r['accepted']!=int(r['result']=='logout')
                or r['accepted'] and not (r['stairs'] and r['requests'])
                or r['movedWin']>r['win'] or not 0<=r['caughtAfter']<=r['moved']<=r['reached']):
            raise ValueError(('Invalid start or outcome',actual))
        if r['panel'].startswith('gate-'):
            continue
        key=actual[:-1]
        pairs.setdefault(key,{})[r['arm']]=r
        if r['arm']=='fixed':
            if r['cell'].startswith('deathmatch') and dict(r,arm='previous')!=pairs[key]['previous']:
                raise ValueError(('Changed Deathmatch policy',key))
            if not (r['breakTicks'] or r['reentry']) and dict(r,arm='reserveSplit')!=pairs[key]['reserveSplit']:
                raise ValueError(('Inactive pursuit changed behavior',key))
            del pairs[key]
    if pairs:
        raise ValueError('Unmatched starts')
    ref.verify_ledger(rows,ARMS)


def comparisons(rows,legacy):
    for cell in (*MODES,*ix.CELLS):
        pool=[r for r in rows if r['cell'].startswith(cell)]
        if legacy:
            for panel in LEGACY:
                names={'gate-'+panel}
                if panel=='field':
                    names.add('gate-controls')
                chunk=[r for r in pool if r['panel'] in names]
                if not chunk:
                    continue
                arms=(*GATE,*CONTROLS) if panel=='field' else GATE
                yield panel,cell,'all',chunk,arms
                if panel!='direct':
                    for rival in sorted({r['rival'] for r in chunk}):
                        yield panel,cell,rival,[r for r in chunk if r['rival']==rival],arms
        else:
            for rival in ('adaptive','runners',*RUNNERS,*EXTRA):
                subset=[r for r in pool if (r['rival'] in RUNNERS if rival=='runners' else r['rival']==rival)]
                yield 'current',cell,rival,subset,ARMS


def tables(rows,legacy):
    scores,deltas,paired=[],[],[]
    for panel,cell,rival,chunk,arms in comparisons(rows,legacy):
        groups={a:[r for r in chunk if r['arm']==a] for a in arms}
        results={a:metrics.score(g) for a,g in groups.items()}
        label=dict(panel=panel,cell=cell,rival=rival)
        for a,data in results.items():
            scores.append(dict(**label,arm=a,**data))
        for a,base in results.items():
            if a=='fixed':
                continue
            change={k:None if v is None or base[k] is None else round(v-base[k],5)
                    for k,v in results['fixed'].items() if k not in ('low','high')}
            deltas.append(dict(**label,reference=a,**change))
            paired.append(dict(**label,reference=a,**metrics.previous.effects(groups['fixed'],groups[a])))
    return [('scores',scores),('differences',deltas),('paired',paired)]


def qualify(scores,rows):
    # Retain the exact historical definitions, relabeling the two participants.
    aliases={'v9':'adaptive','fixed':'interceptor'}
    data=[dict(r,arm=aliases[r['arm']]) for r in scores
          if r['arm'] in aliases and r['rival']=='all' and r['cell'] in ix.CELLS]
    decision=historical.qualify(data)
    for cell,checks in decision.items():
        if cell.startswith('escape') and 'runners' not in checks:
            raise ValueError('Missing Escape runner gate')
        checks['noTimeout'] = all(r['result']!='timeout' for r in rows
                                  if r['cell']==cell and r['arm']=='fixed')
    return dict(passed=all(all(x.values()) for x in decision.values()),
                targetDps=ix.go.TARGET,reference='v9',cells=decision)


def publish(dest,rows,legacy,write):
    if write:
        dest.mkdir(parents=True,exist_ok=True)
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    scores=None
    for name,table in tables(rows,legacy):
        if name=='scores':
            scores=table
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(table),write)
        print(dest.name,name,len(table),len(table[0]),flush=True)
    return scores


def report(folder=None):
    trial.audit()
    gate=BASE/'gate'
    rows=extract(folder) if folder else common.read(gate)+common.read(BASE)
    validate(rows)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',
          sum(r['ticks'] for r in rows),'ticks',sum(r['result']=='timeout' for r in rows),'timeouts',flush=True)
    modern=[r for r in rows if not r['panel'].startswith('gate-')]
    legacy=rows[:len(rows)-len(modern)]
    scores=publish(gate,legacy,True,bool(folder))
    ix.write_or_check(gate/"overlap.csv",common.csv_bytes(list(compare_field(legacy))),bool(folder))
    decision=qualify(scores,rows)
    print(decision,flush=True)
    publish(BASE,modern,False,bool(folder))
    for name,data in [('qualification',decision),('policies',{m:trial.models(m) for m in MODES})]:
        ix.write_or_check(BASE/(name+'.json'),(json.dumps(data,indent=2)+'\n').encode(),bool(folder))
    return decision
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=('run','reduce','verify'))
    p.add_argument('--raw',type=Path)
    p.add_argument('--jobs',type=int,default=5)
    args=p.parse_args()
    if args.action!='verify' and not args.raw:
        p.error('Specify --raw for new or archived engine traces')
    if args.jobs<1:
        p.error('Expected a positive worker count')
    if args.action=='run':
        trial.run(args.raw.resolve(),args.jobs)
    report(None if args.action=='verify' else args.raw)

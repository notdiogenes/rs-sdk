"""Compare separately trained ice policies with matched standard spellbook controls."""
import argparse
import gzip
import json
from itertools import combinations
from pathlib import Path

import ancient_study as ice
from ancient_study import BASE, SPELLS, br, bt, common, fr, ix, ref, rf, study

ARMS = (*br.ARMS,*SPELLS)
FIRST = 2000000000
PANELS = dict(direct=6,turn=4,south=6,field=3,challenge=4,previous=4,againstCombined=12)


def cases():
    for p,c,b,s,_ in br.cases(FIRST):
        yield p,c,b,s,PANELS[p]


def audit():
    fr.audit()
    old = [(s,n) for _,_,_,s,n in fr.cases()]
    old.extend((s,n) for phase in (0,1) for _,s,n in study.design(phase))
    train = [(s,n) for phase in (0,1) for _,s,n in ice.design(phase)]
    new = [(s,n) for _,_,_,s,n in cases()]
    ix.audit(old+[(1990000000,2)]+train+new)
    if any(s<1990100000 or s+n>FIRST for s,n in train) or any(s<FIRST for s,n in new):
        raise ValueError('Wrong seed range')


def run(folder,jobs):
    audit()
    frozen = ice.fit()
    for p in PANELS:
        block = [(c,s,n) for panel,c,_,s,n in cases() if p==panel]
        path,games = bt.batch(folder,p,block,lambda *a:br.schedule(p,*a,frozen),jobs)
        print('Finished',p,len(games),path.name,flush=True)


def annotate(raw):
    i = raw['side']
    f = raw['sample']['frames']
    spells = raw['arm'] in SPELLS
    rolls = ice.check_ice(raw,raw['arm']) if spells else [
        a for a in raw['rolls'] if a['side']==i and a['style']=='bind']
    accurate = [a for a in rolls if a['accurate']]
    starts = [t for t in range(1,len(f)) if f[t][4]>0 and f[t-1][4]<=0]
    missing = set()
    if spells:
        # A single visible graphic slot can omit a strike. Keep these gaps,
        # but never accept an ice graphic without a matching accurate roll.
        expected = {a['tick']+1 for a in accurate}
        shown = {t for t,b in enumerate(f) if b[22]}
        missing = expected-shown
        if shown-expected:
            raise ValueError(('Ice impact mismatch',raw['seed']))
        if any(f[t][22]!=(24 if raw['arm']=='blitz' else 32) for t in range(len(f)) if f[t][22]):
            raise ValueError('Wrong ice graphic')
    return dict(missingGraphic=len(missing),unseenHold=sum(t-i in missing for t in starts),
                freezeRolls=len(rolls),freezeAccurate=len(accurate),fresh=len(starts),
                protectedFreeze=sum(a['protected'] for a in rolls),
                protectedHolds=sum(f[t][7]==32 for t in starts),
                protectedTicks=sum(f[t][4]+1 for t in starts if f[t][7]==32),
                natural=sum(t+f[t][4]<len(f) and f[t+f[t][4]-1][4]==1 for t in starts),
                immuneHits=sum(f[a['tick']][4]>-5 for a in accurate))


def reduce_panel(panel,path):
    return br.reduce_panel(panel,path,annotate=annotate,tracked=(*fr.TRACKED,*SPELLS),arms=ARMS,fixtures=cases)


def validate(rows,policies):
    rf.validate(rows,ARMS,cases,lambda *args:br.schedule(*args,policies),dm_exempt=('prior','blue',*SPELLS))
    for r in rows:
        if not (r['fresh']==r['holds']<=r['freezeAccurate']<=r['freezeRolls']==r['casts']):
            raise ValueError(('Hold ledger',r['seed']))
        if r['arm'] in SPELLS and r['holds'] and r['duration']!=(23 if r['arm']=='blitz' else 31):
            raise ValueError('Wrong first timer')
        if r['arm'] in SPELLS and r['spellRolls']!=r['freezeRolls']:
            raise ValueError('Mixed spellbooks')


def freeze_metrics(group):
    def total(key):
        return sum(r[key] for r in group)
    n = len(group)
    holds = total('holds')
    return dict(starts=n,casts=total('casts'),accurate=total('freezeAccurate'),
                accuracyPct=common.rate(total('freezeAccurate'),total('casts'),100),
                missingGraphic=total('missingGraphic'),unseenHold=total('unseenHold'),
                holds=holds,heldTicks=total('held'),heldPerStart=common.rate(total('held'),n),
                castsPerStart=common.rate(total('casts'),n),protected=total('protectedFreeze'),
                accurateWhileHeldOrImmune=total('immuneHits'),
                protectedAtStart=total('protectedHolds'),
                protectedDuration=common.rate(total('protectedTicks'),total('protectedHolds')),
                startsHeld=sum(r['holds']>0 for r in group),
                firstSwing=common.rate(total('swing'),n),followDamage=total('outgoing'),
                opponentMealsDuringFirstHold=total('ate'),wins=total('win'),deaths=total('dead'),
                cleanExits=sum(r['result']=='exit' and r['enemyExit'] for r in group),
                draws=sum(r['result']=='draw' for r in group),timeouts=sum(r['result']=='timeout' for r in group))


def freeze_table(rows):
    for panel in PANELS:
        for cell in ('escape','deathmatch',*study.CELLS):
            for arm in ARMS:
                g = [r for r in rows if r['panel']==panel and r['arm']==arm and r['cell'].startswith(cell)]
                if g:
                    yield dict(panel=panel,cell=cell,arm=arm,**freeze_metrics(g))


def deltas(rows):
    scores = list(common.group_rows(rows,metrics=rf.metrics))
    by = {(s['panel'],s['cell'],s['arm']):s for s in scores}
    for s in scores:
        if s['arm'] not in SPELLS:
            continue
        for baseline in ('combined','prior','blue','blitz'):
            if baseline==s['arm']:
                continue
            b = by[s['panel'],s['cell'],baseline]
            yield dict(reference=baseline,**{k:v if k in ('panel','cell','arm') else
                       None if v is None or b[k] is None else round(v-b[k],5) for k,v in s.items()})


def primary_cases():
    for p,c,b,s,n in cases():
        if p!='againstCombined':
            yield p,c,b,s,n


def report(folder=None,dest=BASE):
    audit()
    policies = ice.fit(dest=dest)
    if folder:
        rows = []
        for j,p in enumerate(PANELS):
            chunk = reduce_panel(p,folder/f'{FIRST+100000*j}.gz')
            rows.extend(chunk)
            print(p,len(chunk),flush=True)
    else:
        rows = common.read(dest)
    validate(rows,policies)
    print('Verified',len(rows),'starts',len({r['seed'] for r in rows}),'seeds',sum(r['ticks'] for r in rows),'ticks')
    if folder:
        (dest/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))

    def save(name,table):
        data = list(table)
        ix.write_or_check(dest/(name+'.csv'),common.csv_bytes(data),bool(folder))
        print(name,len(data),flush=True)

    primary = [r for r in rows if r['panel']!='againstCombined']
    save('summary',ref.by_mode(primary,ARMS))
    save('levels',(dict(level=level,**g) for level in ('22','30')
                   for g in ref.by_mode([r for r in primary if r['cell'].endswith(level)],ARMS)))
    save('summary-paired',ref.aggregate_effects(primary,arms=ARMS,fixtures=primary_cases))
    save('freezes',freeze_table(rows))
    save('seats',(dict(side=i,**g) for i in (0,1)
                  for g in freeze_table([r for r in rows if r['side']==i and r['panel']=='south'])))
    save('deltas',deltas(rows))
    save('sensitivity',ref.sensitivity(rows))
    for name,table in rf.tables(rows,ARMS,cases,list(combinations(ARMS,2))):
        save(name,table)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('train','test','reduce','verify'))
    parser.add_argument('--raw',type=Path)
    parser.add_argument('--jobs',type=int,default=5)
    args = parser.parse_args()
    if args.action!='verify' and not args.raw:
        parser.error('Supply a scratch directory with --raw')
    if args.jobs<1:
        parser.error('Expected at least one worker')
    if args.action=='train':
        audit()
        ice.fit(args.raw.resolve(),jobs=args.jobs)
    else:
        if args.action=='test':
            run(args.raw.resolve(),args.jobs)
        report(None if args.action=='verify' else args.raw)

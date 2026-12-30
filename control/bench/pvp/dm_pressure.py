"""Learn a Deathmatch attack policy with paired full-fight rewards."""
import argparse
import gzip
import json
from collections import defaultdict
from itertools import combinations
from pathlib import Path

import numpy as np

import frozen_range_v11 as released
import ice_duel_referee as ice
import sustained_referee as standard
from frozen_range_v11 import MODELS, bt, common, ix, teams

BASE = released.BASE.parent/'dm-pressure'
DM = ('deathmatch22','deathmatch30')
FIT = bt.blocks(2146400000,16,DM)
SECOND = bt.blocks(2146410000,16,DM)
THIRD = bt.blocks(2146420000,24,DM)
VALID = bt.blocks(2146500000,40,DM)
TEST = bt.blocks(2146600000,256)
TUNE = bt.blocks(2146700000,32,DM)
RETEST = bt.blocks(2146900000,192)
RIVALS = {mode: dict(interceptor=teams.V10, frozen=plan) for mode,plan in MODELS.items()}


def options():
    original = MODELS['deathmatch']
    p = original['pressure']

    def variant(spacing=True, **change):
        pressure = dict(p, ice=dict(p['ice'], **change))
        if not spacing:
            del pressure['frozenRange']
        return dict(original, pressure=pressure)

    return dict(control=original, instant=variant(guard=1), two=variant(guard=2),
                three=variant(guard=3), always=variant(guard=0),
                under=variant(guard=1, under=True), stick=variant(False, guard=1),
                close=variant(False,guard=1,duel=dict(prayer='distance',close=True)),
                trade=variant(guard=1,displayTicks=0), blitz=variant(guard=1,spell='blitz'),
                hold=variant(guard=1,duel=dict(prayer='distance',tank=True)),
                late=variant(guard=9))


def schedule(cell, seed, count, pool):
    rivals = RIVALS[cell[:-2]]
    return teams.games_for(cell,seed,count,pool,
                           {name:dict(rivalPolicy=plan) for name,plan in rivals.items()})


def simulate(folder, name, spec, pool, jobs):
    return bt.batch(folder/name,name,spec,lambda c,s,n:schedule(c,s,n,pool),jobs)


def development(folder, name, spec, pool, jobs):
    if folder:
        path, games = simulate(folder, name, spec, pool, jobs)
        rows = [{k:v for k,v in r.items() if not k.startswith('opp')}
                for r in ice.measure(path, games)]
        BASE.mkdir(exist_ok=True)
        (BASE/f'{name}.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    else:
        rows = common.read(BASE,f'{name}.csv.gz')
    ice.duel.check(rows, spec, {'deathmatch':pool}, RIVALS)
    return rows


def rank(rows, pool):
    board = []
    for arm in pool:
        part = [r for r in rows if r['arm']==arm]
        stats = ice.score(part)
        attempts = stats['magicAttempts'] + stats['melee']
        dpa = sum(r['damage'] for r in part)/attempts
        # Reward both sustained pressure and damage per attack.
        value = stats['score'] + .1*stats['dps'] + .005*stats['netReserve'] + .05*dpa
        board.append(dict(arm=arm, value=round(value,6), damagePerAttack=round(dpa,5), **stats))
    return sorted(board, key=lambda r:(r['timeouts'],-r['value'],r['arm']!='control'))


def contact(guard=1, prayer='distance', counter=None, displayTicks=3, under=False, **change):
    plan = options()['close']
    p = plan['pressure']
    cast = dict(p['ice'],guard=guard,displayTicks=displayTicks,under=under,
                duel=dict(close=True,prayer=prayer,**change))
    if counter:
        cast['counter'] = dict(cast['counter'],**counter)
    return dict(plan,pressure=dict(p,ice=cast))


def second():
    return dict(control=MODELS['deathmatch'], close=contact(),
                **{f'bait{i}':contact(bait=i) for i in (3,4,5,6,7)},
                **{f'guard{i}':contact(i) for i in (0,3,5,9)},
                weapon=contact(prayer='weapon'), mage=contact(prayer='magic'),
                counter=contact(counter=dict(bait=4,guard=1)), tank=contact(tank=True),
                plain=contact(displayTicks=0), step=contact(under=True))


def third():
    def predict(i):
        plan = contact(i)
        return dict(plan,pressure=dict(plan['pressure'],predictMelee=True))

    return dict(control=MODELS['deathmatch'],
                **{f'guard{i}':contact(i) for i in (2,3,4)},
                **{f'predict{i}':predict(i) for i in (2,3,4)},
                **{f'step{i}':contact(i,under=True) for i in (2,3,4)},
                tank3=contact(3,tank=True), plain3=contact(3,displayTicks=0),
                cycle3=contact(3,counter=dict(guard=3)))

SCREENS = (('fit', FIT, options), ('second', SECOND, second), ('third', THIRD, third))


def finalists(results):
    pool = dict(control=MODELS['deathmatch'])
    for ((name, _, build), rows), count in zip(results, (1, 2, 3), strict=True):
        arms = build()
        added = 0
        for item in rank(rows, arms):
            key = item['arm']
            if arms[key] in pool.values():
                continue
            pool[name+'_'+key] = arms[key]
            added += 1
            if added == count:
                break
    return pool


def choose(rows, pool, offense=False):
    eligible = set(pool)
    for foe in RIVALS['deathmatch']:
        table = {s['arm']:s for s in rank([r for r in rows if r['rival']==foe], pool)}
        base = table['control']
        for name, s in table.items():
            if name!='control' and (s['wins'] < base['wins'] or s['timeouts'] or
                    s['dps'] <= base['dps'] or s['damagePerAttack'] <= base['damagePerAttack']):
                eligible.discard(name)
    board = [s for s in rank(rows,pool) if s['arm'] in eligible]
    if offense:
        board.sort(key=lambda s:-s['dps'])
    return board[0]['arm']


def boards(name, rows, pool):
    for rival in ('all',*RIVALS['deathmatch']):
        for item in rank([r for r in rows if rival=='all' or r['rival']==rival],pool):
            yield dict(stage=name,rival=rival,**item)


def train(folder=None,jobs=1):
    results = []
    for stage in SCREENS:
        name, design, build = stage
        results.append((stage, development(folder,name,design,build(),jobs)))
    pool = finalists(results)
    print('Validating',list(pool),flush=True)
    rows = development(folder,'valid',VALID,pool,jobs)
    name = choose(rows,pool)
    print('Selected', name,flush=True)
    model = dict(MODELS,deathmatch=pool[name])
    board = [r for (stage, _, build), data in results for r in boards(stage,data,build())]
    board.extend(boards('valid',rows,pool))
    ix.write_or_check(BASE/'selection.csv',common.csv_bytes(board),bool(folder))
    ix.write_or_check(BASE/'policies.json',(json.dumps(model,indent=2)+'\n').encode(),bool(folder))
    return model


def candidates():
    return dict(control=MODELS['deathmatch'], step4=contact(4,under=True),
                early=contact(), earlyStep=contact(under=True),
                staff2=contact(bait=5,staffTicks=2),
                staff3=contact(bait=5,staffTicks=3),
                staff4=contact(bait=5,staffTicks=4),
                quick=contact(bait=4,staffTicks=3),
                staffStep=contact(bait=5,staffTicks=3,under=True),
                wait=contact(4,bait=5,staffTicks=3,under=True))

DESIGNS = {'test':TEST, 'confirm':RETEST}


def followup(folder=None,jobs=1):
    base = BASE/'confirm'
    if folder:
        base.mkdir(exist_ok=True)
    pool = candidates()
    rows = development(folder,'tune',TUNE,pool,jobs)
    names = dict(timed=choose(rows,pool),early=choose(rows,pool,offense=True))
    print('Follow-up policies',names,flush=True)
    models = {k:dict(MODELS,deathmatch=pool[name]) for k,name in names.items()}
    ix.write_or_check(base/'selection.csv',common.csv_bytes(list(boards('tune',rows,pool))),bool(folder))
    ix.write_or_check(base/'policies.json',(json.dumps(models,indent=2)+'\n').encode(),bool(folder))
    return models


def audit():
    import wilderness_referee as previous
    previous.audit([bt.blocks(2145800000,128), *released.PANELS.values(),
                    *(s for _,s,_ in SCREENS), VALID, TEST, TUNE, RETEST])


def roster(models,mode):
    return dict(control=MODELS[mode],**{k:plan[mode] for k,plan in models.items()})


def match(models,cell,seed,count):
    return schedule(cell,seed,count,roster(models,cell[:-2]))


def benchmark(folder,models,jobs,panel):
    for model in models.values():
        if model['escape'] != MODELS['escape'] or model['deathmatch']==MODELS['deathmatch']:
            raise ValueError('Need a new Deathmatch policy and the exact v11 Escape policy')
    path, games = bt.batch(folder/panel,panel,DESIGNS[panel],lambda *a:match(models,*a),jobs)
    print('Completed',len(games),path,flush=True)


def coverage(raw):
    # Measured after attack rolls, independent of whether a hit splashed.
    occupied = set()
    for hit in raw['rolls']:
        if hit['side']==raw['side']:
            start = hit['tick']
            delay = 4 if hit['style']=='melee' else 5
            occupied.update(range(start,min(start+delay,raw['ticks'])))
    return len(occupied)


def extract(folder,models,panel):
    design = DESIGNS[panel]
    cells = {s+i:c for c,s,n in design for i in range(n)}
    lineup = {m:dict(RIVALS[m],**roster(models,m)) for m in MODELS}

    def annotate(raw):
        plan = lineup[cells[raw['seed']][:-2]][raw['arm']]['pressure']
        return dict(released.referee.annotate(raw,plan),covered=coverage(raw))

    path = folder/panel/f'{design[0][1]}.gz'
    rows = released.historical.ref.extract(path,lineup,design=design,arms=('control',*models),
                                       control=None,challengers=(),annotate=annotate)
    for r in rows:
        r['panel']=panel
    return rows


def check(rows,models,panel):
    design = DESIGNS[panel]
    standard.check(rows,panel,design,models,
        schedule=lambda policies,_,*args:match(policies,*args),tracked=('control',*models))
    expected = {s+i:c for c,s,n in design for i in range(n)}
    pairs = {}
    for r in rows:
        key = r['seed'],r['side'],r['rival']
        if (r['cell']!=expected[r['seed']] or not 0<=r['covered']<=r['ticks'] or
            not 0<=r['stepOut']<=r['moves']<=r['ticks'] or
            not 0<=r['outsideDamage']<=r['dealt'] or not 0<=r['outsideTaken']<=r['taken'] or
            r['mutual'] and (not r['dead'] or r['win']) or
            r['utility']!=5*r['win']+4*int(r['cell'].startswith('escape') and not r['dead'])):
            raise ValueError(('Invalid fight',key))
        if r['arm']=='control':
            for arm in models:
                pairs[key,arm] = r
        else:
            base = pairs.pop((key,r['arm']))
            if r['cell'].startswith('escape') and dict(base,arm=r['arm'])!=r:
                raise ValueError(('Escape regression',key))
    if pairs:
        raise ValueError('Missing candidate')


def groups(rows,arms):
    for cell in (*MODELS,*ix.CELLS):
        section = [r for r in rows if r['cell'].startswith(cell)]
        for foe in ('all', *RIVALS['deathmatch']):
            group = [r for r in section if foe=='all' or r['rival']==foe]
            yield rows[0]['panel'],cell,foe,group,arms


def score(rows):
    stats = released.referee.score(rows)
    def total(k):
        return sum(r[k] for r in rows)
    n = len(rows)
    stats.update(attacksPerMinute=common.rate(total('attacks'),.4*total('ticks'),60),
                 cooldownPct=common.rate(total('covered'),total('ticks'),100),
                 meanDealt=common.rate(total('dealt'),n),
                 meanTaken=common.rate(total('taken'),n),
                 prayerUsed=common.rate(70*n-total('endPrayer'),n),
                 sharksUsed=common.rate(total('meals'),n),
                 enemySharksUsed=common.rate(total('rivalMeals'),n),
                 meanStock=common.rate(total('stock'),n),
                 meanRivalStock=common.rate(total('rivalStock'),n),
                 spellSharePct=common.rate(total('outMagic'),total('attacks'),100),
                 defendedPct=common.rate(total('outMagicProtected')+total('outMeleeProtected'),
                                         total('attacks'),100))
    return stats


def efficiency_intervals(rows,arms):
    # Both arms, seats and opponents travel together in a seed draw.
    keys = ('ticks','dealt','taken','attacks','covered')
    cells = defaultdict(lambda:defaultdict(lambda:np.zeros((2,len(keys)))))
    for r in rows:
        cells[r['cell']][r['seed']][arms.index(r['arm'])] += [r[k] for k in keys]
    rng = np.random.default_rng(235)
    samples = np.zeros((5000,2*len(keys)))
    for _, seeds in sorted(cells.items()):
        n = len(seeds)
        totals = np.array([v for _,v in sorted(seeds.items())]).reshape(n,-1)
        samples += rng.multinomial(n,np.full(n,1/n),size=len(samples)) @ totals

    def ratios(part):
        ticks,dealt,taken,attacks,covered = part.T
        return dict(netDps=(dealt-taken)/(.4*ticks),damagePerAttack=dealt/attacks,
                    attacksPerMinute=150*attacks/ticks,cooldownPct=100*covered/ticks)

    base,new = map(ratios,np.hsplit(samples,2))
    result = {}
    for k in new:
        bounds = np.quantile(new[k]-base[k],[.025,.975])
        result[k+'Low'],result[k+'High'] = [round(float(v),5) for v in bounds]
    return result


def tables(rows,models,*,groups_for=groups):
    scores, differences, paired = [], [], []
    for panel,cell,foe,group,arms in groups_for(rows,('control',*models)):
        labels = dict(panel=panel,cell=cell,rival=foe)
        data = {a:[r for r in group if r['arm']==a] for a in arms}
        measures = {a:score(part) for a,part in data.items()}
        scores.extend(dict(**labels,arm=a,**s) for a,s in measures.items())
        for ref,arm in combinations(arms,2):
            comparison = dict(**labels,reference=ref,candidate=arm)
            base = measures[ref]
            change = {k:None if v is None or base[k] is None else round(v-base[k],5)
                      for k,v in measures[arm].items() if k not in ('low','high')}
            differences.append(dict(**comparison,**change))
            ours,original = data[arm],data[ref]
            effects = standard.metrics.previous.effects(ours,original)
            effects.update(standard.rate_intervals(ours,original))
            effects.update(efficiency_intervals(original+ours,(ref,arm)))
            paired.append(dict(**comparison,**effects))
    return dict(scores=scores,differences=differences,paired=paired)


def report(models,panel,folder=None):
    base = BASE if panel=='test' else BASE/panel
    rows = extract(folder,models,panel) if folder else common.read(base)
    check(rows,models,panel)
    if folder:
        (base/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    result = tables(rows,models)
    for name,table in result.items():
        ix.write_or_check(base/f'{name}.csv',common.csv_bytes(table),bool(folder))
    print('Verified',len(rows),'fights',len({r['seed'] for r in rows}),'seeds',
          sum(r['ticks'] for r in rows),'ticks',flush=True)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--run',type=Path,help='Fit and benchmark in this scratch directory')
    source.add_argument('--score',type=Path,help='Rescore existing held-out fight logs')
    parser.add_argument('--jobs',type=int,default=1)
    args = parser.parse_args()
    audit()
    for panel in DESIGNS:
        selected = (dict(pressure=train(args.run,args.jobs)) if panel=='test'
                    else followup(args.run,args.jobs))
        if args.run:
            benchmark(args.run,selected,args.jobs,panel)
        report(selected,panel,args.run or args.score)

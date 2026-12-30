"""Frozen Range Arena qualification, using the published policy without refitting."""
import argparse
import gzip
import json
from pathlib import Path

import fixed_referee as historical
import range_referee as referee
import team_study as teams
from range_study import BASE as SOURCE, MODES, bt, common, ix

BASE = SOURCE.parent/'frozen-range-v11'
MODELS = {m: p['range'] for m,p in json.loads((SOURCE/'policies.json').read_text()).items()}
PANELS = {
    'interceptor': bt.blocks(2146000000,256),
    'field': bt.blocks(2146100000,32),
    'direct': bt.blocks(2146200000,128),
    'south': bt.blocks(2146300000,16,ix.CELLS[::2]),
}


def audit():
    import wilderness_referee as previous
    previous.audit([bt.blocks(2145800000,128), *PANELS.values()])


def schedule(panel,cell,seed,count):
    model = MODELS[cell[:-2]]
    if panel == 'interceptor':
        return bt.games_for(cell,seed,count,dict(range=model),
                            dict(interceptor=dict(rivalPolicy=teams.V10)))
    games,nets = ix.schedule(panel,cell,seed,count,dict(v9=ix.V9, range=model))
    for game in games:
        game['encounter']['recordResources'] = True
    return games,nets


def run(folder,jobs):
    audit()
    for name,design in PANELS.items():
        path,games = bt.batch(folder/name,name,design,lambda *a: schedule(name,*a),jobs)
        print('Completed',name,len(games),path,flush=True)


def extract(folder,panel):
    design = PANELS[panel]
    path = folder/panel/f'{design[0][1]}.gz'
    cells = {s+i:c for c,s,n in design for i in range(n)}
    rivals = {g['rival'] for g in schedule(panel,design[0][0],1,1)[0]}
    roster = {m:dict(dict.fromkeys(rivals,ix.V9),interceptor=teams.V10,v9=ix.V9,range=MODELS[m])
              for m in MODES}

    def annotate(raw):
        pressure = MODELS[cells[raw['seed']][:-2]]['pressure'] if raw['arm']=='range' else dict(reversal=None)
        return referee.annotate(raw,pressure)

    rows = historical.ref.extract(path,roster,design=design,arms=('v9','range'),
                                  control=None,challengers=(),annotate=annotate)
    for r in rows:
        r['panel'] = panel
    return rows


def check(rows,panel):
    referee.previous.base.check(rows,panel,PANELS[panel],None,
        schedule=lambda _,*a:schedule(*a),tracked=('range',))
    for r in rows:
        if (r['arm']=='v9' and (r['moves'] or r['choiceTick']!=-1) or
            not 0<=r['stepOut']<=r['moves']<=r['ticks'] or
            r['mutual'] and (not r['dead'] or r['win']) or
            not 0<=r['outsideDamage']<=r['dealt'] or not 0<=r['outsideTaken']<=r['taken']):
            raise ValueError(('Invalid outcome',r['seed'],r['arm']))


def scorecards(rows):
    for panel in PANELS:
        starts = [r for r in rows if r['panel']==panel]
        for cell in ('all',*MODES,*ix.CELLS):
            for arm in ('range','v9'):
                group = [r for r in starts if r['arm']==arm and (cell=='all' or r['cell'].startswith(cell))]
                if group:
                    metrics = referee.score(group)
                    # The standard scorer assumes a single mode. Only Escape awards survival.
                    metrics['score'] = common.rate(sum(r['utility'] for r in group), 5*len(group))
                    yield dict(panel=panel,cell=cell,arm=arm,rival='all',**metrics)


def qualify(scores,rows):
    # The historical scorer expects the challenger under its original "fixed" label.
    def rename(data):
        return [dict(r,arm='fixed' if r['arm']=='range' else r['arm']) for r in data
                if r['panel']!='interceptor']
    old = historical.qualify(rename(scores),rename(rows))
    direct = next(r for r in scores if r['panel']=='interceptor' and r['cell']=='all')
    majority = direct['wins']*2 > direct['starts']
    timeouts = sum(r['result']=='timeout' for r in rows)
    return dict(passed=old['passed'] and majority and not timeouts,historical=old,
                v10Majority=majority,v10Wins=direct['wins'],v10Starts=direct['starts'],
                noTimeout=not timeouts,starts=len(rows),seeds=len({r['seed'] for r in rows}),
                ticks=sum(r['ticks'] for r in rows))


def report(folder=None):
    audit()
    if folder:
        BASE.mkdir(exist_ok=True)
        rows = []
        for name in PANELS:
            block = extract(folder,name)
            check(block,name)
            rows.extend(block)
            print('Verified',name,len(block),flush=True)
        (BASE/'starts.csv.gz').write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    else:
        rows = common.read(BASE)
        for name in PANELS:
            check([r for r in rows if r['panel']==name],name)
    scores = list(scorecards(rows))
    result = qualify(scores,rows)
    ix.write_or_check(BASE/'scores.csv',common.csv_bytes(scores),bool(folder))
    ix.write_or_check(BASE/'qualification.json',(json.dumps(result,indent=2)+'\n').encode(),bool(folder))
    print(result,flush=True)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',type=Path,help='Run local fights into this scratch directory, then score')
    parser.add_argument('--score',type=Path,help='Score a completed local run')
    parser.add_argument('--jobs',type=int,default=1)
    args = parser.parse_args()
    if args.run:
        run(args.run,args.jobs)
    report(args.run or args.score)

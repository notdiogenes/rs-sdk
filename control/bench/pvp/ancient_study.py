"""Real spellbook policy selection in the disposable local lockstep fixture."""
import gzip
import json
from pathlib import Path

import freeze_referee as fr
from freeze_referee import br, bt, common, rf, ix, ref, study

BASE = br.BASE.parent/'ancient-ice'
BLUE = json.loads((study.BASE/'policies.json').read_text())
SPELLS = ('blitz','barrage')


def model(mode,spell,guard=3,reserve=True,opener=True,under=True,reach=True):
    base = BLUE[mode]['blue']
    plan = dict(spell=spell,guard=guard,reserve=reserve,opener=opener,under=under,range=reach)
    return dict(base,pressure=dict(base['pressure'],ice=plan))


def options(mode,spell):
    variants = dict(pressure=(3,False,True,True,True), reserved=(3,True,True,True,True),
                    whip=(5,True,False,True,True), quick=(1,True,True,False,True),
                    cast=(0,True,True,False,True), contact=(5,True,True,True,False))
    if mode=='deathmatch':
        del variants['pressure']  # No chase cooldown reservation in this mode.
    return {spell+'_'+k:model(mode,spell,*v) for k,v in variants.items()}


def design(phase):
    return bt.blocks(1990100000+100000*phase,(4,12)[phase])


def schedule(cell,s,n,models):
    rivals = dict(combined=dict(rivalPolicy=bt.COMBINED),
                  interceptor=dict(rivalPolicy=rf.V10),whip=bt.REDS['whip'],
                  feint=bt.REDS['double'],back=dict(turnAt=15,panel='south'))
    games,nets = bt.games_for(cell,s,n,models[cell[:-2]],rivals)
    if cell.startswith('escape'):
        for g in list(games):
            if g['rival']!='back':
                continue
            for runner,prayer in [('short','reactive'),('immediate','melee'),('reactive','magic'),('reactive','melee')]:
                enc = dict(g['encounter'])
                enc.pop('turnAt')
                games.append(dict(g,encounter=enc,rival=runner+'/'+prayer,
                                  breakaway=dict(strategy='frontier',runner=runner,prayer=prayer)))
    return games,nets


def initial():
    return {m:{k:p for spell in SPELLS for k,p in options(m,spell).items()} for m in bt.MODES}


def training(folder,phase,models,jobs):
    return bt.batch(folder,'ice'+str(phase),design(phase),lambda *args:schedule(*args,models),jobs)


def check_ice(raw,spell):
    side = raw['side']
    f = raw['sample']['frames']
    attacks = [a for a in raw['rolls'] if a['side']==side and a['style']!='melee']
    blitz = spell=='blitz'
    cost = (2,2,3) if blitz else (4,2,6)
    if (f[0][23:26]!=[800,400,1200] or
        f[-1][23:26]!=[v-len(attacks)*k for v,k in zip(f[0][23:26],cost)] or
        any(a['style']!=spell or a['max']!=(26 if blitz else 30) for a in attacks) or
        any(r[26] not in (0,12871 if blitz else 12891) for r in f)):
        raise ValueError(('Spellbook, roll or rune mismatch',raw['seed'],spell,len(attacks),f[-1][22:]))
    return attacks


def receipt(phase,models,dest,folder,jobs):
    file = dest/('validate.csv.gz' if phase else 'fit.csv.gz')
    if folder:
        path,games = training(folder,phase,models,jobs)
        rows = list(ref.study.observations(path,games))
        with gzip.open(path) as src:
            for r,a in zip(rows,map(json.loads,src),strict=True):
                attacks = check_ice(a,r['arm'].split('_')[0])
                i = r['side']
                r.update(dealt=sum(d for _,d in a['landed'][i]),taken=sum(d for _,d in a['landed'][1-i]),
                         ice=len(attacks),accurate=sum(h['accurate'] for h in attacks))
    else:
        rows = common.read(dest,file.name)
    expected = (g for spec in design(phase) for g in schedule(*spec,models)[0])
    for r,g in zip(rows,expected,strict=True):
        key = g['seed'],g['side'],g['candidate'],g['rival']
        kit = dict(ix.GOONDELF,deep=True,deathmatch=r['cell'].startswith('deathmatch'),studyLevel=int(r['cell'][-2:]))
        if (key!=(r['seed'],r['side'],r['arm'],r['rival']) or g['gear']!=[kit,kit] or g['safety']!=50 or
            r['win']+r['dead']!=int(r['result']=='ko') or r['accurate']>r['ice'] or
            r['utility']!=5*r['win']+4*int(not kit['deathmatch'] and not r['dead'])):
            raise ValueError(('Unpaired training',key))
    if folder:
        file.write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))
    return rows


def ranking(rows,mode,models):
    results = ref.study.rank(rows,mode,models)
    for r in results:
        g = [a for a in rows if a['cell'].startswith(mode) and a['arm']==r['arm']]
        seconds = sum(a['ticks'] for a in g)*.4
        r.update(wins=sum(a['win'] for a in g),deaths=sum(a['dead'] for a in g),
                 dps=round(sum(a['dealt'] for a in g)/seconds,5),
                 incomingDps=round(sum(a['taken'] for a in g)/seconds,5),
                 casts=sum(a['ice'] for a in g),accurate=sum(a['accurate'] for a in g),
                 timeouts=sum(a['result']=='timeout' for a in g))
    return sorted(results,key=lambda r:r['timeouts'])


def fit(folder=None,dest=BASE,jobs=5):
    if folder:
        dest.mkdir(exist_ok=True,parents=True)
    models = initial()
    table,selected = [],{}
    for phase in (0,1):
        rows = receipt(phase,models,dest,folder,jobs)
        advance = {}
        for mode in bt.MODES:
            advance[mode] = {}
            for spell in SPELLS:
                opts = {k:m for k,m in models[mode].items() if k.startswith(spell+'_')}
                rank = ranking(rows,mode,opts)
                passing = [r['arm'] for r in rank[:2-phase]]
                print(phase,mode,spell,passing,rank[0],flush=True)
                table.extend(dict(r,phase=phase,selected=int(r['arm'] in passing)) for r in rank)
                for k in passing:
                    advance[mode][k] = opts[k]
                if phase:
                    selected.setdefault(mode,dict(BLUE[mode]))[spell] = opts[passing[0]]
        models = advance
    for name,data in [('selection.csv',common.csv_bytes(table)),
                      ('policies.json',(json.dumps(selected,indent=2)+'\n').encode()),
                      ('options.json',(json.dumps(initial(),indent=2)+'\n').encode())]:
        ix.write_or_check(dest/name,data,bool(folder))
    return selected

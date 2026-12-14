"""Taverley gate, fishing and cooking, plus the surface Lava Maze route.

The maze starts require a carried knife and a round trip before fishing.
Keep the underground site and other knife supplies pending.
"""
from copy import deepcopy
import json
from pathlib import Path

from dungeon_cases import ENTRY, KEY, TOP, INSIDE, PORT
from heroes_seeds import make_seed
from ice_death import cases as losses

GATE, FISH, COOK = 'eel-gate','eel-fish','eel-cook'
KIT = 'eel-kit'
SKIP, VELRAK, CAST, CATCH, RAW = ('eel-entry--eel-gate','eel-key--eel-gate',
                                  'eel-gate--eel-fish','eel-fish--eel-cook','eel-kit--eel-cook')
COHORTS = (GATE,FISH,COOK,SKIP,VELRAK,CAST,CATCH,RAW)
STEPS = tuple(k.split('--') for k in COHORTS)
EAST,WEST,SPOT = [2924,9803,0],[2923,9803,0],[2889,9767,0]
# 2728 in m44_53 and permanent 2732 in m50_50 at 0 45 46.
RANGE,FIRE = [2818,3444,0],[3244,3246,0]
ORIGIN = {GATE:EAST,FISH:SPOT,COOK:SPOT,SKIP:TOP,VELRAK:INSIDE,CAST:EAST,CATCH:SPOT,RAW:PORT}
TASK = 'control/tasks/quests/heroes-quest/'
ITEMS = {GATE:1590,FISH:2148,COOK:2149}
PAIRS = {SKIP:('held','bank'),VELRAK:('velrak',),CAST:('taverley',),CATCH:('range',),RAW:('range',)}
SUPPORTED = {GATE:('held',),FISH:('held','bank','taverley','refish','lava-maze'),
             COOK:('held','bank','range','fire','recook'),**PAIRS}


def supply(key, source, item=None):
    from dungeon_cases import BELOW

    stage = key.split('--')[-1]
    if key==FISH and (source=='lava-maze' or item==946):
        knife = item==946
        assert source==('held' if knife else 'lava-maze')
        return dict(itemId=946 if knife else 2148,source=source,
                    start=[3029,3852,0],maze=True,bait=1 if knife else 2,
                    fault='fish-web' if knife else 'fish-loss')
    assert source in SUPPORTED[key]
    f = dict(itemId=ITEMS[stage],source=source)
    if stage==GATE:
        if source=='bank':
            f.update(bank=1590,fault='withdraw')
        elif key==SKIP:
            f['start'] = BELOW[:]
    elif source in ('held','bank'):
        f[source] = ITEMS[stage]
        if stage == COOK:
            f['start'] = RANGE[:]
        if source == 'bank':
            f['fault'] = 'withdraw'
    elif source == 'fire':
        f['start'] = FIRE[:]
    elif source == 'recook':
        f.update(start=RANGE[:],extraRaw=True,fault='cook-loss')
    elif source == 'refish':
        f.update(fault='fish-loss',bait=2)
    return f


def seed(case):
    key, f = '--'.join(case['steps']), case['fixture']
    if key not in COHORTS or not f or f.get('group')!='eel-finish':
        raise ValueError('Pending eel source or unsupported handoff: '+case['id'])
    if 'supplyTarget' in case:
        expected = dict(group='eel-finish',start=ORIGIN[key][:])
        expected.update(supply(key,f['source'],f['itemId']))
        assert f==expected and case['supplyTarget']==dict(id=f['itemId'],count=1,source=f['source'])
        assert case['id']==f"eel-{f['itemId']}-{f['source']}"
    cfg = make_seed(case['values']['gang'])
    cfg['varps'][188] = 1
    cfg['skills']['Prayer'] = 99
    cfg['position'] = dict(zip(('x','z','level'),f['start']))
    cfg['equipment'] = [dict(id=1540,slot=5,count=1)]
    bag = [1583,1585,1591 if key==VELRAK else 1590] + [379]*8
    if f.get('maze'):
        bag.remove(1590)
        bag.append(946)
    if key in (COOK, RAW) and not (f.get('held') or f.get('bank')):
        bag.append(2148)
    if f.get('held'):
        bag.append(f['held'])
    if f.get('extraRaw'):
        bag.append(2148)
    if f.get('bank')==1590:
        bag.remove(1590)
    if f.get('bank'):
        cfg['bank'] = [dict(id=f['bank'],count=1)]
    if f.get('banked'):
        cfg['bank'] = [dict(id=i,count=f['deaths']) for i in (1583,1585,313,1540,1590)]
        cfg['bank'].append(dict(id=379,count=8*f['deaths']))
    if 'slots' in f:
        bag.extend([1511]*(27-len(bag)-f['slots']))
        assert len(bag)+1 == 28-f['slots']
    cfg['inventory'] = [dict(id=i,count=1) for i in bag] + [dict(id=313,count=f.get('bait',1))]
    return cfg


def build(suite):
    from dungeon_cases import BELOW

    if TASK+'eel-maze.ts' not in suite['checksumFiles']:
        suite['checksumFiles'].append(TASK+'eel-maze.ts')
    scopes = suite['dependencyScopes']['stages']
    files = set(scopes[KEY]) | {'eel_finish_cases.py','heroes_eel_finish.py','eel_finish_probes.py',
                                'eel-finish-faults.ts','heroes_dungeon.py','dungeon_cases.py','dungeon_probes.py'}
    for stage in (GATE,FISH,COOK):
        scopes[stage] = sorted(files | set(scopes.get(stage,())))
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))
    items = suite['itemFallbacks']
    knife = next(r for r in items if r['cohort']==FISH and r['itemId']==946)
    knife['resolver'] = TASK+'eel-maze.ts#catchHeroesMazeEel'
    items[:] = [r for r in items if r['cohort']!=GATE or r['itemId']!=1590]
    original = next(r for r in items if r['cohort']==KEY and r['itemId']==1590)
    gate = deepcopy(original)
    gate.update(cohort=GATE,sources=[s for s in gate['sources'] if s['id']=='held'],
                limits='Carry the dusty key at the east gate. Bank and Velrak acquisition run through the incoming pairs.')
    # Keep the incoming key contracts immediately after their solo case.
    end = max(i for i,r in enumerate(items) if r['cohort'].split('--')[-1]==KEY and r['itemId']==1590)
    items.insert(end+1,gate)
    for stage,item in ITEMS.items():
        solo = next(r for r in items if r['cohort']==stage and r['itemId']==item)
        solo['resolver'] = TASK + stage + '.ts#continueHeroesEel' + stage[4:].title()
        pos = items.index(solo)+1
        for key,sources in PAIRS.items():
            if not key.endswith('--'+stage):
                continue
            copy = deepcopy(original if stage==GATE else solo)
            if stage==GATE and key==SKIP:
                copy['resolver']=TASK+'eel-entry.ts#continueHeroesEelEntry'
            if stage==GATE and key==VELRAK:
                copy['resolver']=TASK+'eel-key.ts#continueHeroesEelKey'
            copy['cohort'] = key
            copy['sources'] = [s for s in copy['sources'] if s['id'] in sources]
            items[:] = [r for r in items if r['cohort']!=key or r['itemId']!=item]
            items.insert(pos,copy)
            pos += 1
    for key,steps in zip(COHORTS,STEPS):
        cohort = suite['cohorts'][key]
        assert cohort['steps']==steps
        prior = {row['id']:row for row in cohort['cases']}
        cases = cohort['cases'] = []
        stage = steps[-1]
        prefix = stage[4:]
        pair = len(steps)==2

        def add(name,*codes,gang='phoenix',**kwargs):
            f = dict(group='eel-finish',start=ORIGIN[key][:])
            f.update(kwargs)
            checks = ['handoff-'+str(i+1) for i in range(len(steps))]
            row = dict(id=name,outcome='pass',fixture=f,scenarios=list(codes),dimensions={'gang':[gang]},
                       checks=checks,reloadChecks=['saved-checkpoint'])
            cases.append(row)
            return row

        if key==SKIP:
            add('clean', start=BELOW[:])
        else:
            add('clean')
        for contract in items:
            if contract['cohort']!=key:
                continue
            for s in contract['sources']:
                source = s['id']
                knife = key==FISH and contract['itemId']==946 and source=='held'
                if not knife and (contract['itemId']!=ITEMS.get(stage) or source not in SUPPORTED[key]):
                    cases.append(prior[s['case']])
                    continue
                fields = supply(key,source,contract['itemId'])
                row = add(s['case'],'I02',gang='black-arm' if source in ('bank','range') else 'phoenix',**fields)
                row['checks'].extend(['source-'+source,'required-items'])
        if key==VELRAK:
            add('velrak-dialog','D01',fault='velrak-dialog',gang='black-arm')
        if key==GATE:
            add('gate-west','Q01',start=WEST[:],gang='black-arm')
        if stage==FISH:
            add('last-bait','I01','Q01',slots=0)
            add('bait-stack','Q01',bait=2,gang='black-arm')
            if key==FISH:
                add('full-stack','Q01','I01',slots=0,bait=2)
        else:
            for free in (0,1,2):
                if key==VELRAK and free==0:
                    continue
                add('room-'+str(free),'I01',slots=free,gang='black-arm')
            add(prefix+'-side','Q01',gang='black-arm',**({'start':RANGE[:]} if key==COOK else {'bait':2}))
        for mode,code in [('zero','A01'),('rejected','A01'),('target','T01'),('stale','R02')]:
            fault = prefix+'-'+mode
            add(fault,code,fault=fault,gang='black-arm' if mode=='rejected' else 'phoenix')
        start = {GATE:[2925,9803,0],FISH:WEST}.get(key,ORIGIN[key])
        add(prefix+'-walk','N01','N02',fault=prefix+'-walk',start=start[:])
        if not pair:
            add(prefix+'-restart','R01',fault=prefix+'-restart')
        for loss in losses():
            f = loss['fixture']
            if pair and (f['banked'] or f['skull']):
                continue
            add(loss['id'].replace('ice-death',prefix+'-death'),'C01','I02',gang=loss['dimensions']['gang'][0],
                fault=prefix+'-death',deaths=f['deaths'],banked=f['banked'],skull=f['skull'])
        coverage = cohort['coverage']
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['S01'] = dict(inapplicable='One required eel or crossing per route. Repeated production is not a quest target.')
        if key!=VELRAK:
            coverage['D01'] = dict(inapplicable='No dialogue choice on this handoff. The quest journal confirms progress.')
        if pair:
            coverage['R01'] = dict(inapplicable='Stop and resume covered by the solo checkpoint. Pairs run in one invocation.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__=='__main__':
    path = Path(__file__).with_name('suite.json')
    path.write_text(json.dumps(build(json.loads(path.read_text())),indent=2,ensure_ascii=False)+'\n')

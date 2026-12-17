"""J1 Taverley ladder, jail and Velrak cases. Do not count 1590 bypasses as cell visits."""
from copy import deepcopy
import json
from pathlib import Path

from heroes_seeds import make_seed
from ice_death import cases as losses

ENTRY, JAIL, KEY = 'eel-entry', 'eel-jail', 'eel-key'
KIT, ROD = 'eel-kit--eel-entry','eel-rod--eel-entry'
JOURNEY, CELL = 'eel-entry--eel-jail','eel-jail--eel-key'
COHORTS = (ENTRY,JAIL,KEY,KIT,ROD,JOURNEY,CELL)
STEPS = tuple(k.split('--') for k in COHORTS)
TOP, BELOW, EAST = [2885,3397,0],[2885,9797,0],[2889,9831,0]
JAILER, INSIDE, OUTSIDE = [2933,9693,0],[2931,9689,0],[2931,9690,0]
PORT = [3048,3234,0]
ORIGIN = {ENTRY:TOP,JAIL:JAILER,KEY:INSIDE,KIT:PORT,ROD:PORT,JOURNEY:TOP,CELL:JAILER}
ITEMS = {ENTRY:1540,JAIL:1591,KEY:1590}
AVAILABLE = {ENTRY:('held','worn','bank','duke-reissue'),JAIL:('held','bank','jailer','jailer-reissue'),
             KEY:('held','velrak','velrak-reissue')}
TASK = 'control/tasks/quests/heroes-quest/'
REQUIRED = 'Taverley dungeon needs a worn dragonfire shield, oily rod and bait.'


def source_fields(key,source):
    stage = key.split('--')[-1]
    # These sources bypass the cell. They cannot satisfy the incoming jail pair.
    if key==KEY and source in ('bank','spawn-m45-152-0-20-38'):
        return dict(itemId=1590,source=source,bypass=True,
                    start=TOP[:] if source=='bank' else [2900,9766,0],
                    fault='withdraw' if source=='bank' else 'key-spawn')
    assert source in AVAILABLE[stage]
    fields = dict(itemId=ITEMS[stage],source=source)
    if stage==ENTRY:
        fields.update(shield=source)
    elif source=='held':
        fields.update(held=True)
    elif source=='bank':
        fields.update(start=TOP[:])
    if source=='bank':
        fields['fault']='withdraw'
    if source=='jailer-reissue':
        fields['fault']='jail-loss'
    if source=='velrak-reissue':
        fields['fault']='key-loss'
    return fields


def seed(case):
    key = '--'.join(case['steps'])
    f = case['fixture']
    if key not in COHORTS or f.get('group')!='dungeon':
        raise ValueError('Unsupported dungeon fixture: '+case['id'])
    first, stage = case['steps'][0],case['steps'][-1]
    if 'supplyTarget' in case:
        assert case['supplyTarget']==dict(id=ITEMS[stage],count=1,source=f['source'])
        expected = dict(group='dungeon',start=ORIGIN[key][:])
        expected.update(source_fields(key,f['source']))
        assert f == expected and case['id']==f"eel-{ITEMS[stage]}-{f['source']}"
    cfg = make_seed(case['values']['gang'])
    cfg['varps'][188] = 1
    cfg['skills']['Prayer'] = 99
    cfg['position'] = dict(zip(('x','z','level'),f['start']))
    bag = [1583,313] + ([1582,307] if key==ROD else [1585]) + [379]*8
    if first==KEY and not f.get('bypass'):
        bag.append(1591)
    if f.get('held'):
        bag.append(ITEMS[stage])
    if f.get('skip'):
        bag.append(1590)
    shield = f.get('shield','worn')
    if shield=='worn':
        cfg['equipment'] = [dict(id=1540,count=1,slot=5)]
    elif shield=='held':
        bag.append(1540)
    if shield=='bank' or f.get('source')=='bank':
        cfg['bank'] = [dict(id=ITEMS[stage],count=1)]
    if f.get('fault')=='key-spawn':
        bag.remove(313)
        # Spare meals for the trip out before checking the eight-meal entry reserve.
        bag.extend([379]*4)
        cfg['bank'] = [dict(id=313,count=1)]
    if f.get('banked'):
        # Never seed a dusty key. It would cause the gate branch to skip the jail.
        stock = [1583,1585,313,1540] + ([1591] if stage==KEY else [])
        cfg['bank'] = [dict(id=i,count=f['deaths']) for i in stock]
        cfg['bank'].append(dict(id=379,count=8*f['deaths']))
    if 'slots' in f:
        bag.extend([307 if f.get('protected') else 1511]*(28-f['slots']-len(bag)))
        assert len(bag)==28-f['slots']
    cfg['inventory'] = [dict(id=i,count=1) for i in bag]
    return cfg


def dependencies(suite):
    scopes = suite['dependencyScopes']['stages']
    files = set(scopes['eel-rod']) | {'dungeon_cases.py','heroes_dungeon.py','dungeon_probes.py',
                                      'dungeon-faults.ts','dungeon-engine.ts'}
    for stage in ITEMS:
        scopes[stage] = sorted(files | set(scopes.get(stage,())))
    # The key bypasses prove the same two-way crossings as the gate verifier.
    scopes[KEY] = sorted(set(scopes[KEY]) | {'heroes_eel_finish.py','eel_finish_cases.py'})
    suite['adapterFiles'].extend(sorted(files.difference(suite['adapterFiles'])))


def contracts(suite):
    items = suite['itemFallbacks']
    for stage,item in ITEMS.items():
        solo = next(r for r in items if r['cohort']==stage and r['itemId']==item)
        file = 'eel-shield' if stage==ENTRY else stage
        fn = {ENTRY:'ensureHeroesEelShield',JAIL:'continueHeroesEelJail',KEY:'continueHeroesEelKey'}[stage]
        solo['resolver']=TASK + file + '.ts#' + fn
        pos = items.index(solo)+1
        for pair in COHORTS:
            if not pair.endswith('--'+stage):
                continue
            copy = deepcopy(solo)
            copy['cohort']=pair
            copy['sources']=[s for s in copy['sources'] if s['id'] in AVAILABLE[stage]
                             and not (pair==CELL and s['id']=='held')]
            old = next((r for r in items if r['cohort']==pair and r['itemId']==item),None)
            if old is not None:
                items.remove(old)
            items.insert(pos,copy)
            pos += 1
        if stage==KEY:
            # The cell pair keeps its own resolver and cannot exercise either bypass.
            solo['resolver']=TASK+'eel-route.ts#continueHeroesEelRoute'
            spawn = next(s for s in solo['sources'] if s['id']=='spawn-m45-152-0-20-38')
            spawn['requires']='Recover 1590 on the dragon side at (2900,9766,0) before leaving for bait and re-entering.'


def build(suite):
    dependencies(suite)
    contracts(suite)
    for key,steps in zip(COHORTS,STEPS):
        cohort = suite['cohorts'][key]
        assert cohort['steps']==steps
        cases = cohort['cases'] = []
        stage, pair = steps[-1],len(steps)==2
        prefix = stage[4:]
        checks = ['handoff-'+str(i+1) for i in range(len(steps))]

        def add(name,*codes,reason=None,gang='phoenix',**fields):
            f = dict(group='dungeon',start=ORIGIN[key][:])
            f.update(fields)
            row = dict(id=name,outcome='pass',fixture=f,scenarios=list(codes),dimensions={'gang':[gang]},
                       checks=checks[:],reloadChecks=['saved-checkpoint'])
            if reason:
                row.update(reason=reason,outcome='block',checks=['blocked'])
            cases.append(row)
            return row

        add('clean')
        contract = next(r for r in suite['itemFallbacks'] if r['cohort']==key and r['itemId']==ITEMS[stage])
        for src in contract['sources']:
            source = src['id']
            fields = source_fields(key,source)
            row = add(src['case'],'I02',gang='black-arm' if source=='bank' else 'phoenix',**fields)
            row['checks'].extend(['source-'+source,'required-items'])
        if stage==ENTRY:
            add('key-skip','Q01',skip=True,gang='black-arm')
            if not pair:
                add('below-ladder','Q01',start=BELOW[:])
            add('duke-dialog','D01',fault='duke-dialog',shield='duke-reissue')
        elif stage==JAIL:
            add('jail-expiry','Q01','I02',fault='jail-expiry',gang='black-arm')
            if pair:
                add('duke-dialog','D01',fault='duke-dialog',shield='duke-reissue')
            else:
                add('jail-no-shield','Q01',reason=REQUIRED,shield='missing')
        else:
            add('velrak-dialog','D01','Q01',fault='velrak-dialog',gang='black-arm')
            if not pair:
                add('key-no-shield','Q01',reason=REQUIRED,shield='missing')
        for suffix,code in [('zero','A01'),('rejected','A01'),('target','T01'),('stale','R02')]:
            mode = prefix+'-'+suffix
            add(mode,code,fault=mode,gang='black-arm' if suffix=='rejected' else 'phoenix')
        walk = add(prefix+'-walk','N01','N02',fault=prefix+'-walk',held=stage==JAIL)
        if key==ENTRY:
            walk['fixture']['start'] = BELOW[:]
        if not pair:
            add(prefix+'-restart','R01',fault=prefix+'-restart',start=BELOW[:] if key==ENTRY else ORIGIN[key][:])
        for free in (0,1,2):
            reason = None
            if free==0 and key in (JAIL,CELL):
                reason = 'Need one free slot for the jail key.'
            if key==KEY and free==0 or key==CELL and free==1:
                reason = 'Need one free slot for Velrak’s dusty key.'
            if pair and reason:
                continue
            add('room-'+str(free),'I01',slots=free,reason=reason,gang='black-arm')
        # Couple additional capacity boundaries with existing retries so the
        # deterministic clean controls keep their seed and starting position.
        if key in (ENTRY,KIT,ROD,JOURNEY):
            for suffix,free in (('zero',3),('rejected',4)):
                row = next(c for c in cases if c['id']==prefix+'-'+suffix)
                row['fixture']['slots']=free
                row['scenarios'].append('I01')
        if key==ENTRY:
            full = next(c for c in cases if c['id']=='room-0')
            full['fixture']['protected']=True
            full.update(outcome='block',checks=['blocked'],
                        reason='Need 3 free inventory slots for this quest step; the carried quest items fill the backpack')
            clutter = next(c for c in cases if c['id']=='entry-target')
            clutter['fixture']['slots']=0
            clutter['scenarios'].append('I01')
        if key in (JAIL,KEY):
            next(c for c in cases if c['id']=='room-0')['fixture']['protected']=True
        if key==CELL:
            extra = next(c for c in cases if c['id']=='key-walk')
            extra['fixture']['slots']=3
            extra['scenarios'].append('I01')
        for loss in losses():
            f = loss['fixture']
            if pair and (f['banked'] or f['skull']):
                continue
            row = add(loss['id'].replace('ice-death',prefix+'-death'),'C01','I02',gang=loss['dimensions']['gang'][0],
                fault=prefix+'-death',deaths=f['deaths'],banked=f['banked'],skull=f['skull'])
            if key == ENTRY and not f['banked']:
                row['fixture']['recoveryBoundary'] = 'recovery-funding'
        coverage = cohort['coverage']
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(suite['cohorts']['ice-kit']['coverage'][code])
        coverage['S01'] = dict(inapplicable='A single crossing or key handoff has no repeated output target.')
        if pair:
            coverage['R01'] = dict(inapplicable='Exercise interruption on the solo stage. Both paired handoffs share one invocation.')
        if key==JAIL:
            coverage['D01'] = dict(inapplicable='The Jailer and cell crossing have no dialogue choice.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code]='apply'
    return suite


if __name__=='__main__':
    path = Path(__file__).with_name('suite.json')
    path.write_text(json.dumps(build(json.loads(path.read_text())),indent=2,ensure_ascii=False)+'\n')

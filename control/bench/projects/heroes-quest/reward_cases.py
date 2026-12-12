"""Fresh reward and completed rerun saves. README requires separate invocations."""
from copy import deepcopy
import json
from pathlib import Path

from heroes_seeds import make_seed
from ice_death import cases as losses

COHORTS = ('reward', 'rerun')
STEPS = tuple([key] for key in COHORTS)
GUILD = [2904, 3510, 0]
AWAY = [3048, 3234, 0]
ITEMS = (1583, 2149, 1579)
STAGES = {'phoenix': 6, 'black-arm': 13}
SOURCES = {1583: ('held', 'bank', 'fire-feather'), 2149: ('held', 'bank', 'eel-cook'),
           1579: ('held', 'bank', 'straven', 'katrine')}


def seed(case):
    f = case['fixture']
    assert case['steps'] in STEPS and f['group'] == 'reward' and f['start'] in (GUILD, AWAY)
    gang = case['values']['gang']
    cfg = make_seed(gang)
    rerun = case['steps'] == ['rerun']
    cfg['varps'][188] = 15 if rerun else STAGES[gang]
    cfg['skills']['Prayer'] = 99
    cfg['position'] = dict(zip(('x','z','level'),f['start']))
    bag = [] if rerun and not f.get('retained') else list(ITEMS)
    bank = {}
    if 'supplyTarget' in case:
        item, source = f['itemId'], f['source']
        assert not rerun and source in SOURCES[item] and case['id'] == f'i{item}-{source}'
        assert case['supplyTarget'] == dict(id=item, source=source, count=1)
        if source != 'held':
            bag.remove(item)
        if source == 'bank':
            bank[item] = 1
        elif source == 'fire-feather':
            cfg['equipment'] = [dict(id=1580, count=1, slot=9)]
        elif source == 'eel-cook':
            bag.append(2148)
        elif source in ('straven','katrine'):
            assert gang == ('phoenix' if source == 'straven' else 'black-arm')
    if f.get('both'):
        bag += list(ITEMS)
    if f.get('bankAll'):
        bank = dict.fromkeys(ITEMS, 1)
        bag = []
    if f.get('deaths') and f['fault'] == 'before':
        bag += [379] * 8
        if f['banked']:
            bank = dict.fromkeys(ITEMS, f['deaths'])
    if 'slots' in f:
        cfg['inventory'].append(dict(id=995,count=12))
        bag += [307 if f.get('protected') else 1511] * (27 - f['slots'] - len(bag))
    cfg['bank'] = [dict(id=i,count=n) for i,n in bank.items()]
    cfg['inventory'].extend(dict(id=i,count=1) for i in bag)
    assert len(cfg['inventory']) <= 28
    if 'slots' in f:
        assert len(cfg['inventory']) == 28-f['slots']
    return cfg


def build(suite):
    stages = suite['dependencyScopes']['stages']
    helpers = {'reward_cases.py','heroes_reward.py','reward-engine.ts','reward-faults.ts','stale.ts',
               'ice_death.py','ice_dialog.py','ice_bench.py','ice_lair.py','rockslide.py'}
    stages['reward'] = sorted(helpers | set(stages.get('eel-kit', stages['sarim-return'])))
    stages['rerun'] = sorted(helpers)
    suite['adapterFiles'].extend(sorted(helpers.difference(suite['adapterFiles'])))
    for stem in ('reward', 'gang-journal', 'eel-kit', 'quest-credit'):
        file = 'control/tasks/quests/heroes-quest/'+stem+'.ts'
        if file not in suite['checksumFiles']:
            suite['checksumFiles'].append(file)
    for key in COHORTS:
        cohort = suite['cohorts'][key]
        assert cohort['steps'] == [key]
        cases = cohort['cases'] = []
        coverage = cohort['coverage']

        def add(name, *codes, gang='phoenix', start=GUILD, **fields):
            cases.append(dict(id=name, scenarios=list(codes), outcome='pass', dimensions=dict(gang=[gang]),
                              fixture=dict(group='reward', start=start[:], **fields),
                              checks=['handoff-1'], reloadChecks=['saved-checkpoint']))
            return cases[-1]

        add('clean')
        for free in (0,1,2):
            add('room-'+str(free), 'I01', slots=free, gang='black-arm', retained=True)
        add('protected', 'I01', slots=0, retained=True, protected=True)
        add('other-gang', 'Q01', gang='black-arm')
        add('stale', 'R02', fault='stale')
        if key == 'rerun':
            # Entirely read-only. Deliberately retain all three even when
            # complete so a double submission cannot hide behind a shortage.
            add('retained', 'Q01', retained=True)
            add('away', 'Q01', start=AWAY, retained=True, gang='black-arm')
            add('banked', 'Q01', bankAll=True)
            for code in ('N01','N02','A01','R01','T01','I02','D01','C01'):
                coverage[code] = dict(inapplicable='Completed rerun reads the account only. Exercise exchanges and interruptions at reward.')
        else:
            add('after-reload','Q01',earnedRerun=True)['checks'].append('earned-rerun')
            add('duplicates', 'Q01', both=True)
            add('banked-full', 'I01', 'Q01', slots=0, bankAll=True, gang='black-arm')
            add('approach', 'N01', 'N02', fault='approach', start=AWAY)
            add('missing-achietties', 'T01', fault='target')
            add('changed-page', 'D01', fault='dialog', gang='black-arm')
            for fault in ('zero', 'rejected'):
                add(fault,'A01',fault=fault)
            add('interrupt-scroll', 'R01', fault='restart')
            for loss in losses():
                f = loss['fixture']
                add(loss['id'].replace('ice-death','reward-death'), 'C01','I02',
                    gang=loss['dimensions']['gang'][0], fault='before', deaths=f['deaths'],
                    skull=f['skull'], banked=f['banked'])
            add('death-after-credit','C01',fault='after',deaths=1,skull=False,banked=False)
            for item in suite['itemFallbacks']:
                if item['cohort'] != 'reward':
                    continue
                item['resolver'] = 'control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward'
                assert tuple(s['id'] for s in item['sources']) == SOURCES[item['itemId']]
                for src in item['sources']:
                    source = src['id']
                    row = add(src['case'], 'I02', source=source, itemId=item['itemId'],
                              gang='black-arm' if source in ('katrine','bank','eel-cook') else 'phoenix')
                    row['checks'].extend(['source-'+source,'required-items'])
        for code in ('H01','H02','V01'):
            coverage[code] = deepcopy(suite['cohorts']['accept']['coverage'][code])
        coverage['S01'] = dict(inapplicable='Quest completion and rerun have no repeatable production target.')
        for row in cases:
            for code in row['scenarios']:
                coverage[code] = 'apply'
    return suite


if __name__ == '__main__':
    manifest = Path(__file__).with_name('suite.json')
    manifest.write_text(json.dumps(build(json.loads(manifest.read_text())), indent=2, ensure_ascii=False) + '\n')

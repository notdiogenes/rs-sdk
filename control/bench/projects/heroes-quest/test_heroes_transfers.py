"""Offline pair plans and event continuity. No game processes or evidence exports."""
from copy import deepcopy
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT.parents[1] / 'script-project'))
try:
    from main import verify_outcome
    import suite
    import heroes_transfers as bench
    from ice_death import items
    from ice_dialog import single
    from test_heroes_partner import example
    import transfer_cases as cases
finally:
    sys.path.pop(0)


def frame(s, tick):
    p = s['player']
    return dict(tick=tick, player=dict(x=p['worldX'], z=p['worldZ'], plane=0, hp=70),
                inventory=deepcopy(s['inventory']), equipment=deepcopy(s['equipment']),
                modal=-1, dialog=False, questPoints=55, journal=list(s['questJournal'].items()))


def key_trade(step):
    _, (name, other, _, _, before, live, raw) = example(step)
    before['tick'] = 1
    if step == 'give-key':
        for s in (before,live):
            next(i for i in s['inventory'] if i['id'] == 995)['count'] = 120
    events = [dict(name='heroes-preflight-result', step='resume', tick=1, journal='in-progress', questPoints=55),
              dict(name='quest-journal-read', component=7363, status='in-progress', outcome='complete'),
              dict(name='heroes-accepted', tick=2, journal='in-progress')]
    def log(label, tick, state, **data):
        events.append(dict(name=label, tick=tick, lifeId=1, state=frame(state,tick), **data))

    def click():
        events.append(dict(kind='action',name='clickComponent',outcome='dispatched',parameters=dict(componentId=7363)))

    if step == 'give-key':
        stocked = deepcopy(before)
        before['inventory'].remove(dict(id=1586,count=1))
        page = bench.arm.PAGES[11]
        log('heroes-gang-route',2,before,step='misc-key')
        log('heroes-misc-key',2,before,partner=other)
        click()
        log('heroes-gang-journal',3,before,stage=11,page=page)
        events.append(dict(kind='action',name='talkToNpc',outcome='dispatched',parameters=dict(npcIndex=7)))
        log('heroes-black-arm-talk',4,before,id=792,index=7,success=True)
        click()
        log('heroes-gang-journal',5,stocked,stage=11,page=page)
        log('heroes-misc-key-ready',6,stocked,stage=11,page=page,kind='milestone',next='give-key',
            source='grip',partner=other,position=dict(x=2774,z=3192,level=0))
    else:
        stocked = before
    log('heroes-gang-route',7,stocked,step=step)
    log('heroes-'+step,7,stocked,partner=other,itemId=1586)
    for e in raw:
        if e['name'] == 'heroes-gang-journal':
            click()
        if e['name'] in ('heroes-trade-balance','heroes-'+step+'-ready'):
            e['state'] = frame(live,e['tick'])
        if e['name'] == 'heroes-'+step+'-ready':
            e['kind'] = 'milestone'
        events.append(e)
    return name, before, live, events


class TransferTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = cases.build(suite.load(PROJECT/'suite.json'))
        cls.plans = {k:suite.plan(cls.spec,k,193) for k in cases.COHORTS}

    def test_plans_and_distinct_initial_profiles(self):
        self.assertEqual(self.spec,cases.build(deepcopy(self.spec)))
        self.assertEqual(len(self.plans),8)
        for key, plan in self.plans.items():
            with self.subTest(pair=key):
                supported = [c for c in plan if c['fixture']['group'] == 'gang-transfer']
                self.assertTrue({'clean','resumed'} <= {c['id'] for c in supported})
                for c in plan:
                    if c not in supported:
                        with self.assertRaisesRegex(ValueError,'Pending'):
                            bench.seed(c)
                        continue
                    a,b = bench.seed(c), bench.seed(c,peer=True)
                    f = c['fixture']
                    for cfg,prefix in ((a,''),(b,'peer')):
                        start, stage = ('peerStart','peerStage') if prefix else ('start','stage')
                        self.assertEqual(list(cfg['position'].values()),f[start])
                        self.assertEqual(cfg['varps'][188],f[stage])
                        self.assertFalse(cfg['bank'])
                        self.assertEqual(items(cfg['inventory'])[1583],1)
                        self.assertEqual(items(cfg['inventory'])[2149],1)
                    arm, bird = (a,b) if c['values']['gang']=='black-arm' else (b,a)
                    self.assertEqual((arm['varps'][145],bird['varps'][146]),(4,10))
                    self.assertNotIn(146,arm['varps'])
                    self.assertNotIn(145,bird['varps'])
                    self.assertEqual(items(bird['inventory'])[1577],0)
                    first = c['steps'][0]
                    self.assertEqual(items(arm['inventory'])[1577],2 if first in ('share-candle','receive-candle') else 0)
                    self.assertEqual(items(arm['inventory'])[1586],int(first in ('charlie','give-key','side-key')))
                    self.assertEqual(items(arm['inventory'])[1588],int(first in ('chest','share-candle','receive-candle')))
                    if first=='grip':
                        self.assertEqual(items(bird['inventory'])[1586],1)
                        self.assertEqual(bench.paths(c)[1],['keyring','treasure','chest','share-candle'])
                    if first=='give-key':
                        self.assertEqual(bench.paths(c)[1],['side-key','side-room','grip'])
                        self.assertEqual(f['peerStep'],'cupboard')
                    if 'I02' in c['scenarios']:
                        self.assertIn(c['supplyTarget']['source'], ('inventory','partner'))

    def test_reject_role_stage_or_tile_substitution(self):
        c = next(c for c in self.plans['grip--receive-candle'] if c['id']=='clean')
        for field,value in [('peerStage',12),('peerStart',[2766,3198,0]),('stage',5),('peerStep','give-key')]:
            with self.subTest(field=field), self.assertRaises(AssertionError):
                bench.seed(dict(c,fixture=dict(c['fixture'],**{field:value})))
        with self.assertRaises(AssertionError):
            bench.seed(dict(c,values={'gang':'black-arm'}))

    def test_miscellaneous_key_acquired_then_traded_in_one_life(self):
        case = next(c for c in self.plans['misc-key--give-key'] if c['id']=='clean')
        name,start,live,events = key_trade('give-key')
        peer,before,after,other = key_trade('side-key')
        args = case,name,peer,start,live,events,before,after,other
        result = bench.verify(*args)
        verify_outcome(result,case)
        self.assertEqual([v['tick'] for v in result['handoffs']],[6,42])
        self.assertEqual(result['checks']['both-balances']['partner']['after'],1)
        for reason in ('missing-key','no-talk','new-life','decline','stale-balance','peer-loss','wrong-partner'):
            bad = deepcopy(args)
            main, opposite = bad[5],bad[-1]
            if reason == 'missing-key':
                single(main,'heroes-give-key')['state']['inventory'].pop()
            elif reason == 'no-talk':
                main.remove(single(main,'talkToNpc'))
            elif reason == 'new-life':
                single(main,'heroes-give-key-ready')['lifeId'] += 1
            elif reason == 'decline':
                opposite.append(dict(name='heroes-trade-decline'))
            elif reason == 'stale-balance':
                single(main,'heroes-trade-balance')['state']['inventory'].append(dict(id=1586,count=1))
            elif reason == 'peer-loss':
                bad[-2]['inventory'].pop()
            else:
                single(opposite,'heroes-trade-request')['partner']='third'
            with self.subTest(reason=reason), self.assertRaises((AssertionError,ValueError)):
                bench.verify(*bad)

        game = SimpleNamespace(directory=Path('main'),account=name,peer=SimpleNamespace(directory=Path('other'),account=peer),
                               peer_live=after,peer_reloaded=deepcopy(after))
        with patch.object(bench,'digest',return_value='offline'):
            with patch.object(bench,'saved_stage',side_effect=[11,4]):
                proof = bench.reload(game,case,live,live)['saved-checkpoint']
                self.assertEqual(proof['partner']['stage'],4)
            with patch.object(bench,'saved_stage',side_effect=[11,11]), self.assertRaises(AssertionError):
                bench.reload(game,case,live,live)


if __name__ == '__main__':
    unittest.main()

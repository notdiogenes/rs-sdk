"""J1 eel preparation: prove source, exact transformations and adjacent handoffs."""
from collections import Counter
import json
from pathlib import Path

import eel_probes
from eel_cases import KIT, OIL, ROD, STEPS, seed, stops_at_recovery_funding
import heroes_entrana as ferry
import heroes_feather as feather
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile
from world import HeroesGame, saved_stage

HERE = Path(__file__).resolve().parent
RECIPES = {'identify':([205],[255],20), 'fill':([229],[227],0), 'mix':([255,227],[97],22),
           'brew':([1581,97],[1582],25), 'coat':([1582,307],[1585,229],0), 'recoat':([1582,307],[1585,229],0)}
READY = {KIT:'heroes-eel-kit-ready', OIL:'heroes-eel-oil-ready', ROD:'heroes-eel-rod-ready',
         'sarim-return':'heroes-sarim-ready'}
PRIORITY = (2149,2148,1585,1582,1581)


def environment(game):
    f = game.case['fixture']
    stop = game.case['steps'][-1]
    return dict(RS_HEROES_STOP=stop, HEROES_EEL_STOP=stop, HEROES_EEL_ACTOR=game.account,
                HEROES_EEL_DIR=str(game.directory.resolve()), HEROES_EEL_FAULT=f.get('fault',''),
                HEROES_EEL_ITEM=str(f.get('itemId',0)), HEROES_EEL_SOURCE=f.get('source',''),
                HEROES_DEATH_COUNT=str(f.get('deaths',0)),
                HEROES_DEATH_SKULL=str(int(f.get('skull',False))))


class EelGame(HeroesGame):
    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log':
            f = self.case['fixture']
            preloads = ['--preload', HERE/'eel-engine.ts']
            env = dict(env, **environment(self), COMBAT_AUDIT_MESSAGES='1')
            if f.get('deaths') and not f.get('banked'):
                preloads += ['--preload', HERE/'gloves-engine.ts', '--preload', HERE/'feather-engine.ts']
                env.update(HEROES_GLOVE_ACTOR=self.account, HEROES_GLOVE_DIR=env['HEROES_EEL_DIR'],
                           HEROES_GLOVE_FAULT='', HEROES_FEATHER_ACTOR=self.account,
                           HEROES_FEATHER_DIR=env['HEROES_EEL_DIR'], HEROES_FEATHER_FAULT='',
                           HEROES_FEATHER_STOP='sarim-return')
            command = [command[0], *preloads, *command[1:]]
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    if case['steps'] not in STEPS or case['fixture'].get('group') != 'eel':
        raise ValueError('Pending eel supply route. No isolated fixture for ' + case['id'])
    game = EelGame(*args)
    game.case = case
    return game


def state(s):
    view = ice.inspect(s, 1)
    assert view['questPoints'] == 55 and view['feather'] == 1
    assert not s.get('modalOpen') and not s['dialog'].get('isWaiting')
    view['herblore'] = next(i['level'] for i in s['skills'] if i['name']=='Herblore')
    return view


def stock(case, initial, live, trace):
    cfg = seed(case)
    opening = state(initial)
    assert opening['tile'] == case['fixture']['start'] and opening['herblore'] == cfg['skills']['Herblore']
    assert trace and all(r['qp'] == 55 and r['stage'] == 1 for r in trace)
    assert all(a['tick'] <= b['tick'] for a,b in zip(trace,trace[1:]))
    assert items(trace[0]['bank']) == items(cfg['bank'])
    assert items(initial['inventory']) == items(cfg['inventory']) + Counter({995:cfg.get('coins',0)})
    assert opening['worn'] == sorted((i['slot'],i['id']) for i in cfg['equipment'])
    for row, s in ((trace[0], initial),(trace[-1],live)):
        for key in ('inventory','equipment'):
            assert items(row[key]) == items(s[key]), ('Engine and observed stock differ',key)
    for row in trace:
        assert all(i['count'] > 0 for key in ('inventory','equipment','bank') for i in row[key])
        assert len(row['inventory']) <= 28 and len({i['slot'] for i in row['inventory']}) == len(row['inventory'])
    return opening


def changes(trace, gained, spent=()):
    plus, minus = Counter(gained), Counter(spent)
    return [(a,b) for a,b in zip(trace,trace[1:]) if b['event'] == 'stock' and
            items(b['inventory'])-items(a['inventory']) == plus and
            items(a['inventory'])-items(b['inventory']) == minus]


def withdrawals(events, trace):
    receipts = []
    for visit in named(events,'heroes-eel-bank'):
        available = pack(visit['state']) + items(visit['stock'])
        selected = next((i for i in visit['ids'] if available[i]),None)
        assert visit.get('id') == selected and visit['taking'] == bool(selected and not pack(visit['state'])[selected])
        assert any(all(items(r['bank'])[i] == items(visit['stock'])[i] for i in visit['ids']) and
                   pack(r) == pack(visit['state']) for r in trace)
    for gain in named(events,'heroes-eel-withdraw'):
        if not gain['confirmed']:
            assert not gain['acquired'] and gain['bankBefore'] == gain['bankAfter']
            continue
        item = gain['id']
        prior = events[:events.index(gain)]
        visit = named(prior,'heroes-eel-bank')[-1]
        assert visit['taking'] and visit['id'] == item and gain['lifeId'] == visit['lifeId']
        assert gain['bankBefore'] == items(visit['stock'])[item] == gain['bankAfter']+1
        assert gain['acquired'] == items(gain['state']['inventory'])[item] == 1
        packet, = ferry.actions(prior[prior.index(visit):], 'bankWithdraw')
        assert packet['parameters']['amount'] == 1 and visit['tick'] <= packet['before']['tick'] < gain['tick']
        rows = [(a,b) for a,b in changes(trace,[item]) if items(a['bank'])[item] == gain['bankBefore']
                and items(a['bank']) == items(b['bank']) + Counter({item:1}) and pack(b) == pack(gain['state'])]
        assert rows, ('Missing native bank exchange',item)
        a,b = rows[0]
        receipts.append(dict(source='bank', itemId=item, tick=gain['tick'], dispatch=packet['before']['tick'],
                             before=gain['bankBefore'], after=gain['bankAfter'], acquired=1, engine=b['tick']))
    return receipts


def recipes(case, events, trace):
    result = []
    for name,(inputs,outputs,level) in RECIPES.items():
        before = inputs + outputs
        produced = [e for e in named(events,'heroes-eel-recipe') if e['source'] == name and e['done']]
        if (name,case['fixture'].get('fault')) in (('brew','oil-restart'),('coat','rod-restart')):
            # Process stopped after the observed effect, before the recipe could emit its milestone.
            cut = single(events,'heroes-eel-fault')
            a,b = cut['before'],cut
            assert cut['inputs'] == inputs and cut['output'] == outputs[0] and a['lifeId'] == b['lifeId']
            produced.append(dict(ids=before, before=[pack(a['state'])[i] for i in before],
                                 after=[pack(b['state'])[i] for i in before], previous=a['tick'], tick=b['tick']))
        native = [(a,b) for a,b in changes(trace,outputs,inputs) if a['bank'] == b['bank']]
        if name in ('coat','recoat'):
            native = native[:1] if name == 'coat' else native[1:]
        assert len(produced) == len(native), ('Unmatched recipe effects',name,len(produced),len(native))
        for e,(a,b) in zip(produced,native):
            assert e['ids'] == before and e['previous'] < e['tick']
            assert a['herblore'] >= level and e['before'] == [pack(a)[i] for i in before]
            assert e['after'] == [pack(b)[i] for i in before] and all(e['before'][:len(inputs)])
            dispatch = 'useItemOnLoc' if name == 'fill' else 'useInventoryItem' if len(inputs)==1 else 'useItemOnItem'
            calls = [p for p in ferry.actions(events,dispatch) if e['previous'] <= p['before']['tick'] < e['tick']]
            packet, = calls
            params = packet['parameters']
            slots = {i['slot']:i['id'] for i in a['inventory']}
            if name == 'fill':
                assert (params['locId'],params['x'],params['z']) == (879,3221,3226)
                assert slots[params['itemSlot']] == 229
            elif name == 'identify':
                assert slots[params['slot']] == 205
            else:
                assert [slots[params[k]] for k in ('sourceSlot','targetSlot')] == inputs
            result.append(dict(source=name,itemId=outputs[0],acquired=1,ids=before,before=e['before'],after=e['after'],
                               tick=e['tick'],dispatch=packet['before']['tick'],engine=b['tick'],slots=params))
    return sorted(result,key=lambda r:r['tick'])


def gerrant(events, trace):
    gains = named(events,'heroes-eel-gerrant')
    native = [(a,b) for a,b in changes(trace,[1581]) if a['bank'] == b['bank']]
    assert len(gains) == len(native)
    receipts = []
    start = 0
    for e,(a,b) in zip(gains,native):
        assert e['itemId'] == 1581 and e['npcId'] == 558 and e['before'] == 0 and e['after'] == e['acquired'] == 1
        assert not any((pack(a)+items(a['bank']))[i] for i in PRIORITY)
        assert not pack(a)[2778] and len(a['inventory']) < 28 and pack(e['state']) == pack(b)
        assert b['level'] == 0 and max(abs(b['x']-3013),abs(b['z']-3225)) <= 12
        span = events[start:events.index(e)]
        talk = [p for p in ferry.actions(span,'talkToNpc') if (p.get('target') or {}).get('id') == 558][-1]
        choice, = [p for p in ferry.actions(span,'clickDialogOption') if p.get('option') == eel_probes.CHOICE]
        assert talk['parameters']['npcIndex'] == e['index']
        assert talk['before']['tick'] <= choice['before']['tick'] < e['tick']
        assert span.index(talk) < span.index(choice)
        receipts.append(dict(source=e['source'],itemId=1581,tick=e['tick'],acquired=1,engine=b['tick'],
                             npcId=558,index=e['index'],dispatch=talk['before']['tick'],choice=choice['before']['tick']))
        start = events.index(e)+1
    return receipts


def supplies(events, trace):
    result = []
    for row in named(events,'requirement-source-outcome'):
        source, item = row['source'], row['itemId']
        if not row['acquired'] or not row.get('goal','').startswith('Heroes lava eel '):
            continue
        assert not row['before'] and row['after'] == row['acquired'] and row['outcome'] == 'complete'
        prior = events[:events.index(row)]
        if source == 'fill':
            # recipes() verifies the slot, water source and 229 -> 227
            # exchange. This supply outcome is the same conversion.
            fill = named(prior,'heroes-eel-recipe')[-1]
            assert item == 227 and row['acquired'] == 1 and fill['source'] == source and fill['done']
            assert fill['ids'] == [229,227] and fill['after'][1] == row['after']
            continue
        if source.startswith('shop-'):
            def match(name):
                return [e for e in named(prior,name) if e['source']==source and e['itemId']==item][-1]
            quote, paid = match('supply-shop-stock'), match('supply-shop-purchase')
            assert quote['rowPresent'] and quote['stock'] >= 1 and quote['price'] > 0
            assert paid['quantity'] == paid['acquired'] == 1 and paid['coinsSpent'] == quote['price']
            packet = ferry.actions(prior,'shopBuy')[-1]
            assert prior.index(quote) < prior.index(packet) < prior.index(paid)
            assert packet['parameters']['amount'] == 1
            a,b = next((a,b) for a,b in changes(trace,[item],{995:paid['coinsSpent']})
                       if items(a['inventory'])[995] == quote['coins'])
            receipt = dict(source=source,itemId=item,tick=paid['state']['tick'],price=quote['price'],
                           stock=quote['stock'],engine=b['tick'],acquired=1)
            if source in ('shop-herbloreshop','shop-fishingshop2'):
                npc,x,z = (587,2899,3427) if source == 'shop-herbloreshop' else (576,2834,3445)
                assert item in ((229,) if npc == 587 else (307,313))
                order = single(prior,'heroes-eel-shop-order')
                assert prior.index(quote) < prior.index(order) < prior.index(packet)
                assert order['itemId'] == item and order['amount'] == quote['requested'] == 1
                assert order['slot'] == packet['parameters']['slot'] and order['stock'] == quote['stock']
                assert order['price'] == quote['price'] and order['tick'] == order['state']['tick']
                assert quote['state']['tick'] <= order['tick'] <= packet['before']['tick'] < receipt['tick']
                assert not pack(a)[item] and pack(a) == pack(order['state']) and pack(b)[item] == 1
                assert a['bank'] == b['bank'] and not items(b['bank'])[item] and a['equipment'] == b['equipment']
                assert b['level'] == 0 and max(abs(b['x']-x),abs(b['z']-z)) <= 12
                assert len(changes(trace,[item],{995:paid['coinsSpent']})) == 1
                receipt.update(npcId=npc, slot=order['slot'], dispatch=packet['before']['tick'],
                               location=[b['x'],b['z'],b['level']], coinsSpent=paid['coinsSpent'])
            result.append(receipt)
        else:
            take = 'spellOnGroundItem' if item == 229 and source.startswith('spawn-') else 'pickupItem'
            packet = [e for e in ferry.actions(prior,take) if e['parameters']['itemId']==item][-1]
            p = packet['parameters']
            if source.startswith('spawn-'):
                sites = {'spawn-m44-52-0-44-7':(307,2860,3335),'spawn-m43-52-0-56-15':(229,2808,3343),
                         'spawn-m43-52-0-57-14':(229,2809,3342)}
                assert (item,p['x'],p['z']) == sites[source]
                if any(e['fault'] in ('oil-pile','oil-pile-second','rod-pile') for e in named(prior,'heroes-eel-fault')):
                    obtained = named(prior,'heroes-eel-pile')[-1]
                    assert prior.index(packet) < prior.index(obtained) and obtained['source'] == source
                    assert obtained['itemId'] == item and packet['before']['tick'] < obtained['tick']
                    (a,b), = changes(trace,[item])
                    ground, = [r['ground'] for r in trace if 'ground' in r]
                    assert b['ground'] == ground and ground['tick'] <= b['tick']
                    assert (ground['itemId'], ground['x'], ground['z']) == sites[source]
                    distance = max(abs(b['x']-p['x']),abs(b['z']-p['z']))
                    assert ground['level'] == b['level'] == 0 and distance <= (2 if item == 229 else 1)
                    if item == 229:
                        assert p['spellComponent'] == 1168 and obtained['method'] == 'telekinetic-grab'
                        assert all(pack(trace[0])[rune] - pack(b)[rune] == 1 for rune in (556,563))
                    assert ground['count'] == ground['after'] == row['acquired'] == pack(b)[item] == 1
                    assert ground['before'] == ground['bank'] == pack(a)[item] == items(a['bank'])[item] == 0
                    assert not ground['active'] and ground['respawn'] > 0 and a['bank'] == b['bank']
                    assert a['equipment'] == b['equipment'] and pack(b) == pack(obtained['state'])
                    result.append(dict(source=source,itemId=item,tick=obtained['tick'],acquired=1,pickup=p,
                                       dispatch=packet['before']['tick'],engine=b['tick'],ground=ground))
                    continue
            else:
                drop = named(prior,'heroes-eel-drop')[-1]
                assert (drop['itemId'],drop['x'],drop['z']) == (item,p['x'],p['z'])
                assert drop['killTick'] <= packet['before']['tick'] < drop['tick'] and drop['acquired']
            assert any(a['bank'] == b['bank'] for a,b in changes(trace,{item:row['acquired']}))
            result.append(dict(source=source,itemId=item,tick=packet['before']['tick'],acquired=row['acquired'],pickup=p))
    return result


def handoff(step, event, events, observed, receipts):
    life, tick = event['lifeId'], event['tick']
    if step == 'sarim-return':
        phase = named(events,'heroes-sarim-return')[-1]
        return feather.return_proof(events[events.index(phase):], life)
    state = ferry.frame(event,life)
    assert event['position'] == dict(zip(('x','z','level'),tile(state)))
    assert event['questPoints'] == 55 and not state['dialog'] and state['modal'] == -1
    assert items(state['inventory'])[1583] == 1
    item, source, count = event['itemId'], event['source'], event['count']
    assert count == pack(state)[item]
    phase = named(events,'heroes-'+step)[-1]
    start = phase['state']
    assert start['tick'] <= tick and pack(start)[1583] == 1
    if observed:
        assert observed['tick'] <= start['tick']
        assert pack(observed['observed']) == pack(start) and tile(observed['observed']) == tile(start)
    evidence = dict(tick=tick, lifeId=life, itemId=item, count=count, source=source, observed=state,
                    next=event['next'], entered=start['tick'])
    if source == 'held':
        assert pack(start)[item] == count and count > 0
    elif source != 'canifis':
        receipt = [r for r in receipts if r['source']==source and r['itemId']==item
                   and start['tick'] <= r['tick'] <= tick][-1]
        evidence['effect'] = receipt
    if step == KIT:
        text = event['objectives'].lower()
        assert event['journal'] == 'in-progress' and feather.POSSESSION in text
        journal = named(events[events.index(phase):],'quest-journal-read')
        assert journal and journal[-1]['component'] == 7363 and journal[-1]['outcome'] == 'complete'
        assert journal[-1]['status'] == 'in-progress'
        evidence.update(objectives=event['objectives'])
        if source == 'canifis':
            assert item == 1582 and count == 0 and items(state['equipment'])[2952] == 1
            assert dict(state['journal'])['8115'] == 'complete' and event['next'] == OIL
        else:
            assert item in PRIORITY and count > 0
            lines = {2149:'a cooked lava eel - i now have one!',2148:'i now have a raw lava eel',
                     1585:'i can catch a lava eel with my oily fishing rod',
                     1581:"i can make an oily fishing rod with gerrant's slime",
                     1582:"i can make an oily fishing rod with gerrant's slime"}
            assert lines[item] in text
            expected = {1581:[OIL],1582:[ROD],1585:['eel-entry' if pack(state)[313] else ROD],
                        2148:['eel-cook'],2149:['phoenix','black-arm','gang']}
            assert event['next'] in expected[item]
    elif step == OIL:
        assert (item,event['next']) == (1582,ROD) and count >= 1 and source in ('held','bank','brew','canifis')
    else:
        assert step == ROD and (item,event['next']) == (1585,'eel-entry') and count >= 1
        assert event['bait'] == items(state['inventory'])[313] >= 1
        assert source in ('held','bank','coat','recoat')
        if event['baitSource']=='held':
            assert pack(start)[313] or any(r['itemId']==313 and r['tick']<=tick for r in receipts)
        else:
            assert any(r['itemId']==313 and r['source']==event['baitSource'] and r['tick']<=tick for r in receipts)
        evidence.update(bait=event['bait'], baitSource=event['baitSource'])
    return evidence


def source_check(case, initial, trace, receipts, checks, faults, end):
    goal = case['supplyTarget']
    item, source = goal['id'], goal['source']
    assert goal['count'] == 1 and source == case['fixture']['source'] and item == case['fixture']['itemId']
    carried, banked = pack(initial)[item], items(trace[0]['bank'])[item]
    if source == 'held':
        assert carried == 1 and not banked and not any(r['itemId']==item for r in receipts)
        proof = dict(itemId=item,source=source,tick=initial['tick'],acquired=carried)
    else:
        assert not carried and banked == int(source=='bank')
        proof, = [r for r in receipts if r['source']==source and r['itemId']==item]
        assert proof['acquired'] >= goal['count'] and initial['tick'] <= proof['tick'] <= end
        if source == 'bank':
            assert 'I02' in faults and faults['I02']['gained'] == proof['tick']
        if case['fixture'].get('fault') in ('oil-pile','oil-pile-second','rod-pile','oil-jatix','rod-harry'):
            assert proof['acquired'] == 1 and faults['I02']['gained'] == proof['tick']
            assert faults['I02']['retry'] == proof['dispatch'] and 'engine' in proof
            if item == 313:
                assert pack(trace[-1])[313] == pack(trace[-1])[1585] == 1
            else:
                previous = proof
                for step in (('fill','mix','brew') if item == 229 else ('coat',)):
                    recipe, = [r for r in receipts if r['source'] == step]
                    assert previous['tick'] <= recipe['dispatch'] < recipe['tick'] <= end
                    assert previous['engine'] < recipe['engine']
                    previous = recipe
                assert not pack(trace[-1])[item] and pack(trace[-1])[previous['itemId']] == 1
    checks['source-'+source] = proof
    # An intermediate can be consumed by the next recipe in this same handoff.
    checks['required-items'] = dict(id=item, count=proof['acquired'], tick=proof['tick'])
    faults.setdefault('I02',{}).update(source=source, itemId=item, tick=proof['tick'], completed=end)


def verify(case, initial, live, events, trace, queen, bird, code):
    if code and case['outcome'] == 'pass':
        errors = named(events,'heroes-exit')
        raise AssertionError(errors[-1]['message'] if errors else f'Controller exit {code}. Inspect task.log.')
    before, after = stock(case,initial,live,trace), state(live)
    f, steps = case['fixture'], case['steps']
    mode = f.get('fault','')
    assert live['questJournal'] == initial['questJournal']
    deaths, restart = f.get('deaths',0), mode.endswith('-restart')
    accepts = verify_journal(events, 1+deaths+int(restart), initial)
    assert accepts[0]['lifeId'] == initial['player']['lifeId'] and accepts[-1]['lifeId'] == live['player']['lifeId']
    assert len(named(events,'heroes-death')) == len(named(events,'heroes-respawn')) == deaths
    faults = {}
    if 'I01' in case['scenarios']:
        assert before['slots'] == 28-f['slots']
        faults['I01'] = dict(free=f['slots'], after=28-after['slots'], protected=bool(f.get('protected')))
    if 'Q01' in case['scenarios']:
        faults['Q01'] = dict(questPoints=55, herblore=before['herblore'], journal=before['journal'],
                             pack=before['pack'], bank=trace[0]['bank'])
    if case['outcome']=='block':
        failure = single(events,'heroes-exit')
        assert code == 1 and case['reason'] in failure['message'] and not queen and not bird
        assert not any(named(events,label) for label in READY.values())
        assert len(trace)==1 and pack(initial)==pack(live) and not named(events,'heroes-eel-gerrant')
        if f.get('herblore') == 24:
            assert single(events,'heroes-eel-no-route')['herblore'] == 24
        return dict(outcome='block', reason=case['reason'], faults=faults,
                    checks={'blocked':dict(reason=failure['message'],preserved=after)})
    assert code == 0 and not named(events,'heroes-exit')
    assert deaths or initial['player']['lifeId'] == live['player']['lifeId']
    assert not any(r['event']=='stock' and not pack(r)[1583] for r in trace) or deaths
    receipts = withdrawals(events,trace) + recipes(case,events,trace) + gerrant(events,trace) + supplies(events,trace)
    receipts.sort(key=lambda r:r['tick'])
    chosen = [named(events,READY[step])[0 if i==0 and len(steps)==2 else -1] for i,step in enumerate(steps)]
    checks, handoffs = {}, []
    prior = None
    for i, (step,event) in enumerate(zip(steps,chosen)):
        segment = events[:events.index(event)+1]
        if prior:
            assert prior['next'] == step and events.index(chosen[i-1]) < events.index(event)
            phase = next(e for e in events[events.index(chosen[i-1])+1:] if e['name'] == 'heroes-'+step)
            assert events.index(phase) < events.index(event) and phase['state']['tick'] >= prior['tick']
            assert pack(prior['observed']) == pack(phase['state']) and tile(prior['observed']) == tile(phase['state'])
        proof = handoff(step,event,segment,prior if prior and prior['lifeId']==event['lifeId'] else None,receipts)
        if step == 'sarim-return':
            assert proof['source'] == 'entrana' and proof['start'] == before['tile']
            proof['next'] = KIT
        if step == KIT and not deaths:
            opening = pack(initial) + items(trace[0]['bank'])
            top = next((id for id in PRIORITY if opening[id]), None)
            if top:
                assert event['itemId'] == top and event['source'] == ('held' if pack(initial)[top] else 'bank')
            if f.get('itemId') and steps[-1]==KIT:
                assert event['itemId'] == f['itemId'] and event['source'] == f['source']
        prior = proof
        checks['handoff-'+str(i+1)] = proof
        handoffs.append(dict(step=step,tick=proof['tick'],evidence=proof))
    end = prior['tick']
    assert accepts[-1]['tick'] <= end <= live['tick'] and prior['lifeId'] == live['player']['lifeId']
    assert tile(prior['observed']) == after['tile'] and pack(prior['observed']) == pack(live)
    assert items(prior['observed']['equipment']) == items(live['equipment'])
    assert all(r['tick'] <= end for r in receipts)
    prior.update(effects=receipts,engine=trace)
    faults.update(eel_probes.verify(case,initial,live,events,trace,queen,bird,end))
    if pack(initial)[2778]:
        saved = single(events,'heroes-eel-clue')
        assert saved['itemId']==2778 and saved['count']==saved['bankAfter']-saved['bankBefore']==1
        assert not pack(live)[2778] and items(trace[-1]['bank'])[2778] == 1
        assert saved['tick'] < named(events,'heroes-eel-gerrant')[0]['tick']
        faults['Q01'].update(clue=saved['tick'])
    if 'supplyTarget' in case:
        source_check(case,initial,trace,receipts,checks,faults,end)
    if 'Q01' in faults:
        faults['Q01'].update(itemId=prior['itemId'],source=prior['source'],tick=end)
    return dict(outcome='pass',checks=checks,faults=faults,handoffs=handoffs)


def exercise(game, case, initial):
    mode = case['fixture'].get('fault','')
    preloads = [HERE/'stale.ts'] if 'R02' in case['scenarios'] else []
    if mode:
        kit = (mode.startswith('kit-') and mode != 'kit-death') or mode.endswith('-walk') or mode=='gerrant-reissue'
        preloads.append(HERE/('eel-kit-faults.ts' if kit else 'eel-faults.ts'))
    lite = game.lite
    controller = game.start_script(ice.SCRIPT, env=environment(game), preload=preloads)
    cut = eel_probes.wait_for_recovery_funding(game, controller) if stops_at_recovery_funding(case) else None
    code = controller.wait()
    events = ice.records(game.directory/'task.log')
    restart = mode.endswith('-restart')
    if restart:
        assert len(case['steps']) == 1 and code == 143 and lite.poll() is None
        cut = single(events,'heroes-eel-fault')
        assert cut['signal']=='SIGTERM' and cut['fault']==mode
        code = game.start_script(ice.SCRIPT,log='resume.log',env={'RS_HEROES_STOP':case['steps'][-1]}).wait()
        resumed = ice.records(game.directory/'resume.log')
        entry = single(resumed,'heroes-preflight-result')
        assert entry['tick'] > cut['tick']
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts)==1+int(restart)
    lines = (game.directory/'engine.log').read_text().splitlines()
    def records(prefix):
        return [json.loads(line[len(prefix):]) for line in lines if line.startswith(prefix)]
    if cut:
        return eel_probes.recovery_funding(case,initial,game.state(),events,records('[heroes-eel] '),cut,code)
    result = verify(case,initial,game.state(),events,records('[heroes-eel] '),records('[heroes-gloves] '),
                    records('[heroes-feather] '),code)
    if restart:
        result['plannedStops'] = {'1':dict(exit=143,interrupted=cut['tick'],resumed=entry['tick'])}
    return result


def reload(game, case, live, reloaded):
    assert saved_stage(game.directory/'checkpoint.sav') == 1
    if stops_at_recovery_funding(case):
        saved = ice.inspect(reloaded, 1)
        assert [live['player'][k] for k in ('worldX','worldZ','level')] == saved['tile']
        assert pack(live) == pack(reloaded)
        assert not live['equipment'] and not saved['worn']
        assert live['questJournal'] == reloaded['questJournal'] and live['questPoints'] == saved['questPoints'] == 55
        return {'saved-checkpoint': saved}
    before, saved = state(live), state(reloaded)
    assert live['questJournal'] == reloaded['questJournal']
    assert {k:v for k,v in before.items() if k!='prayer'} == {k:v for k,v in saved.items() if k!='prayer'}
    return {'saved-checkpoint':dict(saved,prayerAtExit=before['prayer'])}

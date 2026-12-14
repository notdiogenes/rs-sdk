"""Taverley checkpoint evidence. Distinguish engine ticks from controller ticks."""
import json
from pathlib import Path
from collections import Counter

import dungeon_probes
from dungeon_cases import ENTRY, JAIL, KEY, STEPS, ITEMS, TOP, BELOW, EAST, INSIDE, OUTSIDE, seed
import heroes_eel as eel
import heroes_entrana as ferry
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile

HERE = Path(__file__).resolve().parent
DUKE = "I seek a shield that will protect me from the dragon's breath."
VELRAK = ["So... do you know anywhere good to explore?",'Yes please!']


class DungeonGame(eel.EelGame):
    def _spawn(self, command, cwd, env, log):
        if log=='engine.log':
            command = [command[0], '--preload', HERE/'dungeon-engine.ts', *command[1:]]
        return super()._spawn(command,cwd,env,log)


def create_game(case,*args):
    if case['steps'] not in STEPS or case['fixture'].get('group')!='dungeon':
        raise ValueError('Unsupported dungeon fixture: '+case['id'])
    game = DungeonGame(*args)
    game.case = case
    return game


def frame(event,life):
    state = ferry.frame(event,life)
    assert event['position']==dict(zip(('x','z','level'),tile(state))) and event['questPoints']==55
    assert event['shield']==1540 and items(state['equipment'])[1540]==1 and tile(state)[2]==0
    inventory = items(state['inventory'])
    assert inventory[1583]==1 and inventory[1585]==event['rod']>=1 and inventory[313]==event['bait']>=1
    assert inventory[1591]==event['jail'] and inventory[1590]==event['dusty']
    assert event['freeSlots']==28-len(state['inventory'])
    return state


def crossing(events, life, loc, approach, destination, use=False):
    id,x,z = loc
    landing = [e for e in named(events,'heroes-eel-landing') if (e['id'],e['x'],e['z'])==loc
               and tile(e['state'])==destination][-1]
    after = frame(landing,life)
    prior = events[:events.index(landing)]
    sent = [e for e in named(prior,'heroes-eel-cross') if (e['id'],e['x'],e['z'])==loc
            and tile(e['state'])==approach][-1]
    before = frame(sent,life)
    params = dict(locId=id,x=x,z=z)
    if use:
        assert sent['itemId']==1591 and sent['jail']==landing['jail']==1
        params.update(itemSlot=sent['itemSlot'])
    else:
        assert sent['optionIndex']==1 and not sent.get('itemId')
        params.update(optionIndex=1)
    packet = [p for p in ferry.actions(prior,'useItemOnLoc' if use else 'interactLoc') if p['parameters']==params][-1]
    assert prior.index(packet)<prior.index(sent) and tile(packet['before'])==approach
    assert packet['before']['tick']==sent['tick']<landing['tick']
    if use:
        assert packet['item']['id']==1591
    assert all(pack(before)[i]==pack(after)[i] for i in (1583,1585,313,1540,1591))
    return dict(id=id,x=x,z=z,approach=approach,landing=destination,dispatch=sent['tick'],tick=landing['tick'],
                itemId=sent.get('itemId'),attempts=sum(e['id']==id for e in named(prior,'heroes-eel-cross')))


def dialogue(events, gain, npc, texts):
    packet = [p for p in ferry.actions(events,'talkToNpc') if (p.get('target') or {}).get('id')==npc][-1]
    index = packet['parameters']['npcIndex']
    if npc==741:
        assert gain['npcId']==741 and gain['index']==index and tile(gain['state'])[2]==1
    else:
        opened = named(events,'heroes-eel-velrak')[-1]
        assert opened['index']==index and opened['id']==798 and opened['optionIndex']==1
        assert opened['tick']==packet['before']['tick'] and opened['lifeId']==gain['lifeId']
    choices = [p for p in ferry.actions(events[events.index(packet)+1:],'clickDialogOption') if p.get('option') in texts]
    assert [e['option'] for e in choices]==texts
    assert packet['before']['tick']<=choices[0]['before']['tick']<=choices[-1]['before']['tick']<gain['tick']
    assert (gain['itemId'],gain['before'],gain['after'])==(1540 if npc==741 else 1590,0,1)
    assert items(gain['state']['inventory'])[gain['itemId']]==1
    return dict(npcId=npc,index=index,dispatch=packet['before']['tick'],tick=gain['tick'],
                choices=[(e['option'],e['before']['tick']) for e in choices])


def result(ready):
    state = frame(ready,ready['lifeId'])
    assert not state['dialog'] and state['modal']==-1
    return dict(tick=ready['tick'],lifeId=ready['lifeId'],next=ready['next'],observed=state,source=ready['source'])


def entry(events, ready, trace):
    proof = result(ready)
    life = ready['lifeId']
    start = named(events,'heroes-eel-entry')[-1]
    assert start['lifeId']==life and tile(ready['state'])==EAST
    assert ready['next']==('eel-gate' if ready['dusty'] else JAIL)
    assert start['state']['tick']<=ready['tick']
    ladder = [e for e in named(events,'heroes-eel-landing') if e['id']==1759]
    gear = named(events,'heroes-eel-shield-ready')
    if ladder:
        assert len(ladder)==len(gear)==1
        kit = gear[0]
        assert kit['itemId']==1540 and kit['wornSlot']==5 and kit['count']==1
        assert items(ferry.frame(kit,life)['equipment'])[1540]==1
        source = kit['source']
        assert source==ready['source'] or tile(start['state'])==[2888,9831,0]
        if source=='duke-reissue':
            duke = single(events,'heroes-eel-duke')
            prior = events[:events.index(duke)]
            assert any(1540 in e['ids'] and not items(e['stock'])[1540] for e in named(prior,'heroes-eel-bank'))
            proof['issuer'] = dialogue(prior,duke,741,[DUKE])
            assert any(a['bank']==b['bank'] and b['level']==1 for a,b in eel.changes(trace,[1540]))
        if source!='worn':
            equip = [p for p in ferry.actions(events[:events.index(kit)],'useInventoryItem')
                     if (p.get('item') or {}).get('id')==1540][-1]
            assert equip['before']['tick']<kit['tick']
            assert any(items(a['inventory'])[1540]==1 and not items(b['inventory'])[1540] and
                       items(b['equipment'])[1540]==1 for a,b in zip(trace,trace[1:]))
        down = crossing(events,life,(1759,2884,3397),TOP,BELOW)
        attempt = [e for e in named(events,'heroes-eel-cross') if e['id']==1759][-1]
        assert kit['tick']<=down['dispatch'] and attempt['meals']>=8
        assert attempt['freeSlots'] >= (1 if attempt['dusty'] else 2 if attempt['jail'] else 3)
        proof.update(ladder=down,shield=kit['tick'],keySource=ready['keySource'])
    else:
        assert ready['source']=='worn' and tile(start['state']) in (BELOW,[2888,9831,0])
        assert not any(p['parameters']['locId']==1759 for p in ferry.actions(events,'interactLoc'))
    door = crossing(events,life,(2143,2889,9831),[2888,9831,0],EAST)
    assert (not ladder or down['tick']<=door['dispatch']) and door['tick']<=ready['tick']
    proof.update(prison=door,itemId=1540,count=1)
    return proof


def jailer(events, native):
    defeats = named(events,'heroes-eel-jailer-defeat')
    assert len(native)==3*len(defeats)
    assert len(named(events,'heroes-eel-jail-received'))==sum(r['event']=='pickup' for r in native)
    receipts = []
    begin = 0
    for i,defeat in enumerate(defeats):
        credit,drop,take = native[i*3:i*3+3]
        assert credit['event']=='credit' and drop['event']=='drop' and take['event'] in ('pickup','expired')
        assert credit['tick']==drop['tick']<take['tick'] and not take['active']
        assert all(r['attempt']==i+1 and r['stage']==1 and r['qp']==55 and r['worn']==1 for r in (credit,drop,take))
        assert not credit['held'] and not drop['held'] and drop['count']==1 and take['itemId']==drop['itemId']==1591
        assert defeat['npcId']==credit['npcId']==201 and credit['index']==defeat['index']
        assert defeat['damage']>0 and defeat['evidence'] in ('server_credit','zero_hitpoints')
        x,z,index = credit['x'],credit['z'],credit['index']
        assert all((r['x'],r['z'],r['level'])==(x,z,0) for r in (credit,drop,take,defeat))
        life = defeat['lifeId']
        frame(defeat,life)
        before = events[begin:events.index(defeat)]
        attack = [p for p in ferry.actions(before,'interactNpc') if (p.get('target') or {}).get('id')==201
                  and p['parameters']==dict(npcIndex=index,optionIndex=2)][-1]
        assert defeat['attackTick']<=attack['before']['tick']<=defeat['killTick']<=defeat['tick']
        assert any(a['tick']==attack['before']['tick'] and a['index']==index and a['lifeId']==life
                   for a in named(before,'heroes-eel-jailer-attack'))
        after = events[events.index(defeat)+1:]
        if take['event']=='pickup':
            gain = named(after,'heroes-eel-jail-received')[0]
            assert take['before']==0 and take['after']==take['held']==gain['after']==1
            bag = frame(gain,life)
            assert items(bag['inventory'])[1591]==1 and not gain['before']
            packet = [e for e in ferry.actions(after[:after.index(gain)],'pickupItem')
                      if e['parameters']==dict(x=x,z=z,itemId=1591)][-1]
            assert defeat['tick']<=packet['before']['tick']==gain['scanTick']<gain['tick']
            assert any(e['tick']==gain['scanTick'] and e['index']==index for e in named(after,'heroes-eel-jail-pickup'))
        else:
            gain = named(after,'heroes-eel-jail-expired')[0]
            assert not take['held'] and not pack(frame(gain,life))[1591]
        assert (gain['x'],gain['z'],gain['index'],gain['itemId'])==(x,z,index,1591)
        begin = events.index(gain)+1
        receipts.append(dict(index=index,attack=attack['before']['tick'],defeat=defeat['killTick'],lifeId=life,
                             source=gain['source'],effect=take['event'],tick=gain['tick'],engine=[credit,drop,take]))
    return receipts


def jail(events, ready, trace, native):
    proof = result(ready)
    start = named(events,'heroes-eel-jail')[0]
    assert ready['next']==KEY and ready['itemId']==1591 and ready['count']==ready['jail']==1
    assert not ready['dusty'] and tile(ready['state'])==INSIDE
    assert not any(e['id']==2631 and e['z']!=9690 for e in named(events,'heroes-eel-cross'))
    door = crossing(events,ready['lifeId'],(2631,2931,9690),OUTSIDE,INSIDE,True)
    assert start['tick']<=door['dispatch']<door['tick']<=ready['tick']
    kills = jailer(events,native)
    if kills:
        assert kills[-1]['effect']=='pickup' and kills[-1]['tick']<=door['dispatch']
        assert kills[-1]['source']==ready['source'] or (ready['source']=='held' and named(events,'heroes-dungeon-fault'))
        assert any(a['bank']==b['bank'] for a,b in eel.changes(trace,[1591]))
    else:
        assert start['jail']==1 and ready['source'] in ('held','bank')
    proof.update(door=door,kills=kills,itemId=1591,count=1)
    return proof


def key(events, ready, trace):
    proof = result(ready)
    assert ready['next']=='eel-gate' and ready['itemId']==1590 and ready['count']==ready['dusty']==1
    assert ready['jail']==1 and tile(ready['state'])==OUTSIDE
    door = crossing(events,ready['lifeId'],(2631,2931,9690),INSIDE,OUTSIDE)
    grants = named(events,'heroes-eel-key-received')
    receipts = []
    begin = 0
    for grant in grants:
        assert grant['lifeId']==ready['lifeId'] and grant['source'] in ('velrak','velrak-reissue')
        receipts.append(dialogue(events[begin:events.index(grant)],grant,798,VELRAK))
        begin = events.index(grant)+1
    if grants:
        assert grants[-1]['tick']<=door['dispatch']
        assert grants[-1]['source']==ready['source'] or (ready['source']=='held' and named(events,'heroes-dungeon-fault'))
        assert len([b for a,b in eel.changes(trace,[1590]) if a['bank']==b['bank']])>=len(grants)
    else:
        assert ready['source']=='held' and named(events,'heroes-eel-key')[0]['dusty']==1
    if len(grants)==2:
        assert len(named(events,'heroes-eel-key-lost'))==1
        reopened = crossing(events,ready['lifeId'],(2631,2931,9690),OUTSIDE,INSIDE,True)
        assert grants[0]['tick']<reopened['tick']<grants[1]['tick']
    assert door['tick']<=ready['tick']
    proof.update(door=door,grants=receipts,itemId=1590,count=1)
    return proof


def proof_source(case, initial, trace, ready, receipts, proof):
    item,source = case['fixture']['itemId'],case['fixture']['source']
    assert case['supplyTarget']==dict(id=item,count=1,source=source)
    if case['fixture'].get('bypass'):
        assert item==1590 and ready['source']=='dusty-key' and proof['source']==source
    else:
        assert ready['source']==source
    assert pack(ready['state'])[item]==1
    assert items(initial['inventory'])[item]==int(source=='held')
    assert items(initial['equipment'])[item]==int(source=='worn')
    assert items(trace[0]['bank'])[item]==int(source=='bank')
    if source in ('held','worn'):
        detail = dict(tick=initial['tick'],observed=source)
    elif source=='bank':
        detail, = [r for r in receipts if r['source']=='bank' and r['itemId']==item]
    elif source=='spawn-m45-152-0-20-38':
        detail = proof['spawn']
    elif source=='duke-reissue':
        detail = proof['issuer']
    elif source in ('jailer','jailer-reissue'):
        detail = proof['kills'][-1]
        assert detail['effect']=='pickup' and detail['source']==source
    else:
        assert source in ('velrak','velrak-reissue')
        detail = proof['grants'][-1]
    assert initial['tick']<=detail['tick']<=ready['tick']
    return dict(itemId=item,source=source,acquired=1,tick=detail['tick'],detail=detail)


def verify(case,initial,live,events,trace,native,queen,bird,code):
    if code and case['outcome']=='pass':
        errors = named(events,'heroes-exit')
        raise AssertionError(errors[-1]['message'] if errors else f'Controller exit {code}. Inspect task.log.')
    f,steps = case['fixture'],case['steps']
    before,after = eel.state(initial),eel.state(live)
    cfg = seed(case)
    assert before['tile']==f['start'] and live['questJournal']==initial['questJournal']
    assert items(initial['inventory'])==items(cfg['inventory'])
    assert before['worn']==sorted((i['slot'],i['id']) for i in cfg['equipment'])
    assert trace and items(trace[0]['bank'])==items(cfg['bank'])
    assert all(r['stage']==1 and r['qp']==55 for r in trace)
    assert all(a['tick']<=b['tick'] for a,b in zip(trace,trace[1:]))
    for row,state in ((trace[0],initial),(trace[-1],live)):
        assert all(items(row[k])==items(state[k]) for k in ('inventory','equipment'))
    deaths, restart = f.get('deaths',0),f.get('fault','').endswith('-restart')
    accepted = verify_journal(events,1+deaths+int(restart),initial)
    life = live['player']['lifeId']
    assert accepted[0]['lifeId']==initial['player']['lifeId'] and accepted[-1]['lifeId']==life
    assert len(named(events,'heroes-death'))==len(named(events,'heroes-respawn'))==deaths
    assert deaths or life==initial['player']['lifeId']
    checks, faults, handoffs = {}, {}, []
    if 'I01' in case['scenarios']:
        assert before['slots']==28-f['slots']
        deposits = ferry.actions(events,'bankDeposit')
        credited = Counter()
        for packet in deposits:
            item = packet['item']['id']
            assert item in (1511,229) and packet['parameters']['amount']==1
            credited[item]+=1
        assert items(trace[-1]['bank'])==items(trace[0]['bank'])+credited
        if case['outcome']=='pass' and f['start'][1]<9600:
            required = 2 if pack(initial)[1591] else 3
            assert sum(credited.values())==max(0,required-f['slots'])
        else:
            assert not credited
        assert pack(initial)[1511]==pack(live)[1511]+credited[1511]
        for item in (1540,1583,313):
            assert pack(initial)[item]==pack(live)[item]
        assert pack(live)[1585]==1
        if f.get('protected'):
            assert pack(initial)==pack(live)
        faults['I01']=dict(free=f['slots'],final=28-after['slots'],protected=bool(f.get('protected')),
                           banked=dict(credited),retained=after['pack'])
    if 'Q01' in case['scenarios']:
        faults['Q01']=dict(questPoints=55,start=before['tile'],arrival=after['tile'],initial=before['pack'])
    if case['outcome']=='block':
        failure = single(events,'heroes-exit')
        assert code==1 and case['reason'] in failure['message'] and not native and not queen and not bird
        assert len(trace)==1 and pack(initial)==pack(live)
        assert not any(named(events,'heroes-'+step+'-ready') for step in ITEMS)
        assert not named(events,'heroes-eel-cross')
        return dict(outcome='block',reason=case['reason'],faults=faults,
                    checks={'blocked':dict(reason=failure['message'],preserved=after)})
    assert code==0 and not named(events,'heroes-exit')
    assert not any(p['parameters'].get('locId')==2631 and p['parameters']['z']!=9690 for action in
                   ('interactLoc','useItemOnLoc') for p in ferry.actions(events,action))
    receipts = eel.withdrawals(events,trace)+eel.recipes(case,events,trace)+eel.gerrant(events,trace)+eel.supplies(events,trace)
    receipts.sort(key=lambda r:r['tick'])
    # Never equate a previous life or a second process with the requested
    # adjacent handoff. Preserve the actual ordered first transition.
    bypass = f.get('bypass')
    if bypass:
        assert steps==[KEY] and case['supplyTarget']==dict(id=1590,count=1,source=f['source'])
        assert not any(named(events,'heroes-eel-'+name) for name in
                       ('key-ready','key-received','jail-ready','velrak','jailer-attack','cast'))
        chosen = [single(events,'heroes-eel-gate-ready')]
    else:
        chosen = [named(events,'heroes-'+step+'-ready')[0 if i==0 and len(steps)==2 else -1]
                  for i,step in enumerate(steps)]

    def bypass_key(span, ready):
        # Both bypasses must use a real key from the east. A west-side
        # restart or an inventory-only assertion cannot prove this boundary.
        from heroes_eel_finish import gate, surface
        gate_proof = gate(span,ready)
        assert ready['source']=='dusty-key' and ready['lifeId']==life and not ready['jail']
        enter = single(span,'heroes-eel-entry-ready')
        inbound = entry(span[:span.index(enter)+1],enter,trace)
        assert enter['lifeId']==life and enter['next']=='eel-gate' and enter['dusty']==1 and not enter['jail']
        assert inbound['tick']<=gate_proof['gate']['dispatch'] and not items(trace[-1]['bank'])[1590]
        assert all(pack(r)[1583]==pack(r)[1585]==items(r['equipment'])[1540]==1 and not pack(r)[1591]
                   for r in trace)
        assert not any(e['id']==2631 for e in named(span,'heroes-eel-cross'))
        assert not any((e.get('target') or {}).get('id')==798 for e in ferry.actions(span,'talkToNpc'))
        gain, = eel.changes(trace,[1590])
        index = trace.index(gain[1])
        assert all(pack(r)[1590]==int(j>=index) for j,r in enumerate(trace))
        proof = dict(gate_proof,itemId=1590,count=1,source=f['source'],entry=inbound)
        receipt, = receipts
        assert receipt['source']=='bank' and receipt['tick']<=inbound['ladder']['dispatch']
        if f['source']=='bank':
            assert not native and enter['keySource']=='bank' and receipt['itemId']==1590
            assert receipt['engine']==gain[1]['tick'] and not named(span,'heroes-eel-key-spawn')
            assert not ferry.actions(span,'pickupItem') and not items(trace[-1]['bank'])
            assert all(pack(r)[313]==1 for r in trace)
        else:
            assert f['source']=='spawn-m45-152-0-20-38' and enter['keySource']=='held' and receipt['itemId']==313
            spawn, = native
            assert spawn['event']=='dusty-spawn' and spawn['stage']==1 and spawn['qp']==55 and spawn['worn']==1
            assert (spawn['x'],spawn['z'],spawn['level'],spawn['itemId'])==(2900,9766,0,1590)
            assert spawn['before']==spawn['bank']==spawn['held']==spawn['stored']==0
            assert spawn['count']==spawn['after']==1
            assert not spawn['active'] and spawn['respawn']>0 and spawn['tick']<=gain[1]['tick']<receipt['engine']
            assert gain[0]['bank']==gain[1]['bank'] and items(gain[1]['bank'])==Counter({313:1})
            assert [gain[1][k] for k in ('x','z','level')]==[2900,9766,0]
            pickup = single(span,'heroes-eel-key-spawn')
            assert pickup['source']==f['source'] and pack(ferry.frame(pickup,life))==pack(gain[1])
            recovery = single(span,'heroes-eel-resupply')
            assert recovery['reason']=='missing rod or bait' and not pack(recovery['state'])[313]
            exit_route = surface(span[:span.index(single(span,'heroes-eel-surface'))+1],life)
            assert span.index(recovery)<span.index(pickup) and pickup['tick']<=exit_route[0]['dispatch']
            assert exit_route[-1]['tick']<=receipt['dispatch'] and items(trace[-1]['bank'])==Counter()
            rod = single(span,'heroes-eel-rod-ready')
            assert rod['baitSource']=='bank' and receipt['tick']<=rod['tick']<=inbound['ladder']['dispatch']
            assert pack(ferry.frame(rod,life))[313]==1
            proof.update(spawn=dict(tick=pickup['tick'],native=spawn),surface=exit_route,bait=receipt)
        return proof

    prior = None
    kills = jailer(events,[] if bypass else native)
    for i,(step,ready) in enumerate(zip(steps,chosen)):
        stop = events.index(ready)
        if prior:
            assert prior['next']==step and events.index(chosen[i-1])<stop
            phase = named(events[events.index(chosen[i-1])+1:stop],'heroes-'+step)[0]
            assert phase['state']['tick']>=prior['tick'] and phase['lifeId']==prior['lifeId']
            assert pack(prior['observed'])==pack(phase['state']) and tile(prior['observed'])==tile(phase['state'])
        if step in (eel.KIT,eel.ROD):
            proof = eel.handoff(step,ready,events[:stop+1],None,receipts)
        else:
            start = next(e for e in accepted if e['lifeId']==ready['lifeId'])
            segment = events[events.index(start):stop+1]
            if step==ENTRY:
                proof = entry(segment,ready,trace)
            elif step==JAIL:
                ids = [j for j,r in enumerate(kills) if r['lifeId']==ready['lifeId'] and r['tick']<=ready['tick']]
                local = [dict(row,attempt=k+1) for k,j in enumerate(ids) for row in native[3*j:3*j+3]]
                proof = jail(segment,ready,trace,local)
            elif bypass:
                proof = bypass_key(segment,ready)
            else:
                proof = key(segment,ready,trace)
        prior = proof
        checks['handoff-'+str(i+1)]=proof
        handoffs.append(dict(step=step,tick=proof['tick'],evidence=proof))
    assert prior['lifeId']==life and accepted[-1]['tick']<=prior['tick']<=live['tick']
    assert tile(prior['observed'])==after['tile'] and pack(prior['observed'])==pack(live)
    assert (5,1540) in after['worn'] and items(live['inventory'])[1585] and items(live['inventory'])[313]
    assert all(r['tick']<=prior['tick'] for r in receipts)
    prior.update(stock=trace,effects=receipts,jailer=kills)
    faults.update(dungeon_probes.verify(case,initial,live,events,trace,queen,bird,prior['tick']))
    if 'supplyTarget' in case:
        proof = proof_source(case,initial,trace,chosen[-1],receipts,prior)
        checks['source-'+proof['source']]=proof
        checks['required-items']=dict(id=proof['itemId'],count=pack(live)[proof['itemId']])
        faults.setdefault('I02',{}).update(source=proof['source'],itemId=proof['itemId'],tick=proof['tick'])
    return dict(outcome='pass',checks=checks,faults=faults,handoffs=handoffs)


def exercise(game, case, initial):
    mode = case['fixture'].get('fault','')
    preloads = [HERE/'stale.ts'] if 'R02' in case['scenarios'] else []
    if mode:
        preloads.append(HERE/'dungeon-faults.ts')
    lite = game.lite
    controller = game.start_script(ice.SCRIPT,env=eel.environment(game),preload=preloads)
    funding = None
    if case['fixture'].get('recoveryBoundary') == 'recovery-funding':
        from eel_probes import wait_for_recovery_funding

        funding = wait_for_recovery_funding(game, controller)
    code = controller.wait()
    events = ice.records(game.directory/'task.log')
    restart = mode.endswith('-restart')
    if restart:
        assert len(case['steps'])==1 and code==143 and lite.poll() is None
        cut = single(events,'heroes-dungeon-fault')
        assert cut['signal']=='SIGTERM' and cut['fault']==mode
        code = game.start_script(ice.SCRIPT,log='resume.log',env={'RS_HEROES_STOP':case['steps'][-1]}).wait()
        resumed = ice.records(game.directory/'resume.log')
        resumed_entry = single(resumed,'heroes-preflight-result')
        assert resumed_entry['tick']>cut['tick']
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts)==1+int(restart)
    lines = (game.directory/'engine.log').read_text().splitlines()
    def records(prefix):
        return [json.loads(line[len(prefix):]) for line in lines if line.startswith(prefix)]
    if funding:
        from rockslide import verify_empty_recovery

        fault = single(events, 'heroes-dungeon-fault')
        assert case['steps'] == [ENTRY] and fault['fault'] == 'entry-death'
        assert fault['id'] == 1759 and tile(fault['state']) == TOP
        assert all(pack(fault['state'])[item] == 1 for item in (1583, 1585, 313, 1540))
        retained = Counter() if case['fixture']['skull'] else Counter({379: 3})
        return verify_empty_recovery(case, initial, game.state(), events, records('[heroes-eel] '),
                                     'heroes-dungeon-fault', retained, funding, code)
    result = verify(case,initial,game.state(),events,records('[heroes-eel] '),records('[heroes-jailer] '),
                    records('[heroes-gloves] '),records('[heroes-feather] '),code)
    if restart:
        result['plannedStops']={'1':dict(exit=143,interrupted=cut['tick'],resumed=resumed_entry['tick'])}
    return result


def reload(game, case, live, reloaded):
    if case['fixture'].get('recoveryBoundary') == 'recovery-funding':
        from world import saved_stage

        stage = saved_stage(game.directory/'checkpoint.sav')
        assert stage == 1
        return ice.verify_funded_reload(live, reloaded, stage)
    return eel.reload(game,case,live,reloaded)

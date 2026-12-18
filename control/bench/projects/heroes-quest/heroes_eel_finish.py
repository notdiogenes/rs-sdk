"""Heroes' eel completion. Prove dispatched crossings, casts and conversions."""
from collections import Counter
import json
from pathlib import Path
from local_game import LocalGame, checkpoint_bytes, read_json, wait_for
from suite import require

from dungeon_cases import ENTRY, KEY, TOP, BELOW, EAST as PRISON
from eel_finish_cases import KIT, GATE, FISH, COOK, STEPS, EAST, WEST, seed
import eel_finish_probes as probes
import heroes_dungeon as dungeon
import heroes_eel as eel
import heroes_entrana as ferry
import ice_bench as ice
from ice_death import items, pack
from ice_dialog import single, verify_journal
from ice_lair import named
from rockslide import tile

HERE = Path(__file__).resolve().parent
def reload(game, case, live, reloaded):
    from rockslide import empty_recovery
    from world import saved_stage

    if case['steps'] != [GATE] or not empty_recovery(case):
        return eel.reload(game, case, live, reloaded)
    assert saved_stage(game.directory/'checkpoint.sav') == 1
    saved = ice.inspect(reloaded, 1)
    # The native coin gain can leave a transient dialogue on the live frame.
    # The reopened save still has to be closed and retain its persistent fields.
    assert live['modalInterface'] == -1
    entry = dict(live, dialog=dict(live['dialog'], isOpen=False))
    assert ice.inspect(entry, 1) == saved and saved['questPoints'] == 55
    assert live['questJournal'] == reloaded['questJournal']
    return {'saved-checkpoint': saved}


class EelFinishGame(eel.EelGame):
    def reload(self):
        step = self.case['steps'][-1]
        player = self.state()['player'] if step == FISH else None
        fishing_in_combat = player and player['worldZ'] > 9000 and player['combat']['inCombat']
        if step != GATE and not fishing_in_combat:
            return super().reload()
        # Aggressive dragons can block logout from either checkpoint. Save
        # the verified tile using the disposable world's native shutdown.
        previous = self.save.stat()
        engine = self.checkpoint_engine
        require(engine.poll() is None and self.lite.poll() is None, 'Eel route disconnected before checkpoint')
        engine.terminate()
        require(engine.wait(timeout=60) == 0, 'Eel route engine failed to shut down cleanly')
        self.lite.wait(timeout=30)
        data = checkpoint_bytes(self.save, previous)
        require(data, 'Missing fresh eel checkpoint save')
        (self.directory / 'checkpoint.sav').write_bytes(data)
        command, cwd, env = self.engine_start
        # EelGame adds the fault preloads before HeroesGame records engine_start.
        # The reload is a new world and must not replay markers from the test.
        clean_command = [command[0], *command[command.index('src/app.ts'):]]
        restarted = LocalGame._spawn(self, clean_command, cwd, env, 'reload-engine.log')
        version = wait_for(lambda: read_json(f'http://127.0.0.1:{self.web_port}/api/version'),
                           (restarted,), 60, 'Eel route engine did not restart')
        require(version == self.version, 'Engine version changed on eel checkpoint restart')
        return self.attach('reload-lite.log')


def create_game(case, *args):
    if case['steps'] not in STEPS or (case.get('fixture') or {}).get('group')!='eel-finish':
        raise ValueError('Pending unsupported eel site or handoff: '+case['id'])
    game = EelFinishGame(*args)
    game.case = case
    return game


def active(e,life):
    s = ferry.frame(e,life)
    assert tile(s)==[e['position'][k] for k in ('x','z','level')] and e['questPoints']==55
    assert tile(s)[2]==0 and items(s['inventory'])[1583]==1
    return s


def crossing(events,life,loc,start,end,key=False):
    """A reverse trip can be out of bait. Check preservation on both sides."""
    id,x,z = loc
    arrival = [r for r in named(events,'heroes-eel-landing') if (r['id'],r['x'],r['z'])==loc and
               tile(r['state'])==end and r['lifeId']==life][-1]
    after = active(arrival,life)
    span = events[:events.index(arrival)]
    send = [r for r in named(span,'heroes-eel-cross') if (r['id'],r['x'],r['z'])==loc and
            tile(r['state'])==start and r['lifeId']==life][-1]
    before = active(send,life)
    assert before['tick'] < after['tick']
    expected = dict(locId=id,x=x,z=z)
    if key:
        assert send['itemId']==1590 and pack(before)[1590]==1
        expected['itemSlot'] = send['itemSlot']
    else:
        assert send['optionIndex']==1 and not send.get('itemId')
        expected['optionIndex']=1
    packet = [p for p in ferry.actions(span,'useItemOnLoc' if key else 'interactLoc')
              if p['parameters']==expected][-1]
    assert span.index(packet)<span.index(send) and packet['before']['tick']==send['tick']
    assert tile(packet['before'])==start
    if key:
        assert packet['item']['id']==1590
    for s in (before,after):
        assert items(s['equipment'])[1540]==1
    assert all(pack(before)[i]==pack(after)[i] for i in (1583,1585,313,1591,1590,2148,2149))
    return dict(id=id,approach=start,landing=end,dispatch=send['tick'],tick=arrival['tick'],parameters=expected)


def gate(events,ready):
    life = ready['lifeId']
    s = dungeon.frame(ready,life)
    assert ready['next']==FISH and tile(s)==WEST and ready['dusty']==1
    phase = named(events,'heroes-eel-gate')[-1]
    span = events[events.index(phase):]
    initial = active(phase,life)
    assert all(pack(s)[id]==pack(initial)[id] for id in (1590,1585,313,1583,1540))
    proof = dungeon.result(ready)
    if ready['source']=='west':
        assert tile(initial)==WEST and not named(span,'heroes-eel-cross')
    else:
        assert ready['source']=='dusty-key'
        proof['gate'] = crossing(span,life,(2623,2924,9803),EAST,WEST,True)
        assert proof['gate']['tick']<=ready['tick']
    return proof


def surface(events,life):
    result = []
    for loc,start,end in [((2623,2924,9803),WEST,EAST),((2143,2889,9831),PRISON,[2888,9831,0]),
                          ((1755,2884,9797),BELOW,TOP)]:
        proof = crossing(events,life,loc,start,end)
        if result:
            assert proof['dispatch']>=result[-1]['tick']
        result.append(proof)
    east = single(events,'heroes-eel-gate-east')
    final = single(events,'heroes-eel-surface')
    assert tile(active(east,life))==EAST and tile(active(final,life))==TOP
    assert result[0]['tick']<=east['tick']<=result[1]['dispatch'] and result[-1]['tick']<=final['tick']
    return result


def maze_trip(events,got):
    """Require a scouting round trip, then a second round trip with the catch."""
    life = got['lifeId']
    phase = named(events[:events.index(got)],'heroes-eel-fish')[-1]
    start = events.index(phase)
    end = next(i for i in range(events.index(got)+1,len(events)) if events[i]['name'] in
               ('heroes-eel-resupply','heroes-eel-fish-ready','heroes-eel-fish'))
    span = events[start:end]
    assert tile(active(phase,life))==[3029,3852,0]
    assert len(named(span,'heroes-eel-caught'))==1
    crossed = named(span,'heroes-eel-web-through')
    assert [r['inbound'] for r in crossed]==[True,False,True,False]
    trips = []
    previous = phase
    for arrival in crossed:
        inbound = arrival['inbound']
        before = span[span.index(previous)+1:span.index(arrival)]
        here,there = (3029,3031) if inbound else (3031,3029)
        send = named(before,'heroes-eel-web-walk')[-1]
        assert send['inbound']==inbound and (send['id'],send['x'],send['z'])==(734,there,3852)
        packet = [p for p in ferry.actions(before,'walkTo') if
                  p['parameters']['x']==there and p['parameters']['z']==3852][-1]
        assert before.index(packet)<before.index(send)
        assert previous['tick']<=packet['before']['tick']==send['tick']==arrival['dispatch']<arrival['tick']
        first,last = active(send,life),active(arrival,life)
        assert tile(packet['before'])==tile(first)==[here,3852,0] and tile(last)==[there,3852,0]
        for state in (first,last):
            assert pack(state)[946]==pack(state)[1585]==items(state['equipment'])[1540]==1
            assert pack(state)[2148]==int(len(trips)==3)
        assert pack(first)[313]==pack(last)[313]
        cuts = []
        for use in [p for p in ferry.actions(before,'useItemOnLoc') if p['parameters']['locId']==733]:
            params = use['parameters']
            assert (params['x'],params['z'])==(3030,3852) and use['item']['id']==946
            assert tile(use['before'])==[here,3852,0]
            cut, = [e for e in named(before,'heroes-eel-web-cut') if e['tick']==use['before']['tick']]
            assert before.index(use)<before.index(cut)<before.index(send)
            assert (cut['x'],cut['z'],cut['id'],cut['itemSlot'])==(3030,3852,733,params['itemSlot'])
            assert cut['inbound']==inbound and tile(active(cut,life))==[here,3852,0]
            assert previous['tick']<=cut['tick']<send['tick']
            cuts.append(cut['tick'])
        if not trips and not named(events[:start],'heroes-eel-caught'):
            assert cuts, 'First entrance needs a dispatched knife use'
        trips.append(dict(inbound=inbound,cuts=cuts,dispatch=send['tick'],tick=arrival['tick']))
        previous = arrival
    site = single(span,'heroes-eel-maze-site')
    assert (site['id'],site['x'],site['z'],site['optionIndex'])==(2630,3070,3839,1)
    assert tile(active(site,life))==[3070,3838,0]
    assert trips[0]['tick']<site['tick']<trips[1]['dispatch']
    assert trips[2]['tick']<got['cast']['tick']<got['tick']<trips[3]['dispatch']
    assert all(p['before']['tick']>trips[2]['tick'] for p in ferry.actions(span,'interactLoc')
               if p['parameters']['locId']==2630)
    return trips


def catch(events,got):
    prior = events[:events.index(got)]
    cast = got['cast']
    click = [e for e in named(prior,'heroes-eel-cast') if e['cast']==cast][-1]
    assert click['optionIndex']==1
    x,z = cast['x'],cast['z']
    maze = got['source']=='lava-maze'
    if maze:
        assert click['locId']==2630 and (x,z)==(3070,3839)
        packet = [e for e in ferry.actions(prior,'interactLoc') if
                  e['parameters']==dict(locId=2630,x=x,z=z,optionIndex=1)][-1]
        assert (packet['target']['id'],packet['target']['x'],packet['target']['z'])==(2630,x,z)
        assert tile(packet['before'])==tile(got['state'])==[3070,3838,0]
    else:
        assert got['source']=='taverley' and click['npcId']==800
        packet = [e for e in ferry.actions(prior,'interactNpc') if
                  e['parameters']==dict(npcIndex=cast['index'],optionIndex=1)][-1]
        assert (x,z) in ((2894,9764),(2884,9765)) or z==9766 and 2887<=x<=2891
        assert packet['target']['id']==800
    assert prior.index(packet)<prior.index(click)
    assert packet['target']['reachable'] and packet['option'].lower()=='bait'
    # NearbyNpc.x/z in auditAction are render coordinates. The cast records
    # the authoritative tileX/tileZ and we check adjacency at the catch.
    assert packet['before']['tick']==cast['tick']==click['tick']<got['tick']
    before = active(click,got['lifeId'])
    after = active(got,got['lifeId'])
    assert got['itemId']==2148 and got['spent']==got['acquired']==1
    assert pack(before)[313]==pack(after)[313]+1 and pack(before)[1585]==pack(after)[1585]==1
    assert not pack(before)[2148] and pack(after)[2148]==1 and not pack(after)[2149]
    assert items(before['equipment'])[1540]==items(after['equipment'])[1540]==1
    assert max(abs(tile(after)[0]-x),abs(tile(after)[1]-z))<=1
    receipt = dict(source=got['source'],itemId=2148,cast=cast,dispatch=click['tick'],tick=got['tick'],
                   before=pack(before)[313],after=pack(after)[313],lifeId=got['lifeId'])
    if maze:
        receipt['web'] = maze_trip(events,got)
    return receipt


def conversion(events,done):
    assert done['raw']==2148 and done['cooked']==2149 and done['consumed']==done['acquired']==1
    method = done['source']
    assert method in ('range','fire')
    prior = events[:events.index(done)]
    loc = 2728 if method=='range' else 2732
    packet = [p for p in ferry.actions(prior,'useItemOnLoc') if p['parameters']['locId']==loc and
              p['item']['id']==2148][-1]
    params = packet['parameters']
    site = [params['x'],params['z']]
    later = prior[prior.index(packet):]
    if method=='range':
        event = [e for e in named(later,'food-cooking') if e['raw']==2148 and e['acquired']==1][-1]
        assert event['cooked']==2149 and event['tile']==site and event['level']==0 and event['consumed']==1
    else:
        event = single(later,'heroes-eel-fire')
        assert event['id']==2732 and site==[event['x'],event['z']]==[3245,3246]
        assert event['before']==1 and not event['raw'] and event['cooked']==1
    end = done['state']
    assert pack(end)[2149]==1 and pack(end)[1583]==1 and tile(end)[2]==0
    assert packet['before']['tick']<end['tick'] and max(abs(tile(end)[i]-site[i]) for i in range(2))<=2
    return dict(source=method,itemId=2149,site=site,tick=end['tick'],dispatch=packet['before']['tick'])


def exchanges(events,trace):
    receipts = []
    for label,verify,plus,minus in [('heroes-eel-caught',catch,2148,313),('heroes-eel-conversion',conversion,2149,2148)]:
        actual = eel.changes(trace,[plus],[minus])
        grants = named(events,label)
        assert len(grants)==len(actual), ('Unaccounted eel exchange',label)
        for grant,(a,b) in zip(grants,actual):
            receipt = verify(events,grant)
            assert a['bank']==b['bank'] and a['equipment']==b['equipment'] and pack(b)==pack(grant['state'])
            assert a['level']==b['level']==0 and b['hp']>0
            assert b['x']==tile(grant['state'])[0] and b['z']==tile(grant['state'])[1]
            receipt.update(native=b['tick'])
            receipts.append(receipt)
    return receipts


def finish(step,events,ready,receipts,gang):
    life = ready['lifeId']
    phase = named(events,'heroes-'+step)[-1]
    start = active(phase,life)
    span = events[events.index(phase):]
    end = active(ready,life)
    text = ready['page'].lower()
    item = 2148 if step==FISH else 2149
    source = ready['source']
    assert ready['itemId']==item and ready['count']==pack(end)[item]==1
    assert not end['dialog'] and end['modal']==-1
    assert 'entranan firebird feather - i now have one!' in text
    assert ('i now have a raw lava eel' if step==FISH else 'a cooked lava eel - i now have one!') in text
    journal_index = max(i for i,event in enumerate(span) if event['name']=='quest-journal-read')
    journal = span[journal_index]
    assert journal['component']==7363 and journal['status']=='in-progress' and journal['outcome']=='complete'
    click = [p for p in ferry.actions(span,'clickComponent') if p['parameters']['componentId']==7363][-1]
    assert any(event is click for event in span[:journal_index]) and start['tick']<=click['before']['tick']<ready['tick']
    result = dict(tick=ready['tick'],lifeId=life,source=source,itemId=item,count=1,observed=end,next=ready['next'],
                  page=ready['page'],journal=click['before']['tick'])
    if tile(start)[1]>9000 and (step==COOK or source=='bank'):
        result['surface'] = surface(span,life)
    if source=='held':
        assert pack(start)[item]==1 and not named(span,'heroes-eel-withdraw')
        # On the mainland the kit first retrieves banked 2149. The cooking
        # checkpoint then observes a held eel. Credit that bank source only
        # when the same-life withdrawal and both handoffs agree exactly.
        earlier = events[:events.index(phase)]
        kits = named(earlier,'heroes-eel-kit-ready')
        if step==COOK and kits and kits[-1]['itemId']==item and kits[-1]['source']=='bank':
            kit = kits[-1]
            assert kit['lifeId']==life and kit['count']==1 and pack(kit['state'])==pack(start)
            assert kit['tick']<=start['tick'] and tile(kit['state'])==tile(start)
            gain = [e for e in named(earlier,'heroes-eel-withdraw') if e['id']==item and e['confirmed']][-1]
            assert gain['lifeId']==life and gain['tick']<=kit['tick']
            receipt, = [r for r in receipts if r['source']=='bank' and r['itemId']==item and r['tick']==gain['tick']]
            result['bankedAtKit']=receipt
    else:
        method = ready.get('method',source)
        proof = [r for r in receipts if r['itemId']==item and r['source']==method and
                 start['tick']<=r['tick']<=ready['tick']][-1]
        assert proof['tick']<=click['before']['tick']
        result['effect']=proof
    if step==FISH:
        assert ready['next']==COOK and source in ('held','bank','taverley','lava-maze')
        assert ready['bait']==pack(end)[313] and ready['rod']==pack(end)[1585]==pack(start)[1585]
        assert ready['spent']==pack(start)[313]-pack(end)[313]==int(source in ('taverley','lava-maze'))
        if source in ('held','bank'):
            assert not named(span,'heroes-eel-cast')
        else:
            assert len(named(span,'heroes-eel-caught'))==1 and result['effect']['lifeId']==life
        if source=='lava-maze':
            # The west web landing is itself an aggressive NPC spawn. Require
            # the physical return first, then an independent southwest retreat.
            destination = [3015,3825,0]
            retreat = single(span,'heroes-eel-maze-retreat')
            origin = active(retreat,life)
            assert tile(origin)==tile(click['before'])==[3029,3852,0] and pack(origin)[2148]==1
            assert [retreat['x'],retreat['z'],0]==tile(end)==destination
            assert result['effect']['web'][-1]['tick']<=result['journal']<retreat['tick']
            assert journal_index<span.index(retreat)
            exit_path = span[span.index(retreat)+1:]
            landing = [e for e in named(exit_path,'heroes-eel-walk') if [e['x'],e['z'],0]==destination][-1]
            packet = [e for e in ferry.actions(exit_path[:exit_path.index(landing)],'walkTo')
                      if [e['parameters']['x'],e['parameters']['z'],0]==destination][-1]
            assert tile(active(landing,life))==destination and landing['tolerance']==0
            assert retreat['tick']<=packet['before']['tick']<landing['tick']
            # 17 consecutive observations span 16 whole game ticks. Every
            # observation is after the most recent damage and on one life.
            quiet = named(exit_path[exit_path.index(landing)+1:],'heroes-eel-maze-clear')[-17:]
            assert len(quiet)==17 and landing['tick']<=quiet[0]['tick'] and quiet[-1]['tick']==ready['tick']
            assert not end['player']['inCombat'] and not any(e.get('kind')=='action' and e['outcome']=='dispatched'
                for e in exit_path[exit_path.index(quiet[0]):])
            for i,row in enumerate(quiet):
                observed = active(row,life)
                assert row['lastDamageTick'] < row['since'] == quiet[0]['tick'] == row['tick']-i
                assert not observed['player']['inCombat'] and observed['modal']==-1 and not observed['dialog']
                assert tile(observed)==destination and pack(observed)==pack(end)
            result['retreat'] = dict(departed=retreat['tick'],dispatch=packet['before']['tick'],
                                     arrived=landing['tick'],destination=destination,
                                     clearSince=quiet[0]['tick'],confirmed=quiet[-1]['tick'])
        result.update(spent=ready['spent'],bait=ready['bait'])
    else:
        assert ready['next']==gang and tile(end)[1]<4000
        assert ('i worked with the phoenix gang' if gang=='phoenix' else 'katrine (the leader of the black arm gang') in text
        used = named(span,'heroes-eel-conversion')
        assert ready['raw']==pack(end)[2148] and ready['consumed']==int(bool(used))
        if source in ('held','bank'):
            assert not used and ready['method']==source
        else:
            assert source in ('range','fire','recook') and len(used)==1+int(source=='recook')
            assert pack(start)[2148]==pack(end)[2148]+len(used)
            assert ready['method']==used[-1]['source']
    return result


def source_check(case,initial,trace,proof,checks,faults):
    f = case['fixture']
    source,item = f['source'],f['itemId']
    target = case['supplyTarget']
    assert target==dict(id=item,count=1,source=source)
    if item != 1590:
        assert proof['itemId']==(2148 if item==946 else item)
    if item==946:
        assert f['maze'] and source=='held' and proof['source']=='lava-maze'
        assert pack(proof['observed'])[946]==1 and proof['effect']['web'][0]['cuts']
    elif item==1590:
        assert proof['source']=='dusty-key' and pack(proof['observed'])[item]==1
        if source=='velrak':
            prior = checks['handoff-1']
            assert prior['source']=='velrak' and prior['grants'] and prior['tick']<=proof['gate']['dispatch']
        if source=='bank':
            assert checks['handoff-1']['keySource']=='bank'
            assert faults['I02']['gained']<=proof['gate']['dispatch']
    elif source=='bank' and item==2149 and proof['source']=='held':
        receipt = proof['bankedAtKit']
        assert receipt['tick']==faults['I02']['gained'] and receipt['before']==receipt['after']+1
    else:
        assert proof['source']==('taverley' if source=='refish' else source)
    assert pack(initial)[item]==int(source=='held') and items(trace[0]['bank'])[item]==int(source=='bank')
    detail = dict(itemId=item,source=source,count=pack(proof['observed'])[item],tick=proof['tick'])
    if item==1590:
        detail.update(effect=proof['gate'])
    elif 'bankedAtKit' in proof:
        detail.update(effect=proof['bankedAtKit'])
    elif source!='held' or item==946:
        detail.update(effect=proof['effect'])
    if source in ('bank','recook','refish','lava-maze') or item==946:
        detail.update(recovery=faults['I02'])
    checks['source-'+source] = detail
    checks['required-items'] = dict(id=item,count=detail['count'],tick=proof['tick'],next=proof['next'])
    faults['I02'] = detail


def verify(case,initial,live,events,trace,queen,bird,code):
    if code:
        errors = named(events,'heroes-exit')
        raise AssertionError(errors[-1]['message'] if errors else f'Controller exit {code}. Inspect task.log.')
    assert not named(events,'heroes-exit') and case['outcome']=='pass'
    f,steps = case['fixture'],case['steps']
    if steps == [eel.ROD, FISH]:
        from heroes_bridges import rod_handoff, seed as bridge_seed
        cfg = bridge_seed(case)
        assert initial['player']['name'] == live['player']['name']
    else:
        cfg = seed(case)
    before,after = eel.state(initial),eel.state(live)
    assert before['tile']==f['start'] and initial['questJournal']==live['questJournal']
    assert items(initial['inventory'])==items(cfg['inventory'])
    assert before['worn']==sorted((i['slot'],i['id']) for i in cfg['equipment'])
    assert all(next(s['level'] for s in initial['skills'] if s['name']==name)==53 for name in ('Fishing','Cooking'))
    assert trace and items(trace[0]['bank'])==items(cfg['bank'])
    assert all(r['stage']==1 and r['qp']==55 for r in trace)
    assert all(a['tick']<=b['tick'] for a,b in zip(trace,trace[1:]))
    for row,state in ((trace[0],initial),(trace[-1],live)):
        assert all(items(row[k])==items(state[k]) for k in ('inventory','equipment'))
    deaths, restart = f.get('deaths',0), f.get('fault','').endswith('-restart')
    accepted = verify_journal(events,1+deaths+int(restart),initial)
    life = live['player']['lifeId']
    assert accepted[0]['lifeId']==initial['player']['lifeId'] and accepted[-1]['lifeId']==life
    assert len(named(events,'heroes-death'))==len(named(events,'heroes-respawn'))==deaths
    if not deaths:
        assert life==initial['player']['lifeId'] and all(pack(r)[1583]==1 for r in trace)
    if f.get('maze'):
        combat = live['player']['combat']
        assert not combat['inCombat'] and (combat['lastDamageTick'] < 0 or live['tick']-combat['lastDamageTick']>=16)
        assert steps==[FISH] and not any((p.get('target') or {}).get('id')==800 for p in ferry.actions(events,'interactNpc'))
        assert all(pack(r)[946]==pack(r)[1585]==items(r['equipment'])[1540]==1 and not r['bank']
                   and not any(pack(r)[i] for i in (1590,1591,2149)) for r in trace)
        assert all((p['parameters']['x'],p['parameters']['z'],p['parameters']['optionIndex'])==(3070,3839,1)
                   for p in ferry.actions(events,'interactLoc') if p['parameters']['locId']==2630)
        assert len(named(events,'heroes-eel-caught'))==f['bait'] and not pack(live)[313]
        assert all(e['source']=='lava-maze' for e in named(events,'heroes-eel-caught'))
    else:
        assert not any(p['parameters']['locId']==2630 for p in ferry.actions(events,'interactLoc'))
    receipts = eel.withdrawals(events,trace) + exchanges(events,trace)
    receipts.sort(key=lambda r:r['tick'])
    chosen = [named(events,'heroes-'+step+'-ready')[0 if i==0 and len(steps)==2 else -1]
              for i,step in enumerate(steps)]
    prior,checks,handoffs = None,{},[]
    for i,(step,ready) in enumerate(zip(steps,chosen)):
        stop = events.index(ready)
        if prior:
            assert prior['next']==step and events.index(chosen[i-1])<stop
            span = events[events.index(chosen[i-1])+1:stop]
            phase = named(span,'heroes-'+step)[0]
            start = active(phase,prior['lifeId'])
            assert start['tick']>=prior['tick'] and pack(prior['observed'])==pack(start)
            assert tile(prior['observed'])==tile(start) and not named(span[:span.index(phase)],'heroes-death')
        start = [j for j,e in enumerate(events[:stop]) if e['name']=='heroes-accepted' and e['lifeId']==ready['lifeId']][-1]
        segment = events[start:stop+1]
        if step==KIT:
            proof = eel.handoff(step,ready,segment,None,receipts)
        elif step==eel.ROD:
            proof = rod_handoff(case,segment,ready,trace)
        elif step==ENTRY:
            proof = dungeon.entry(segment,ready,trace)
        elif step==KEY:
            proof = dungeon.key(segment,ready,trace)
            assert proof['source']=='velrak' and proof['grants']
        elif step==GATE:
            proof = gate(segment,ready)
        else:
            assert step in (FISH,COOK)
            proof = finish(step,segment,ready,receipts,case['values']['gang'])
        prior = proof
        checks['handoff-'+str(i+1)] = proof
        handoffs.append(dict(step=step,tick=proof['tick'],evidence=proof))
    end = prior['tick']
    assert prior['lifeId']==life and accepted[-1]['tick']<=end<=live['tick']
    assert tile(prior['observed'])==after['tile'] and pack(prior['observed'])==pack(live)
    assert items(prior['observed']['equipment'])==items(live['equipment']) and (5,1540) in after['worn']
    assert all(r['tick']<=end for r in receipts)
    prior.update(engine=trace,effects=receipts)
    faults = probes.verify(case,initial,live,events,trace,queen,bird,end,receipts)
    if 'I01' in case['scenarios']:
        assert before['slots']==28-f['slots']
        faults['I01']=dict(free=f['slots'],final=28-after['slots'],bait=pack(initial)[313])
    if 'Q01' in case['scenarios']:
        detail = dict(start=before['tile'],arrival=after['tile'],next=prior['next'],source=prior['source'],tick=end)
        if case['id']=='full-stack':
            lost = single(events,'heroes-eel-resupply')
            assert lost['reason']=='no slot for a raw eel' and not named(events[:events.index(lost)],'heroes-eel-cast')
            surface_event = named(events,'heroes-eel-surface')[0]
            detail['exit'] = surface(events[:events.index(surface_event)+1],life)
            assert surface_event['tick']<prior['effect']['dispatch']
        if case['id']=='last-bait':
            assert not pack(live)[313] and before['slots']==28
        faults['Q01']=detail
    if 'supplyTarget' in case:
        target = checks['handoff-1'] if steps == [eel.ROD,FISH] and f['itemId'] == 1585 else prior
        source_check(case,initial,trace,target,checks,faults)
    assert set(case['scenarios'])<=set(faults)
    return dict(outcome='pass',checks=checks,faults=faults,handoffs=handoffs)


def exercise(game, case, initial):
    mode = case['fixture'].get('fault','')
    preloads = [HERE/'stale.ts'] if mode.endswith('-stale') else [HERE/'eel-finish-faults.ts'] if mode else []
    lite = game.lite
    controller = game.start_script(ice.SCRIPT,env=eel.environment(game),preload=preloads)
    funding = None
    if mode == 'gate-death' and case['steps'] == [GATE]:
        from rockslide import empty_recovery
        from eel_probes import wait_for_recovery_funding

        if empty_recovery(case):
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
        entry = single(resumed,'heroes-preflight-result')
        assert entry['tick']>cut['tick']
        events += resumed
    assert game.lite is lite and lite.poll() is None and len(game.scripts)==1+int(restart)
    lines = (game.directory/'engine.log').read_text().splitlines()

    def records(prefix):
        return [json.loads(line[len(prefix):]) for line in lines if line.startswith(prefix)]

    if funding:
        from rockslide import verify_empty_recovery

        fault = single(events, 'heroes-dungeon-fault')
        assert fault['fault'] == 'gate-death' and tile(fault['state']) == EAST
        assert (fault['id'], fault['itemId']) == (2623, 1590)
        retained = Counter() if case['fixture']['skull'] else Counter({379: 3})
        return verify_empty_recovery(case, initial, game.state(), events, records('[heroes-eel] '),
                                     'heroes-dungeon-fault', retained, funding, code)
    result = verify(case,initial,game.state(),events,records('[heroes-eel] '),records('[heroes-gloves] '),
                    records('[heroes-feather] '),code)
    if restart:
        result['plannedStops']={'1':dict(exit=143,interrupted=cut['tick'],resumed=entry['tick'])}
    return result

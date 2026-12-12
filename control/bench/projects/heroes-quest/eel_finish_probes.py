"""Validate real interruption, restoration and final action in the same invocation."""
from collections import Counter

import dungeon_probes
from eel_finish_cases import GATE, FISH, COOK, EAST, SPOT
import heroes_eel as eel
from heroes_entrana import actions
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import tile


def attempt(fault,hit,back):
    assert tile(fault['state'])==[hit['x'],hit['z'],hit['level']]
    assert items(hit['equipment'])[1540]==1 and items(back['equipment'])[1540]==1
    required = [1540,1583,1585,1590]
    mode = fault['fault']
    if mode=='cook-death':
        assert (fault['id'],fault['itemId'])==(2728,2148)
        assert max(abs(hit[k]-fault[k]) for k in ('x','z'))<=2
        assert all(r['level']==0 and r['z']<4000 and pack(r)[2148]==1 and not pack(r)[2149] for r in (hit,back))
    else:
        assert mode in ('gate-death','fish-death')
        required.append(313)
        target = EAST if mode=='gate-death' else SPOT
        assert [hit['x'],hit['z'],hit['level']]==[back['x'],back['z'],back['level']]==target
        assert not any(pack(r)[i] for r in (hit,back) for i in (2148,2149))
        if mode=='gate-death':
            assert (fault['id'],fault['x'],fault['z'],fault['itemId'])==(2623,2924,9803,1590)
        else:
            assert (fault['id'],fault['option'])==(800,1)
    return required


def deaths(case,initial,live,events,trace,queen,bird,receipts):
    f = case['fixture']
    proof = dungeon_probes.death(case,initial,live,events,trace,queen,bird,at_attempt=attempt)
    rows = proof['C01']['engine']
    stops = named(events,'heroes-dungeon-fault')
    for i,respawn in enumerate(named(events,'heroes-respawn')):
        spawn,back = rows[3*i+2:3*i+4]
        stop = events.index(stops[i+1]) if i+1<len(stops) else len(events)
        span = events[events.index(respawn):stop]
        current = respawn['lifeId']
        entry = single(span,'heroes-eel-entry-ready')
        assert entry['lifeId']==current and entry['rod']==1 and entry['bait']>=1 and entry['shield']==1540
        if f['banked']:
            assert entry['keySource']=='bank' and items(spawn['bank'])[1590]==items(back['bank'])[1590]+1
            assert any(r['id']==1590 and r['confirmed'] for r in named(span,'heroes-eel-withdraw'))
        else:
            assert not items(spawn['bank'])[1590] and single(span,'heroes-eel-key-ready')['dusty']==1
        if f['fault']!='gate-death':
            assert single(span,'heroes-eel-gate-ready')['lifeId']==current
        if f['fault']=='cook-death':
            # No raw eel is seeded in the bank. Every intervening life must
            # reach the fishing spot and spend a real unit of bait again.
            assert not pack(spawn)[2148] and not items(spawn['bank'])[2148]
            assert single(span,'heroes-eel-fish-ready')['lifeId']==current
            cast, = [r for r in receipts if r['source']=='taverley' and r['lifeId']==current]
            assert cast['dispatch']>=entry['tick']
            proof['I02']['replacements'][i]['recaught']=cast
    return proof


def losses(mode,fault,later,trace,receipts):
    item = 2148 if mode=='fish-loss' else 2149
    s,after = fault['state'],fault['after']['state']
    assert fault['itemId']==fault['drop']['id']==item
    assert fault['lifeId']==fault['after']['lifeId'] and s['tick']<after['tick']
    assert tile(after)==[fault['drop']['x'],fault['drop']['z'],0]
    assert pack(s)==pack(after)+Counter({item:1}) and not pack(after)[item]
    drop, = [(a,b) for a,b in eel.changes(trace,[],[item]) if pack(a)==pack(s) and pack(b)==pack(after)
             and a['bank']==b['bank']]
    first,second = [r for r in receipts if r['itemId']==item]
    assert first['tick']<=fault['tick']<after['tick']<=second['dispatch']<second['tick']
    assert first['native']<drop[1]['tick']<second['native']
    if item==2148:
        assert single(later,'heroes-eel-resupply')['reason']=='lost eel before handoff'
        assert first['before']==2 and second['after']==0
        assert first['after']==second['before']==pack(after)[313]==1
        assert first['source']==second['source'] and first['lifeId']==second['lifeId']==fault['lifeId']
        if first['source']=='lava-maze':
            assert tile(s)==tile(after)==[3029,3852,0] and pack(after)[946]==1
            assert first['web'][-1]['tick']<=fault['tick']<after['tick']<=second['web'][0]['dispatch']
    else:
        assert not pack(single(later,'heroes-eel-cooked-lost')['state'])[2149]
        assert pack(after)[2148]==1 and not named(later,'heroes-eel-cast')
    return dict(I02=dict(fault=fault,first=first,restored=second))


def verify(case,initial,live,events,trace,queen,bird,end,receipts):
    mode = case['fixture'].get('fault','')
    if mode.endswith('-death'):
        return deaths(case,initial,live,events,trace,queen,bird,receipts)
    assert not queen and not bird and all(r['event']=='stock' for r in trace)
    if mode.endswith('-stale'):
        stale,entry = single(events,'heroes-stale-probe'),single(events,'heroes-preflight-result')
        assert stale['ageMs']>=2000 and stale['tick']<entry['tick']<=end
        assert events.index(stale)<events.index(entry) and not named(events,'heroes-dungeon-fault')
        assert not any(e['kind']=='action' for e in events[events.index(stale):events.index(entry)])
        return dict(R02=dict(stale=stale,refreshed=entry['tick'],completed=end))
    if not mode or mode in ('withdraw','fish-walk','gate-walk','velrak-dialog'):
        return dungeon_probes.verify(case,initial,live,events,trace,queen,bird,end)
    fault = single(events,'heroes-dungeon-fault')
    s,tick = fault['state'],fault['tick']
    assert tick==s['tick']<end and fault['fault']==mode and not fault['dispatched']
    assert fault['lifeId']==initial['player']['lifeId']==live['player']['lifeId']
    assert pack(s)[1583] and s['questPoints']==55 and dict(s['journal'])['7363']=='in-progress'
    later = events[events.index(fault)+1:]
    if mode=='fish-web':
        assert case['fixture']['maze'] and tile(s)==[3029,3852,0] and not fault['success']
        assert (fault['id'],fault['x'],fault['z'],fault['itemId'])==(733,3030,3852,946)
        assert pack(s)[946]==pack(s)[1585]==pack(s)[313]==items(s['equipment'])[1540]==1
        missed,sent = named(later,'heroes-eel-web-cut')[:2]
        packet = next(p for p in actions(later,'useItemOnLoc') if p['parameters']['locId']==733)
        assert later.index(missed)<later.index(packet)<later.index(sent)
        assert missed['tick']==tick and not missed['success'] and missed['itemSlot']==fault['slot']
        assert missed['inbound'] and sent['inbound'] and missed['lifeId']==sent['lifeId']==fault['lifeId']
        catch, = receipts
        assert tick+5<=sent['tick']==packet['before']['tick']==catch['web'][0]['cuts'][0]
        assert catch['source']=='lava-maze' and catch['web'][-1]['tick']<=end
        return dict(I02=dict(fault=fault,retry=sent['tick'],returned=catch['web'][-1]['tick']))
    if mode.endswith('-loss'):
        return losses(mode,fault,later,trace,receipts)
    stage = case['steps'][-1]
    if stage==FISH:
        packet = next(e for e in actions(later,'interactNpc') if e.get('target',{}).get('id')==800)
        assert packet['parameters']['optionIndex']==1
    else:
        loc,item = (2623,1590) if stage==GATE else (2728,2148)
        packet = next(e for e in actions(later,'useItemOnLoc') if e['parameters']['locId']==loc and e['item']['id']==item)
    retry = packet['before']['tick']
    assert tick<retry<end
    proof = dict(fault=fault,retry=retry,completed=end)
    if mode=='cook-walk':
        missed = named(later,'quest-travel')[0]
        next_range = packet['parameters']
        assert not fault['success'] and missed['outcome']=='failed'
        assert tile(s)==tile(missed['before'])==tile(missed['after'])
        assert [fault[k] for k in ('x','z')]!=[next_range[k] for k in ('x','z')]
        assert any(e['outcome']=='complete' and all(e['destination'][k]==next_range[k] for k in ('x','z'))
                   for e in named(later[:later.index(packet)],'quest-travel'))
        return dict(N01=proof,N02=dict(missed=missed,second=next_range))
    if mode.endswith('-restart'):
        entry = single(later,'heroes-preflight-result')
        accepted = single(later,'heroes-accepted')
        assert fault['signal']=='SIGTERM' and tick<entry['tick']<=accepted['tick']<=retry
        assert pack(s)==pack(accepted['state']) and tile(s)==tile(accepted['state'])
        assert not any(e['kind']=='action' and e['outcome']=='dispatched' for e in later[:later.index(entry)])
        return dict(R01=dict(proof,resumed=entry['tick']))
    if mode.endswith('-target'):
        restored = single(later,'heroes-finish-restored')
        assert restored['id']==fault['id'] and tick<restored['tick']<=retry
        assert later.index(restored)<later.index(packet) and restored['lifeId']==fault['lifeId']
        if stage==FISH:
            assert named(later[:later.index(packet)],'heroes-eel-spot')
        if stage==COOK:
            assert any(r['reason']=='Range unavailable.' for r in named(later[:later.index(packet)],'food-cooking'))
        return dict(T01=dict(proof,restored=restored))
    assert mode.endswith(('-zero','-rejected')) and fault['success']==mode.endswith('-zero')
    if stage in (GATE,FISH):
        label = 'heroes-eel-cross' if stage==GATE else 'heroes-eel-cast'
        missed = named(later[:later.index(packet)],label)[0]
        assert missed['tick']==tick and missed['success']==fault['success']
        if stage==FISH:
            assert named(later[:later.index(packet)],'heroes-eel-recast')
    return dict(A01=proof)

"""Tie each interrupted action to the same life, or a specific native death and rebuild."""
from collections import Counter

from dungeon_cases import TOP, BELOW, INSIDE, OUTSIDE
import heroes_entrana as ferry
import heroes_feather as feather
from ice_death import items, pack
from ice_dialog import single
from ice_lair import named
from rockslide import tile


def death(case, initial, live, events, trace, queen, bird, *, at_attempt=None):
    f = case['fixture']
    n, mode = f['deaths'], f['fault']
    assert n in (1,2)
    rows = [r for r in trace if r['event'] != 'stock']
    assert [r['event'] for r in rows] == ['death','zero-hp','respawn'] * n + ['return']
    probes, died, revived = (named(events,name) for name in ('heroes-dungeon-fault','heroes-death','heroes-respawn'))
    assert len(probes)==len(died)==len(revived)==n
    lives, receipts = [initial['player']['lifeId']], []
    arrivals = feather.entrances(events)
    recoveries = ferry.queen_proofs(events,queen)
    assert len(arrivals)==len(recoveries)==(0 if f['banked'] else n)
    assert len(bird)==3*len(arrivals)
    for i,(fault,old,new) in enumerate(zip(probes,died,revived)):
        hit,zero,spawn,back = rows[3*i:3*i+4]
        assert hit['life']==zero['life']==spawn['life']==fault['attempt']==i+1 and back['life']==i+2
        assert hit['tick']==zero['tick']<spawn['tick']<back['tick']
        assert hit['hp']>0 and zero['hp']==0 and spawn['hp']>0 and not spawn['skulled']
        assert hit['skulled']==zero['skulled']==fault['skull']==f['skull']
        assert all(hit[k]==zero[k] for k in ('inventory','equipment','x','z','level'))
        assert hit['bank']==zero['bank']==spawn['bank']
        assert spawn['level']==0 and max(abs(spawn['x']-3221),abs(spawn['z']-3218))<=2
        assert fault['fault']==mode and not fault['dispatched']
        assert pack(fault['state'])==pack(hit) and fault['tick']==fault['state']['tick']
        if at_attempt:
            required = at_attempt(fault,hit,back)
        else:
            required = [1540,1585,313,1583]
            if mode!='entry-death':
                required.append(1591)
            if mode=='key-death':
                required.append(1590)
            stand = {'entry-death':TOP,'jail-death':OUTSIDE,'key-death':INSIDE}[mode]
            assert tile(fault['state'])==[hit['x'],hit['z'],hit['level']]==stand
            assert [back['x'],back['z'],back['level']]==stand
        assert fault['lifeId']==old['lifeId']==new['previousLife']==lives[-1] and new['lifeId'] not in lives
        lives.append(new['lifeId'])
        a,b = old['state'],new['state']
        assert a['player']['hp']==0 and b['player']['hp']>0
        assert tile(b)==[spawn['x'],spawn['z'],0] and not spawn['equipment']
        kept, lost = pack(spawn),pack(hit)-pack(spawn)
        assert pack(b)==kept and kept+lost==pack(hit)
        assert kept==(Counter() if f['skull'] else Counter({379:3}))
        assert all(lost[id] and pack(back)[id] for id in required)
        assert items(back['equipment'])[1540]==1
        assert events.index(fault)<events.index(old)<events.index(new)
        assert fault['tick']<=a['tick']<b['tick']
        assert not any(e['kind']=='action' and e['outcome']=='dispatched' and
                       a['tick']<=e['before']['tick']<b['tick'] for e in events)
        stop = events.index(probes[i+1]) if i+1<n else len(events)
        span = events[events.index(new)+1:stop]
        accepted = single(span,'heroes-accepted')
        assert accepted['lifeId']==lives[-1] and not pack(accepted['state'])[1583]
        landing = single(span,'heroes-sarim-ready')
        route = single(span,'heroes-sarim-return')
        voyage = feather.return_proof(span[span.index(route):span.index(landing)+1],lives[-1])
        kit = single(span,'heroes-eel-shield-ready')
        assert landing['tick']<=kit['tick'] and kit['lifeId']==lives[-1]
        if f['banked']:
            assert all(items(spawn['bank'])[id]==items(back['bank'])[id]+1 for id in required if id!=1590)
            assert voyage['source']=='mainland' and kit['source']=='bank'
            stage = single(span,'heroes-ice-kit-ready')
            assert stage['source']=='bank' and stage['itemId']==1583 and stage['tick']<=route['tick']
            take, = ferry.actions(span[:span.index(stage)],'bankWithdraw')
            assert take['parameters']['amount']==1
            supply = dict(source='bank',tick=stage['tick'],withdraw=take['before']['tick'])
        else:
            assert not items(spawn['bank'])[1583] and voyage['source']=='entrana' and kit['source']=='duke-reissue'
            gain = feather.bird_proof(span,bird[3*i:3*i+3],'',lives[-1],i)
            assert arrivals[i]['lifeId']==recoveries[i]['lifeId']==lives[-1]
            assert arrivals[i]['tick']<=gain['tick']<=route['tick']
            supply = dict(source='fire-bird',bird=gain,entrana=arrivals[i],queen=recoveries[i])
        receipts.append(dict(lifeId=lives[-1],previousLife=lives[-2],lost=dict(lost),kept=dict(kept),
                             death=a['tick'],respawn=b['tick'],feather=supply,voyage=voyage,shield=kit['tick']))
    assert lives[-1]==live['player']['lifeId']
    return dict(C01=dict(controllerInvocations=1,lives=lives,engine=rows),I02=dict(replacements=receipts))


def verify(case, initial, live, events, trace, queen, bird, end):
    f = case['fixture']
    mode = f.get('fault','')
    if mode.endswith('-death'):
        return death(case,initial,live,events,trace,queen,bird)
    assert not queen and not bird and all(r['event']=='stock' for r in trace)
    if not mode:
        assert not named(events,'heroes-dungeon-fault')
        return {}
    fault = single(events,'heroes-dungeon-fault')
    tick, state = fault['tick'],fault['state']
    assert fault['lifeId']==initial['player']['lifeId']==live['player']['lifeId']
    assert not fault['dispatched'] and fault['fault']==mode and tick==state['tick']<end
    assert state['questPoints']==55 and dict(state['journal'])['7363']=='in-progress'
    if mode=='key-spawn':
        assert not fault['success'] and (fault['x'],fault['z'],fault['itemId'])==(2900,9766,1590)
        assert tile(state)==[2900,9766,0] and items(state['equipment'])[1540]==1
        assert all(pack(state)[i]==1 for i in (1583,1585)) and not any(pack(state)[i] for i in (313,1590,1591))
        missed,sent = named(events,'heroes-eel-key-pickup')
        packet, = ferry.actions(events,'pickupItem')
        gain = single(events,'heroes-eel-key-spawn')
        assert packet['parameters']==dict(x=2900,z=9766,itemId=1590)
        assert [events.index(e) for e in (fault,missed,packet,sent,gain)]==sorted(
            events.index(e) for e in (fault,missed,packet,sent,gain))
        assert missed['tick']==tick and not missed['success'] and tick+6<=sent['tick']==packet['before']['tick']
        assert all(e['itemId']==1590 and e['x']==2900 and e['z']==9766 and e['lifeId']==fault['lifeId']
                   for e in (missed,sent,gain))
        assert sent['tick']<gain['tick']<end and gain['before']==0 and gain['after']==1
        assert pack(ferry.frame(missed,fault['lifeId']))==pack(state)==pack(ferry.frame(sent,fault['lifeId']))
        assert pack(ferry.frame(gain,fault['lifeId']))==pack(state)+Counter({1590:1})
        return dict(I02=dict(fault=fault,retry=sent['tick'],gained=gain['tick']))
    assert all(pack(state)[k] for k in (1583,1585,313))
    rest = events[events.index(fault)+1:]
    proof = dict(fault=fault,completed=end)
    if mode=='withdraw':
        item = f['itemId']
        missed,sent = [e for e in named(rest,'heroes-eel-withdraw') if e['id']==item]
        packet = ferry.actions(rest,'bankWithdraw')[0]
        assert fault['itemId']==item and fault['count']==1 and fault['success']
        assert not missed['confirmed'] and missed['bankBefore']==missed['bankAfter'] and not missed['acquired']
        assert sent['confirmed'] and sent['attempt']==2 and missed['attempt']==1
        assert tick<missed['tick']<=packet['before']['tick']<sent['tick']<=end
        assert rest.index(missed)<rest.index(packet)<rest.index(sent)
        return dict(I02=dict(proof,retry=packet['before']['tick'],gained=sent['tick']))
    if mode=='entry-walk':
        destination = [fault['x'],fault['z'],0]
        approaches = named(rest,'heroes-prison-approach')
        missed = approaches[0]
        assert fault['success'] and missed['success'] and missed['tick']==tick
        assert [missed['x'],missed['z'],0]==destination==[2888,9831,0]
        assert missed['lifeId']==fault['lifeId'] and tile(missed['state'])==tile(state)
        walks = [e for e in ferry.actions(rest,'walkTo')
                 if [e['parameters']['x'],e['parameters']['z'],0]==destination]
        retry = walks[0]
        assert rest.index(missed)<rest.index(retry) and tick<retry['before']['tick']
        assert tile(retry['before'])==tile(state)
        arrival = next(e for e in named(rest,'heroes-eel-cross')
                       if e['id']==2143 and tile(e['state'])==destination)
        assert arrival['lifeId']==fault['lifeId'] and retry['before']['tick']<arrival['tick']<=end
        return dict(N01=dict(proof,retryArrival=arrival['tick']), N02=dict(stationary=tick,arrival=arrival['tick']))
    if mode.endswith('-walk'):
        missed = named(rest,'heroes-eel-walk')[0]
        assert missed['success'] and tile(missed['state'])==tile(state)
        assert (missed['x'], missed['z'], missed['tolerance']) == (fault['x'], fault['z'], fault['tolerance'])
        arrival = next(e for e in named(rest,'heroes-eel-walk')[1:] if e['x']==fault['x'] and e['z']==fault['z']
                       and max(abs(tile(e['state'])[0]-fault['x']),abs(tile(e['state'])[1]-fault['z']))<=e['tolerance'])
        assert arrival['success'] and arrival['lifeId'] == fault['lifeId']
        assert tick <= missed['tick'] < arrival['tick'] <= end
        return dict(N01=dict(proof, retryArrival=arrival['tick']), N02=dict(stationary=tick,arrival=arrival['tick']))
    if mode.endswith('-dialog'):
        retry = named(rest,'quest-dialogue-click-retry')[0]
        assert retry['reason']==fault['reason']=='stale_dialog' and retry['pageId']==fault['pageId']
        clicked = next(e for e in ferry.actions(rest,'clickDialogOption') if e.get('option')==fault['text'])
        assert rest.index(retry)<rest.index(clicked) and tick<clicked['before']['tick']<end
        return dict(D01=dict(proof,choice=clicked['before']['tick']))
    if mode=='jail-expiry':
        expired = single(rest,'heroes-dungeon-expired')
        missed = single(rest,'heroes-eel-jail-expired')
        gain = single(rest,'heroes-eel-jail-received')
        assert tick<expired['tick']<=missed['tick']<gain['tick'] and gain['source']=='jailer-reissue'
        assert all((e['itemId'],e['x'],e['z'])==(1591,fault['x'],fault['z']) for e in (expired,missed))
        assert not any(p['parameters']['itemId']==1591 for p in ferry.actions(rest[:rest.index(missed)],'pickupItem'))
        return dict(I02=dict(proof,expiry=expired['tick'],replacement=gain['tick']))
    if mode.endswith('-loss'):
        item = 1591 if mode=='jail-loss' else 1590
        label = 'heroes-eel-'+mode.split('-')[0]
        first,second = named(events,label+'-received')
        lost = single(rest,label+'-lost')
        after,drop = fault['after'],fault['drop']
        assert first['tick']<=tick<after['tick']<=lost['tick']<second['tick']<=end
        assert after['lifeId']==fault['lifeId'] and fault['itemId']==drop['id']==item and drop['count']==1
        assert tile(after['state'])==[drop['x'],drop['z'],0] and not pack(lost['state'])[item]
        assert pack(state)==pack(after['state'])+Counter({item:1})
        assert second['source']==('jailer-reissue' if item==1591 else 'velrak-reissue')
        return dict(I02=dict(proof,first=first['tick'],lost=lost['tick'],replacement=second['tick']))
    label = 'useItemOnLoc' if mode.startswith('jail-') else 'interactLoc'
    packet = next(e for e in ferry.actions(rest,label) if all(e['parameters'][k]==fault[j] for k,j in
                  (('x','x'),('z','z'),('locId','id'))))
    retry = packet['before']['tick']
    assert tick<retry<end
    proof.update(retry=retry)
    if mode.endswith('-restart'):
        resumed = single(rest,'heroes-preflight-result')
        assert fault['signal']=='SIGTERM' and tick<resumed['tick']<=retry
        assert pack(state)==pack(single(rest,'heroes-accepted')['state'])
        if mode=='entry-restart':
            assert fault['id']==2143 and tile(state)==[2888,9831,0]
            assert f['start']==BELOW and not any(e['id']==1759 for e in named(events,'heroes-eel-cross'))
        else:
            handout = 'heroes-eel-'+mode.split('-')[0]+'-received'
            assert len(named(events,handout))==1 and not named(rest,handout)
        return dict(R01=dict(proof,resumed=resumed['tick']))
    if mode.endswith(('-stale','-target')):
        fresh = single(rest,'heroes-dungeon-fresh')
        assert all(fresh[k]==fault[k] for k in ('x','z','id','lifeId'))
        assert tick<fresh['tick']<=retry and rest.index(fresh)<rest.index(packet)
        if mode.endswith('-target'):
            return dict(T01=dict(proof,restored=fresh['tick']))
        assert fault['ageMs']>=2000 and not any(e['kind']=='action' for e in rest[:rest.index(fresh)])
        stale,entry = single(events,'heroes-stale-probe'),single(events,'heroes-preflight-result')
        assert stale['ageMs']>=2000 and stale['tick']<entry['tick']
        assert not any(e['kind']=='action' for e in events[events.index(stale):events.index(entry)])
        return dict(R02=dict(proof,fresh=fresh['tick'],entry=stale))
    assert mode.endswith(('-zero','-rejected'))
    missed = named(rest,'heroes-eel-cross')[0]
    assert missed['tick']==tick and rest.index(missed)<rest.index(packet)
    assert missed['success']==fault['success']==mode.endswith('-zero')
    return dict(A01=proof)

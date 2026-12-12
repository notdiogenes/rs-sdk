"""One final exchange, its native XP and the separate completed-account rerun."""
from collections import Counter
import json
from pathlib import Path

from ice_bench import SCRIPT, records
from ice_death import items
from ice_dialog import single
from local_game import TOOLS, checkpoint_bytes, digest, wait_for
from reward_cases import GUILD, ITEMS, STAGES, STEPS, seed
from rockslide import tile
from world import HeroesGame, saved_stage

HERE = Path(__file__).resolve().parent
# server/webclient/src/bot/types.ts SKILL_NAMES and quest_hero/scripts/quest_hero.rs2.
SKILLS = ('Attack','Defence','Strength','Hitpoints','Ranged','Prayer','Magic','Cooking','Woodcutting',
          'Fletching','Fishing','Firemaking','Crafting','Smithing','Mining','Herblore','Agility','Thieving',
          'Stat18','Stat19','Runecraft')
XP = (30750,30750,30750,30750,20750,0,0,28250,15750,0,27250,15750,0,22750,25750,13250,0,0,0,0,0)
REQUIRED = Counter(ITEMS)


def environment(game):
    f = game.case['fixture']
    return dict(RS_HEROES_STOP=game.case['steps'][-1], HEROES_REWARD_ACTOR=game.account,
                HEROES_REWARD_DIR=str(game.directory.resolve()), HEROES_REWARD_FAULT=f.get('fault',''),
                HEROES_DEATH_COUNT=str(f.get('deaths',0)), HEROES_DEATH_SKULL=str(int(f.get('skull',False))))


class RewardGame(HeroesGame):
    def _spawn(self, command, cwd, env, log):
        if log == 'engine.log':
            env = dict(env, **environment(self), COMBAT_AUDIT_MESSAGES='1')
            command = [command[0], '--preload', HERE/'reward-engine.ts', *command[1:]]
        return super()._spawn(command, cwd, env, log)


def create_game(case, *args):
    assert case['steps'] in STEPS and case['fixture']['group'] == 'reward'
    game = RewardGame(*args)
    game.case = case
    return game


def named(events, label):
    return [e for e in events if e['name']==label]


def actions(events, label=None):
    return [e for e in events if e['kind']=='action' and e['outcome']=='dispatched' and
            (label is None or e['name']==label)]


def talk(events):
    return [e for e in actions(events,'talkToNpc') if (e.get('target') or {}).get('id')==796]


def bag(s):
    return items(s['inventory'])


def xp(s):
    skills = {row['name']:row['experience'] if 'experience' in row else row['xp'] for row in s['skills']}
    return [skills[k] for k in SKILLS]


def snapshot(s, completed=True):
    p = s['player']
    assert s['inGame'] and p['hp'] > 0 and not p['isDead']
    assert not s['dialog']['isOpen'] and not s['dialog']['isWaiting']
    assert s['modalInterface'] == -1 and not s.get('modalOpen') and not s.get('bank',{}).get('isOpen')
    assert s['questPoints'] == 55 + int(completed)
    assert s['questJournal']['7363'] == ('complete' if completed else 'in-progress')
    assert all(s['questJournal'][k] == 'complete' for k in ('7345','7367','7368','7383'))
    slots = lambda name: sorted((i['slot'],i['id'],i.get('count',1)) for i in s[name])
    return dict(tile=[p['worldX'],p['worldZ'],p['level']], xp=xp(s), questPoints=s['questPoints'],
                journal=s['questJournal']['7363'], inventory=slots('inventory'), equipment=slots('equipment'))


def start(case, initial):
    cfg = seed(case)
    proof = snapshot(initial,case['steps']==['rerun'])
    assert proof['tile'] == case['fixture']['start']
    assert bag(initial) == bag(cfg) and items(initial['equipment']) == items(cfg['equipment'])
    if 'slots' in case['fixture']:
        assert len(initial['inventory']) + case['fixture']['slots'] == 28
    return proof


def native(case, initial, live, trace):
    """Compare the one server transition to the RuneScript award at the observed XP rate."""
    cfg, first, last = seed(case), trace[0], trace[-1]
    stage = cfg['varps'][188]
    rate = first['rate']
    assert isinstance(rate,int) and rate > 0 and all(r['rate']==rate for r in trace)
    assert first['stage'] == stage and last['stage'] == 15 and items(first['bank']) == items(cfg['bank'])
    for row, s in ((first,initial),(last,live)):
        assert bag(row)==bag(s) and items(row['equipment'])==items(s['equipment'])
        assert [v//10 for v in row['xp']] == xp(s)
    assert all(a['tick'] <= b['tick'] for a,b in zip(trace,trace[1:]))
    assert all(r['stage'] in (stage,15) and r['qp']==55+int(r['stage']==15) for r in trace)
    if stage == 15:
        assert len(trace)==1 and first['event']=='state'
        return dict(questPoints=56, xp=xp(live), changes=0, engine=first)
    changes = list(zip(trace,trace[1:]))
    before, credit = [(a,b) for a,b in changes if a['stage'] != b['stage']][0]
    assert before['stage']==stage and credit['stage']==15
    assert sum(a['stage']!=b['stage'] for a,b in changes)==1
    assert len(before['xp'])==len(XP)
    expected = [min(2_000_000_000, value+award*rate) for value,award in zip(before['xp'],XP)]
    assert credit['xp']==last['xp']==expected, 'Incorrect quest XP or a second award'
    # The final click consumes the three objects. The native completion queue
    # can run on a later tick, so check the two effects independently.
    exchange, = [(a,b) for a,b in changes if b['event']=='state' and bag(a)==bag(b)+REQUIRED and
                 a['bank']==b['bank'] and a['equipment']==b['equipment']]
    prior, paid = exchange
    assert prior['stage']==stage and paid['tick']<=credit['tick'] and paid['life']==credit['life']
    assert paid['level']==0 and max(abs(paid['x']-2904),abs(paid['z']-3510))<=10
    return dict(stage=stage, paid=paid, before=prior, credit=credit,
                xp={k:(b-a)//10 for k,a,b in zip(SKILLS,before['xp'],expected) if b!=a}, rate=rate)


def final_event(row, live):
    state = row['state']
    assert row['tick']==state['tick']<=live['tick'] and row['lifeId']==live['player']['lifeId']
    assert row['journal']==dict(state['journal'])['7363']=='complete' and row['next']=='complete'
    assert row['questPoints']==state['questPoints']==56 and not state['dialog'] and state['modal']==-1
    assert row['itemIds']==list(ITEMS) and row['counts']==[bag(live)[i] for i in ITEMS]
    assert bag(state)==bag(live) and xp(state)==xp(live)
    assert tile(state)==[live['player'][k] for k in ('worldX','worldZ','level')]
    return state


def rerun(events, live):
    decision = single(events,'heroes-preflight-result')
    assert decision['step']=='complete' and decision['journal']=='complete' and decision['questPoints']==56
    entry, done = single(events,'heroes-rerun'), single(events,'heroes-rerun-ready')
    assert decision['tick']<=entry['tick']<done['tick']
    assert entry['lifeId']==done['lifeId'] and done['source']=='rerun' and done['delta']==0
    assert done['pointsBefore']==56 and done['before']==done['counts']
    assert not any(named(events,n) for n in ('heroes-accepted','heroes-reward','heroes-reward-talk'))
    assert all(a['name']=='closeModal' and a['before']['tick']>=decision['tick'] for a in actions(events))
    first, last = entry['state'], final_event(done,live)
    assert all(first[k]==last[k] for k in ('inventory','equipment','questPoints','journal'))
    assert xp(first)==xp(last)
    return done


def acquisition(row, events, trace):
    item, source, state = row['itemId'], row['source'], row['state']
    assert row['tick']==state['tick'] and row['count']==bag(state)[item]>=1
    proof = dict(source=source,itemId=item,tick=row['tick'],count=row['count'],lifeId=row['lifeId'])
    if source=='held':
        assert row['before']==row['count']
        return proof
    assert row['before']==0
    prior = events[:events.index(row)]
    if source=='bank':
        take = [e for e in named(prior,'heroes-eel-withdraw') if e['id']==item and e['confirmed']][-1]
        assert take['lifeId']==row['lifeId'] and take['acquired']==row['count']==1
        assert take['bankBefore']==take['bankAfter']+1 and take['tick']<=row['tick']
        dispatch = actions(prior[:prior.index(take)], 'bankWithdraw')[-1]
        assert dispatch['parameters']['amount']==1 and dispatch['before']['tick']<take['tick']
        actual = next(b for a,b in zip(trace,trace[1:]) if b['event']=='state' and
                      bag(a)+Counter({item:1})==bag(b)==bag(state) and
                      items(a['bank'])==items(b['bank'])+Counter({item:1}) and
                      items(b['bank'])[item]==take['bankAfter'])
        proof.update(withdrawal=take,engine=actual['tick'],dispatch=dispatch['before']['tick'])
    else:
        assert source in {1583:('fire-feather',),2149:('eel-cook',),1579:('straven','katrine')}[item]
        lost = [e for e in named(prior,'heroes-reward-missing') if e['itemId']==item][-1]
        gain = named(prior,'heroes-'+source+'-ready')[-1]
        assert lost['source']==source and lost['lifeId']==gain['lifeId']==row['lifeId']
        assert lost['tick']<=gain['tick']<=row['tick'] and not bag(lost['state'])[item]
        assert bag(gain['state'])[item]==1 and prior.index(lost)<prior.index(gain)
        assert any(not bag(a)[item] and bag(b)[item]==1 and not items(a['bank'])[item]
                   for a,b in zip(trace,trace[1:]) if b['event']=='state')
        if source=='fire-feather':
            assert gain['source']=='fire-bird' and items(gain['state']['equipment'])[1580]==1
            assert named(prior,'heroes-fire-feather-received')[-1]['itemId']==1583
        elif source=='eel-cook':
            assert gain['consumed']==1 and gain['method'] in ('range','fire')
        proof.update(loss=lost['tick'],replacement=gain)
    return proof


def exchange(case, initial, live, events, trace, proof):
    calls = talk(events)
    request = named(events,'heroes-reward-talk')[-1]
    sent = calls[-1]
    assert request['id']==796 and request['optionIndex']==1 and request['index']==sent['parameters']['npcIndex']
    assert sent['before']['tick']==request['tick'] and request['stage']==proof['stage']
    assert bag(request['state'])==bag(proof['before'])
    begin = named(events[:events.index(request)],'heroes-reward')[-1]
    span = events[events.index(begin):events.index(request)]
    journal = named(span,'heroes-gang-journal')[-1]
    assert journal['stage']==proof['stage'] and 'I have all required items' in journal['page']
    supplied = named(span,'heroes-reward-item')
    assert [e['itemId'] for e in supplied]==list(ITEMS)
    assert all(e['lifeId']==request['lifeId'] and e['tick']<=request['tick'] for e in supplied)
    receipts = [acquisition(e,events,trace) for e in supplied]
    clicks = actions(events[events.index(request):],'clickDialogOption')
    assert clicks and all(c.get('option')=='Click here to continue' for c in clicks)
    assert len(calls)==1+case['fixture'].get('deaths',0)*int(case['fixture'].get('fault')=='before')
    assert [e['itemId'] for e in supplied if e['count']>1]==([1583,2149,1579] if case['fixture'].get('both') else [])
    proof.update(request=request,receipts=receipts,clicks=[c['before']['tick'] for c in clicks])
    return receipts


def death(case, events, trace, proof, live):
    f = case['fixture']
    mode, n = f['fault'], f['deaths']
    deaths, respawns, cuts = [named(events,key) for key in ('heroes-death','heroes-respawn','heroes-reward-fault')]
    assert len(deaths)==len(respawns)==len(cuts)==n
    rows = [r for r in trace if r['event']!='state']
    assert [r['event'] for r in rows]==['death','zero-hp','respawn']*n
    checks = []
    for i,(cut,old,new) in enumerate(zip(cuts,deaths,respawns)):
        hit,zero,spawn = rows[3*i:3*i+3]
        assert hit['life']==zero['life']==spawn['life']==cut['attempt']==i+1
        assert hit['tick']==zero['tick']<spawn['tick'] and hit['hp']>0 and not zero['hp'] and spawn['hp']>0
        assert hit['skulled']==f['skull'] and not spawn['skulled']
        assert all(hit[k]==zero[k] for k in ('inventory','equipment','level','x','z','stage','qp'))
        assert hit['bank']==spawn['bank'] and hit['stage']==spawn['stage'] and hit['qp']==spawn['qp']
        assert spawn['level']==0 and max(abs(spawn['x']-3221),abs(spawn['z']-3218))<=2
        assert cut['fault']==mode and not cut['dispatched'] and bag(cut['state'])==bag(hit)
        assert cut['lifeId']==old['lifeId']==new['previousLife']!=new['lifeId']
        assert events.index(cut)<events.index(old)<events.index(new)
        assert cut['tick']<=old['state']['tick']<new['state']['tick']
        assert old['state']['player']['hp']==0 and new['state']['player']['hp']>0
        assert tile(new['state'])==[spawn['x'],spawn['z'],0] and bag(new['state'])==bag(spawn)
        assert not actions(events[events.index(old):events.index(new)])
        if mode=='before':
            assert 'take this reward' in cut['page'].lower() and hit['npc']==796 and hit['stage']==proof['stage']
            assert all(bag(hit)[i]==1 for i in ITEMS) and not any(bag(spawn)[i] for i in ITEMS)
            assert bag(spawn)==(Counter() if f['skull'] else Counter({379:3}))
            end = events.index(cuts[i+1]) if i+1<n else len(events)
            span = events[events.index(new)+1:end]
            returned = single(span,'heroes-reward-talk')
            assert returned['lifeId']==new['lifeId'] and new['state']['tick']<returned['tick']
            replacements = named(span,'heroes-reward-item')
            assert [r['itemId'] for r in replacements]==list(ITEMS)
            for r in replacements:
                item = r['itemId']
                assert r['lifeId']==new['lifeId'] and r['tick']<=returned['tick'] and r['count']==1
                assert items(spawn['bank'])[item]==(n-i if f['banked'] else 0)
                assert (r['source']=='bank')==f['banked'] and r['source']!='held'
            checks.append(dict(spawn=spawn,death=hit,returnTick=returned['tick'],
                               sources=[acquisition(r,events,trace) for r in replacements]))
        else:
            assert cut['scroll']==cut['state']['modal']==297 and hit['stage']==15 and hit['qp']==56
            assert hit['tick']>=proof['credit']['tick'] and not talk(events[events.index(cut):])
            checks.append(dict(spawn=spawn,death=hit,credit=proof['credit']['tick']))
    assert respawns[-1]['lifeId']==live['player']['lifeId']
    result = dict(C01=dict(controllerInvocations=1,interruptions=checks,engine=rows))
    if mode=='before':
        result['I02'] = dict(replacements=[c['sources'] for c in checks])
    return result


def faults(case, initial, live, events, trace, proof):
    f, results = case['fixture'], {}
    if 'Q01' in case['scenarios']:
        results['Q01'] = dict(initial=trace[0]['stage'],stage=trace[-1]['stage'],points=live['questPoints'])
    if 'I01' in case['scenarios']:
        assert len(initial['inventory'])==28-f['slots']
        loss = Counter() if case['steps']==['rerun'] else REQUIRED
        assert bag(initial)+items(trace[0]['bank'])==bag(live)+items(trace[-1]['bank'])+loss
        if f.get('bankAll'):
            assert items(trace[-1]['bank'])==Counter({1511:3})
        results['I01'] = dict(free=f['slots'],saved=bag(live),bank=items(trace[-1]['bank']))
    if 'supplyTarget' in case:
        target = case['supplyTarget']
        item, source = target['id'],target['source']
        receipt, = [r for r in proof['receipts'] if r['itemId']==item and r['source']==source]
        assert bag(initial)[item]==int(source=='held') and items(trace[0]['bank'])[item]==int(source=='bank')
        assert receipt['count']==1 and not bag(live)[item]
        results['I02'] = receipt
    mode = f.get('fault')
    if not mode:
        assert not named(events,'heroes-reward-fault')
        return results
    if mode in ('before','after'):
        results.update(death(case,events,trace,proof,live))
        return results
    if mode=='stale':
        stale,entry = single(events,'heroes-stale-probe'),single(events,'heroes-preflight-result')
        assert stale['ageMs']>=2000 and stale['tick']<entry['tick']
        assert not actions(events[events.index(stale):events.index(entry)])
        results['R02'] = dict(entry=stale)
        if case['steps']==['rerun']:
            return results
    cut = single(events,'heroes-reward-fault')
    tick = cut['tick']
    assert cut['fault']==mode and not cut['dispatched'] and cut['lifeId']==initial['player']['lifeId']
    assert tick==cut['state']['tick'] and tick<live['tick']
    rest = events[events.index(cut)+1:]
    if mode=='restart':
        assert cut['signal']=='SIGTERM' and cut['scroll']==cut['state']['modal']==297
        assert cut['state']['questPoints']==56 and dict(cut['state']['journal'])['7363']=='complete'
        resumed = single(rest,'heroes-preflight-result')
        assert tick<resumed['tick'] and resumed['step']=='complete' and not talk(rest)
        results['R01'] = dict(fault=cut,resumed=resumed['tick'])
    elif mode=='dialog':
        retry = named(rest,'quest-dialogue-click-retry')[0]
        click = actions(rest,'clickDialogOption')[0]
        assert retry['reason']==cut['reason']=='stale_dialog' and retry['pageId']==cut['pageId']
        assert tick<click['before']['tick'] and rest.index(retry)<rest.index(click)
        results['D01'] = dict(fault=cut,retry=click['before']['tick'])
    else:
        packet = talk(rest)[0]
        retry = packet['before']['tick']
        assert tick<retry
        if mode in ('zero','rejected'):
            first,second = named(rest,'heroes-reward-talk')
            assert cut['id']==796 and cut['success']==first['success']==(mode=='zero')
            assert first['tick']==tick and second['tick']==retry and first['index']==cut['index']
            assert rest.index(first)<rest.index(packet)<rest.index(second)
            results['A01'] = dict(fault=cut,retry=retry)
        elif mode=='approach':
            dest = cut['destination']
            assert [dest[k] for k in ('x','z','level')]==GUILD and cut['success']
            assert tile(cut['state'])==f['start']!=GUILD
            moved = actions(rest,'walkTo')[0]
            assert tick<moved['before']['tick']<retry and tile(moved['before'])==f['start']
            results['N01'] = dict(fault=cut,arrival=tile(packet['before']))
            results['N02'] = dict(stationary=f['start'],retried=moved['before']['tick'])
        else:
            fresh = single(rest,'heroes-reward-fresh')
            assert tick<fresh['tick']<=retry and rest.index(fresh)<rest.index(packet)
            if mode=='target':
                assert cut['id']==fresh['id']==796 and fresh['index']==packet['parameters']['npcIndex']
                results['T01'] = dict(fault=cut,fresh=fresh)
            else:
                assert mode=='stale' and cut['ageMs']>=2000 and not actions(rest[:rest.index(fresh)])
                results['R02'].update(fault=cut,fresh=fresh)
    return results


def verify(case, initial, live, events, trace, code):
    if code:
        errors = named(events,'heroes-exit')
        raise AssertionError(errors[-1]['message'] if errors else f'Controller exited {code}. Inspect task.log.')
    assert not named(events,'heroes-exit')
    opening, ending = start(case,initial), snapshot(live)
    proof = native(case,initial,live,trace)
    step, mode = case['steps'][0], case['fixture'].get('fault')
    if step=='rerun':
        row = rerun(events,live)
        assert not actions(events) and opening==ending and initial['questJournal']==live['questJournal']
    else:
        exchange(case,initial,live,events,trace,proof)
        if mode in ('restart','after'):
            boundary = next(i for i,e in enumerate(events) if e['name']=='heroes-preflight-result' and e['step']=='complete')
            row = rerun(events[boundary:],live)
            assert not named(events,'heroes-reward-ready')
        else:
            row = single(events,'heroes-reward-ready')
            final_event(row,live)
            assert row['source']=='claim' and row['pointsBefore']==55 and row['delta']==1
            assert row['before']==[bag(proof['before'])[k] for k in ITEMS]
            assert row['counts']==[n-1 for n in row['before']]
            assert row['closedScroll'] and any(e['state']['modal']==297 for e in named(events,'heroes-reward-close'))
            assert not actions(events[events.index(row)+1:])
    measured = faults(case,initial,live,events,trace,proof)
    proof.update(finished=row)
    checks = {'handoff-1':proof}
    if 'supplyTarget' in case:
        found = measured['I02']
        checks['source-'+found['source']] = found
        checks['required-items'] = dict(id=found['itemId'],count=found['count'],tick=found['tick'])
    return dict(outcome='pass',checks=checks,faults=measured,handoffs=[dict(step=step,tick=row['tick'],evidence=proof)])


def exercise(game, case, initial):
    start(case,initial)
    mode = case['fixture'].get('fault')
    preloads = [HERE/'stale.ts'] if mode=='stale' else []
    if mode and case['steps']==['reward']:
        preloads.append(HERE/'reward-faults.ts')
    lite = game.lite
    code = game.start_script(SCRIPT, env=environment(game), preload=preloads).wait()
    events = records(game.directory/'task.log')
    if mode=='restart':
        assert code==143 and lite.poll() is None
        cut = single(events,'heroes-reward-fault')
        assert cut['signal']=='SIGTERM' and cut['fault']=='restart' and cut['state']['modal']==297
        code = game.start_script(SCRIPT, env={'RS_HEROES_STOP':'reward'}, log='resume.log').wait()
        resumed = records(game.directory/'resume.log')
        entry = single(resumed,'heroes-preflight-result')
        assert entry['tick']>cut['tick']
        events += resumed
    assert lite is game.lite and lite.poll() is None and len(game.scripts)==1+int(mode=='restart')
    prefix = '[heroes-reward] '
    trace = [json.loads(line[len(prefix):]) for line in (game.directory/'engine.log').read_text().splitlines()
             if line.startswith(prefix)]
    live = game.state()
    result = verify(case,initial,live,events,trace,code)
    if mode=='restart':
        result['plannedStops'] = {'1':dict(exit=143,interrupted=cut['tick'],resumed=entry['tick'])}
    if case['fixture'].get('earnedRerun'):
        result['checks']['earned-rerun'] = earned_rerun(game,live)
        result['faults']['Q01']['rerunTick'] = result['checks']['earned-rerun']['ready']['tick']
    return result


def saved_account(checkpoint, live, reloaded):
    assert saved_stage(checkpoint)==15, 'Missing J15 on disk'
    before, saved = snapshot(live), snapshot(reloaded)
    assert before==saved and live['questJournal']==reloaded['questJournal']
    data = checkpoint.read_bytes()
    raw = [int.from_bytes(data[i:i+4],'big') for i in range(28,28+21*5,5)]
    assert [v//10 for v in raw]==saved['xp'], 'Saved XP does not match the reloaded account'
    return dict(saved,stage=15,rawXp=raw)


def earned_rerun(game, live):
    # Separate the first real logout/login from the runner's final save check.
    # Both normal controller invocations remain in the SDK scope and receipts.
    previous = game.save.stat()
    logout = game.start_script(TOOLS/'logout.ts', (game.candidate,), log='reward-logout.log')
    status = logout.wait(timeout=30)
    assert status==0, 'Reward checkpoint logout failed'
    game.lite.wait(timeout=30)
    data = wait_for(lambda: checkpoint_bytes(game.save,previous), (), 30, 'No fresh reward save')
    checkpoint = game.directory/'reward.sav'
    checkpoint.write_bytes(data)
    login = game.attach('reward-login.log')
    saved = saved_account(checkpoint,live,login)
    process = game.start_script(SCRIPT, env={'RS_HEROES_STOP':'reward'}, log='earned-rerun.log')
    status = process.wait()
    assert status==0 and game.lite.poll() is None, 'Earned rerun failed. Inspect earned-rerun.log'
    replay = records(game.directory/'earned-rerun.log')
    final = game.state()
    ready = rerun(replay,final)
    assert not actions(replay) and not named(replay,'heroes-exit')
    assert snapshot(login)==snapshot(final) and login['questJournal']==final['questJournal']
    return dict(checkpoint=saved,sha256=digest(checkpoint),ready=ready)


def reload(game, case, live, reloaded):
    return {'saved-checkpoint':saved_account(game.directory/'checkpoint.sav',live,reloaded)}

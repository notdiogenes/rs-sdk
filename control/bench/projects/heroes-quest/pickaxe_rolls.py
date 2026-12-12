"""Verify a live final trail reward or two credited NPC drop rolls in one invocation."""

def require(ok, reason):
    if not ok:
        raise ValueError(reason)


# game_trail/scripts/{easy,medium,hard}/trail_clue_*_reward.rs2 and configs/trail.constant
TRAILS = {1269:(2714,'easy',4,84,28,19), 1271:(2802,'medium',5,66,27,19), 1275:(2724,'hard',6,45,21,15)}
POSSESSED = {1267:0,1269:475,1273:485,1271:495,1275:499}


def contested(source, item):
    return (source == 'rock-crab' and item in (1265,1267)) or (source == 'possessed' and item == 1267)


def stimulus(source, item):
    if source == 'trail-reward' and item in TRAILS:
        return dict(kind='trail-award', itemId=item, casket=TRAILS[item][0])
    if source == 'rock-crab' and item in (1265,1267):
        return dict(kind=source, itemId=item)
    if (source == 'dwarf' and item == 1265) or (source == 'possessed' and item in POSSESSED):
        return dict(kind=source, itemId=item)


def _roll(e, script, bound, selection):
    require(e['script'] == script and e['bound'] == bound and e['selected'] == selection and
            type(e['rolled']) is int and 0 <= e['rolled'] < bound, 'Wrong controlled roll')


def _trail(item, trace, action, gain):
    casket,tier,steps,chance,size,hit = TRAILS[item]
    require(action['name']=='useInventoryItem' and action['item']['id'] == casket and action['outcome'] == 'dispatched' and
            gain['state']['tick'] <= action['before']['tick'] <= action['after']['tick'] <= gain['resultState']['tick'],
            'Wrong casket action')
    reward, normal = (f'[proc,trail_clue_{tier}_{name}]' for name in ('reward','normal'))
    count = steps-2
    require([e['event'] for e in trace] == ['roll']*(1+count*2) + ['window','transfer'], 'Incomplete reward')
    first, window, transfer = trace[0],trace[-2],trace[-1]
    _roll(first,reward,3,0)
    require(first['progress'] == steps and first['caskets'] == first['reward'] == 0, 'Wrong final step')
    for i in range(count):
        _roll(trace[1+2*i],reward,chance,1)
        _roll(trace[2+2*i],normal,size,hit if i == 0 else 0)
    require(window['modal'] == 6960 and window['reward'] == 1 and window['caskets'] == window['progress'] == 0,
            'Wrong native reward window')
    require(transfer['progress'] == transfer['caskets'] == transfer['before'] == transfer['reward'] == 0,
            'Unconfirmed native transfer')
    return dict(casket=casket, award=window, transfer=transfer)


def _kill(item, source, trace, events, action, gain):
    dwarf, crab = source == 'dwarf', source == 'rock-crab'
    script = '[label,rockcrab_drops]' if crab else '[label,dwarf_drop_table]' if dwarf else '[ai_queue3,possessed_pickaxe]'
    npcs = (1265,1267) if crab else (118,120,121) if dwarf else (1536,)
    require([e['event'] for e in trace] == ['credit','roll','drop']*2+['pickup'], 'Incomplete credited kills')
    require(trace[2]['tick'] < trace[3]['tick'] and trace[5]['tick'] < trace[6]['tick'], 'Kill order')
    def same_tile(a,b):
        return all(a[k] == b[k] for k in ('x','z','level'))
    drops = [e for e in events if e['name']=='pickaxe-drop' and e['source']==source and e['itemId']==item]
    require(len(drops)==2 and drops[0]['available'] == contested(source,item) and drops[1]['available'], 'No miss before fresh drop')
    failures = [e for e in events if e['name']=='requirement-source-outcome' and e.get('goal')=='pickaxe' and
                e['source']==source and e['itemId']==item and e['outcome']=='failed' and
                e['state']['tick'] <= drops[0]['state']['tick'] <= e['resultState']['tick']]
    miss, = failures
    require(miss['before'] == miss['after'] == miss['acquired'] == 0 and miss['remaining'] == 1 and
            miss['resultState']['tick'] < gain['state']['tick'], 'First attempt was not an observed miss')
    for n,(probe,outcome) in enumerate(zip(drops,(miss,gain))):
        credit,roll,drop = trace[3*n:3*n+3]
        require(credit['script']==script and credit['npcId'] in npcs and
                credit['attempt']==roll['attempt']==drop['attempt']==n+1 and
                credit['npcId']==probe['npcId'] and credit['index']==probe['index'], 'Wrong kill attribution')
        if crab:
            choice = 0 if item==1265 else 6
            expected = item
        elif dwarf:
            choice,expected = (13,1139) if n==0 else (0,item)
        else:
            choice,expected = (475,1269) if n==0 and item==1267 else (0,1267) if n==0 else (POSSESSED[item],item)
        _roll(roll,script,128 if dwarf or crab else 500,choice)
        require(drop['count']==1 and drop['dropId']==expected and same_tile(credit,drop) and
                drop['x']==probe['x'] and drop['z']==probe['z'] and drop['level']==probe['state']['player']['plane'],
                'Wrong tier, quantity or drop tile')
        require(outcome['state']['tick'] <= probe['state']['tick'] <= outcome['resultState']['tick'] and any(
            e['name']=='interactNpc' and e['kind']=='action' and e['outcome']=='dispatched' and
            e.get('target',{}).get('id') == credit['npcId'] and e['parameters']['npcIndex']==credit['index'] and
            outcome['state']['tick'] <= e['before']['tick'] <= probe['state']['tick'] for e in events),
            'Missing matching NPC dispatch')
    picked = trace[-1]
    require(not picked['active'] and picked['before']==0 and picked['dropId']==item and same_tile(picked,trace[5]),
            'No exact ground pickup')
    require(action['name']=='pickupItem' and action['outcome']=='dispatched' and
            action['parameters']['itemId']==item and action['parameters']['x']==picked['x'] and
            action['parameters']['z']==picked['z'] and action['before']['player']['plane']==picked['level'] and
            drops[1]['state']['tick'] <= action['before']['tick'] <= action['after']['tick'] <= gain['resultState']['tick'],
            'Actual pickup does not match credited loot')
    return dict(first=miss, probes=drops, picked=picked)


def _race(item,source,trace,events,gain):
    if source == 'possessed':
        require([e['event'] for e in trace] == ['credit','default','roll','drop','public','rival',
                                                'credit','default','roll','drop','pickup'],
                'Missing default or additional possessed drop')
        for idx in (1,7):
            credit,default,roll,drop = trace[idx-1:idx+3]
            require(default['dropId']==1267 and default['count']==1 and
                    all(default[k]==credit[k]==drop[k] for k in ('x','z','level','attempt','tick')) and
                    default['tick']==roll['tick'] and default['level']==0 and
                    2688 <= default['x'] < 2816 and 4416 <= default['z'] < 4608,
                    'Wrong default iron or mine tile')
        require(trace[-1].get('origin') in ('default','roll'), 'Missing second-kill object identity')
        trace = [e for e in trace if e['event']!='default']
    require([e['event'] for e in trace] == ['credit','roll','drop','public','rival','credit','roll','drop','pickup'],
            'Missing public drop competition')
    first,public,seized = trace[2:5]
    require(first['tick'] < public['tick'] < seized['tick'] < trace[5]['tick'] and
            seized['before']==0 and seized['after']==1 and not seized['active'], 'Rival did not take native reveal')
    tile = [first[k] for k in ('x','z','level')]
    require(all(d['level']==0 and (d['x'],d['z']) not in ((2672,3728),(2770,4515))
                for d in (first,trace[7])), 'Static map spawn cannot prove an NPC drop')
    delay, = [e for e in events if e['name']=='heroes-crab-race']
    rival, = [e for e in events if e['name']=='heroes-pickaxe-rival']
    require(all([e[k] for k in ('x','z','level')]==tile for e in (public,seized,rival)) and
            rival['itemId']==item and rival['before']==0 and rival['after']==1, 'Different rival pickup')
    lost,last = [e for e in events if e['name']=='pickupItem' and e['kind']=='action']
    for action in (rival['dispatch'],lost):
        require(action['name']=='pickupItem' and action['kind']=='action' and action['outcome']=='dispatched'
                and action['parameters']['itemId']==item and [action['parameters'][k] for k in ('x','z')]==tile[:2]
                and action['before']['player']['plane']==tile[2], 'Wrong first pickup dispatch')
    regular = trace[:3]+trace[5:]
    proof = _kill(item,source,regular,events,last,gain)
    require(not delay['success'] and delay['itemId']==item and [delay['x'],delay['z']]==tile[:2] and
            proof['probes'][0]['state']['tick'] <= delay['start'] < delay['resume'] <= lost['before']['tick']
            <= lost['after']['tick'] <= delay['tick'] <= proof['first']['resultState']['tick'],
            'Need a failed first take before the second kill')
    return dict(proof,race=dict(delay=delay,rival=rival,miss=lost))


def verify_rolls(source,item,events,action,gain):
    config = stimulus(source,item)
    trace = [e for e in events if e['name']=='heroes-pickaxe-roll']
    require(config and trace and all(e['itemId']==item and e['kind']==config['kind'] and e['stage']==1 and
            type(e['tick']) is int and e['tick']>=0 for e in trace), 'No matching engine trace')
    require(all(a['tick'] <= b['tick'] for a,b in zip(trace,trace[1:])) and
            all(e['carried']==0 for e in trace[:-1]) and trace[-1]['carried']==1, 'Unexpected inventory gain')
    require(gain['source']==source and gain['itemId']==item and gain['outcome']=='complete' and
            gain['before']==gain['remaining']==0 and gain['acquired']==gain['after']==1, 'Missing exact tier gain')
    if source=='trail-reward':
        proof = _trail(item,trace,action,gain)
    elif contested(source,item):
        proof = _race(item,source,trace,events,gain)
    else:
        proof = _kill(item,source,trace,events,action,gain)
    return dict(engine=trace, **proof)

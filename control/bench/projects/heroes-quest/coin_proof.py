"""Reconcile the shop debit separately from the return trip to the slide."""


def return_balance(balance, start, finish, observed, crossings):
    previous = start
    evidence = []
    for gate in crossings:
        if gate['tick'] <= start:
            continue  # Previous travel is already reflected in the shop balance.
        if not (previous <= gate['start'] < gate['tick'] <= finish and gate['gate'] in (2882, 2883)):
            raise ValueError('Crossing outside the return trip')
        if ((gate['fromX'] >= 3268) == gate['east'] or (gate['toX'] >= 3268) != gate['east']):
            raise ValueError('No observed side change at the toll gate')
        cost = 10 if gate['accepted'] else 0
        if gate['before'] != balance or gate['after'] != balance-cost or gate['after'] < 0:
            raise ValueError('Gate debit differs from the observed balance')
        balance, previous = gate['after'], gate['tick']
        evidence.append(gate)
    if observed != balance:
        raise ValueError('Unexplained balance after the return trip')
    return evidence


def verify_rogue_reserve(initial, start, end, rows, one, require, counts, proof, fault, trade):
    """Prove a local reserve before the first visit to Bob. Merchant stock and payment remain real."""
    origin = (3079,3909)
    first, life = initial['tick'], initial['player']['lifeId']
    entry = one('heroes-rogue-inventory',phase='entry',target=12,lifeId=life,level=0)
    exit = one('heroes-rogue-inventory',phase='exit',target=12,lifeId=life,level=0)
    selected = one('requirement-source',goal='pickaxe',itemId=1265,source='bob')
    reserve = one('pickaxe-local-reserve',itemId=1265,source='bob',target=12,before=0)
    hidden,released = fault['release']
    missed = [q for q in rows('quest-rogue-unavailable',goal='coins',target=12)
              if hidden['tick']<=q['state']['tick']<released['tick']]
    require(missed, 'No real miss after filtering the first visible Rogue')
    unseen = missed[0]
    earned = proof['gain']['after']
    def nearby(x,z):
        return max(abs(x-origin[0]),abs(z-origin[1]))<=8
    require((initial['player']['worldX'],initial['player']['worldZ'])==origin==(entry['x'],entry['z'])
            and initial['player']['level']==0 and counts(entry['inventory'])==start and not start[995]
            and entry['thieving']>=32 and entry['hp']>4 and not entry['combat'] and len(entry['inventory'])<=22
            and nearby(exit['x'],exit['z']) and not fault['entry']['bank'] and not rows('bankWithdraw',kind='action')
            and {'bank','citizens','farmer','warrior'}<=set(fault['excluded']), 'Invalid local reserve start or access')
    require(first<=selected['state']['tick']<=reserve['state']['tick']<=entry['tick']<=hidden['tick']
            <=unseen['state']['tick']<released['tick']<=proof['gain']['state']['tick']<=proof['tick']
            <=exit['tick']<=reserve['resultState']['tick'] and reserve['after']==earned
            and len(proof['paid'])==1 and 25<=earned<=40, 'No verified pre-purchase Rogue release and coin gain')
    paid = proof['paid'][0]
    index = paid['index']
    targets = [t for t in released['targets'] if t['id']==187 and t['index']==index and nearby(t['x'],t['z'])]
    clicks = [a for a in rows('interactNpc',kind='action',outcome='dispatched')
              if a['parameters'].get('npcIndex')==index and a['parameters'].get('optionIndex')==3 and
              (a.get('target') or {}).get('id')==187 and (a.get('option') or '').lower()=='pickpocket' and
              released['tick']<=a['before']['tick']<=paid['state']['tick']]
    require(targets and any(t['index']==index for t in hidden['targets']) and clicks
            and paid['before']==0 and paid['after']==earned and paid['remaining']==0 and paid['result']['success']
            and exit['xp']>entry['xp'] and exit['xp']-entry['xp']==paid['result']['xpGained']
            and not any(e['before']['tick']<exit['tick'] for e in rows('quest-travel'))
            and not any(e['before']['tick']<exit['tick'] for e in rows('walkTo',kind='action')),
            'Unverified local dispatch, XP or travel before the reward')
    extras = rogue_loot(start,counts(exit['inventory']),end,earned,require)
    arrivals = rows('travel-route-outcome',outcome='complete',destination=dict(x=3231,z=3203,level=0))
    sellers = [e for e in rows('interactNpc',kind='action',outcome='dispatched')
               if (e.get('target') or {}).get('id')==519 and (e.get('option') or '').lower()=='trade']
    stock,sale,buy = trade['stock'],trade['sale'],trade['dispatch']
    require(len(arrivals)==1 and len(sellers)==1 and len(rows('supply-shop-stock',itemId=1265))==1
            and len(rows('shopBuy',kind='action',outcome='dispatched'))==1 and buy['parameters']['amount']==1
            and reserve['resultState']['tick']<=arrivals[0]['tick']<=sellers[0]['before']['tick']
            <=stock['state']['tick']<=buy['before']['tick']<=sale['state']['tick']
            and stock['state']['player']['plane']==0 and stock['coins']==earned and sale['before']==0
            and arrivals[0]['end']['level']==0 and max(abs(arrivals[0]['end']['x']-3231),
                abs(arrivals[0]['end']['z']-3203))<=3, 'Unconfirmed trip to Bob, quote or payment')
    return dict(entry=entry,exit=exit,selection=selected,miss=unseen,click=clicks[-1],reserve=reserve,
                extras=extras,arrival=arrivals[0],seller=sellers[0])


def rogue_loot(start, observed, end, earned, require):
    # thieving.rs2 checks every reward row. Several extra rolls can succeed on one action.
    expected = start.copy()
    expected[995] += earned
    extras = {}
    for sku,amount in ((556,8),(1993,1),(1523,1),(1219,1)):
        delta = observed[sku]-start[sku]
        require(delta in (0,amount) and end[sku]==observed[sku], 'Invalid or lost Rogue loot')
        if delta:
            expected[sku] += delta
            extras[sku] = delta
    require(observed==expected,'Unexplained inventory change during the Rogue visit')
    return extras

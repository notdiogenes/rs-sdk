import { expect, spyOn, test } from 'bun:test';
import type { BotWorldState, InventoryItem, NearbyNpc, ShopItem } from '../sdk/types';
import { fishRecipes } from '../sdk/fish-recipes';
import { resolveItemRequirements } from '../sdk/item-requirements';
import { provisionCombatFood } from './tasks/combat-food';
import { fishSharks } from './tasks/fish-sharks';
import { prepareSharkTackle, gauntlets, knife, log } from './tasks/shark-tackle';
import { cookSharksFast, harpoonSharksFast } from './tasks/shark-timing';

import { fixture, item, raw, cooked, burnt, harpoon } from './test-fixtures/fishing-bank';

for (const area of ['catherby', 'guild'] as const) {
    for (const cook of [false, true]) {
        const product = cook ? cooked : raw;
        test(`${area}, cooking=${cook}: existing shark stock finishes without touching the backpack`, async () => {
            const f = fixture(area, [item(product, 250)], [item(995, 20)]);
            await fishSharks(f.ctx, cook, undefined, area, 250);
            expect(f.log).toEqual({ bankOpens: 1, casts: 0, cooks: 0, deposits: [] });
            expect(f.state.bank.isOpen).toBe(false);
            expect(f.state.inventory).toHaveLength(1);
        });

        test(`${area}, cooking=${cook}: counts the right sharks and banks a partial final load`, async () => {
            const f = fixture(area, [item(product, 1), item(cook ? raw : cooked, 250), item(burnt, 250), item(harpoon)]);
            await fishSharks(f.ctx, cook, undefined, area, 2);
            expect(f.stored(product)).toBe(2);
            expect(f.stored(burnt)).toBe(cook ? 251 : 250);
            expect(f.log.casts).toBe(cook ? 0 : 1);
            if (cook) expect(f.stored(raw)).toBe(248);
            expect(f.log.cooks).toBe(cook ? 2 : 0);
            expect(f.state.bank.isOpen).toBe(false);
        });
    }
}

test('resuming with the last raw sharks in the backpack confirms their deposit before fishing', async () => {
    const f = fixture('catherby', [item(raw, 8)], [item(raw, 2)]);
    await fishSharks(f.ctx, false, undefined, 'catherby', 10);
    expect(f.log.casts).toBe(0);
    expect(f.stored(raw)).toBe(10);
    expect(f.log.deposits).toEqual([raw]);
});

test.each([false, true])('Fishing Guild entry rescans the entrance and crosses (already open: %s)', async open => {
    const f = fixture('guild', [item(harpoon)]);
    const { ctx, state } = f;
    Object.assign(state.player!, { worldX: 2615, worldZ: 3332 });
    const trips = spyOn(ctx.bot, 'travelTo');
    const actions: unknown[][] = [];
    let scans = 0;
    Object.assign(ctx.sdk, {
        async scanNearbyLocs() {
            if (++scans === 1) return [];
            return [{ id: open ? 1535 : 2025, level: 0, x: 2611, z: open ? 3393 : 3394 }];
        },
        async sendWalk(x: number, z: number, running: boolean) {
            actions.push(['walk', x, z, running]);
            Object.assign(state.player!, { worldX: x, worldZ: z });
            return { success: true, message: 'Observed.' };
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect(state.player).toMatchObject({ worldX: 2611, worldZ: 3393 });
            actions.push(['door', x, z, id, op]);
            Object.assign(state.player!, { worldX: x, worldZ: z });
            return { success: true, message: 'Observed.' };
        },
        waitForTicks: async () => state,
    });

    await fishSharks(ctx, false, undefined, 'guild', 1);

    expect(trips.mock.calls.map(([target]) => target)).toContainEqual({ x: 2613, z: 3376, level: 0 });
    expect(trips.mock.calls.map(([target]) => target)).not.toContainEqual({ x: 2611, z: 3393, level: 0 });
    expect(actions).toEqual([
        ['walk', 2611, 3393, true],
        open ? ['walk', 2611, 3395, false] : ['door', 2611, 3394, 2025, 1],
    ]);
    expect(f.stored(raw)).toBe(1);
});

test('a missing banked harpoon uses the Guild spawn after closing the bank', async () => {
    const f = fixture('guild', []);
    let scans = 0;
    let pickups = 0;
    const spawn = { ...item(harpoon), x: 2605, z: 3396 };
    Object.assign(f.ctx.sdk, {
        scanGroundItems: async () => {
            expect(f.state.bank.isOpen).toBe(false);
            expect(f.state.player).toMatchObject({ worldX: 2606, worldZ: 3396 });
            return ++scans === 1 ? [] : [spawn];
        },
        waitForTicks: async () => f.state,
    });
    Object.assign(f.ctx.bot, {
        pickupItem: async (found: typeof spawn) => {
            expect(found).toBe(spawn);
            pickups++;
            f.state.inventory.push(item(harpoon));
            return { success: true, message: 'Observed' };
        },
    });

    await fishSharks(f.ctx, false, undefined, 'guild', 1);

    expect(scans).toBe(2);
    expect(pickups).toBe(1);
    expect(f.stored(raw)).toBe(1);
});

test('fishing keeps recasting at the nearest spot and banks a catch after seven misses', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    f.state.nearbyNpcs.unshift({ ...f.state.nearbyNpcs[0]!, index: 2, distance: 2 });
    const cast = spyOn(f.ctx.sdk, 'sendInteractNpc');
    const observe = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    const pauses: number[] = [];
    Object.assign(f.ctx.sdk, { waitForTicks: async (ticks: number) => { pauses.push(ticks); return f.state; } });
    let dryCasts = 0;
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout, options) => {
        if (timeout === 35_000 && dryCasts < 7) {
            expect(options?.expectedTimeout).toBe(true);
            dryCasts++;
            throw new Error('waitForCondition timed out');
        }
        return observe(predicate, timeout);
    });

    await fishSharks(f.ctx, false, undefined, 'catherby', 1);

    expect(dryCasts).toBe(7);
    expect(cast.mock.calls.map(([index]) => index)).toEqual(Array(8).fill(1));
    expect(pauses).toEqual(Array(7).fill(2));
    expect(f.stored(raw)).toBe(1);
});

test('travel from Al Kharid to Catherby uses destination travel for both legs', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    Object.assign(f.state.player!, { worldX: 3269, worldZ: 3167 });
    const travel = spyOn(f.ctx.bot, 'travelTo');

    await fishSharks(f.ctx, false, undefined, 'catherby', 1);

    expect(travel).toHaveBeenCalledWith({ x: 3269, z: 3167, level: 0 }, { tolerance: 3 });
    expect(travel).toHaveBeenCalledWith({ x: 2809, z: 3441, level: 0 }, { tolerance: 3 });
    expect(f.stored(raw)).toBe(1);
});

test('a missed first trade with Harry refreshes the target and buys a lobster pot', async () => {
    const f = fixture('catherby', [item(995, 202)]);
    const fishing = f.state.skills.find(skill => skill.name === 'Fishing')!;
    fishing.level = fishing.baseLevel = 40;
    const harry = { id: 576, index: 1, x: 2834, z: 3443 } as NearbyNpc;
    f.state.nearbyNpcs = [harry];
    const pot = { id: 301, count: 2, baseCost: 20, buyPrice: 20 } as ShopItem;
    const success = { success: true, message: 'Observed' };
    const tradePositions: number[] = [];
    const walk = spyOn(f.ctx.bot, 'travelTo');
    Object.assign(f.ctx.sdk, { waitForTicks: async () => f.state });
    Object.assign(f.ctx.bot, {
        openShop: async (target: NearbyNpc) => {
            expect(f.state.player).toMatchObject({ worldX: 2835, worldZ: 3445 });
            tradePositions.push(target.x);
            if (tradePositions.length === 1) {
                f.state.nearbyNpcs = [{ ...harry, x: 2836 }];
                return { success: false, message: 'Timed out waiting for shop to open' };
            }
            Object.assign(f.state.shop, { isOpen: true, shopItems: [pot] });
            return success;
        },
        closeShop: async () => { f.state.shop.isOpen = false; return success; },
        buyFromShop: async (stock: ShopItem, count: number) => {
            expect(f.state.shop.isOpen).toBe(true);
            expect(stock.id).toBe(pot.id);
            const payment = f.state.inventory.find(entry => entry.id === 995)!;
            expect(payment.count).toBeGreaterThanOrEqual(pot.baseCost);
            f.state.inventory.splice(f.state.inventory.indexOf(payment), 1, item(stock.id, count));
            return success;
        },
    });
    const endOfSetup = new Error('Finished preparing for the first lobster catch');

    await expect(fishSharks(f.ctx, true, async () => { throw endOfSetup; }, 'catherby', 250)).rejects.toThrow(endOfSetup.message);

    expect(walk).toHaveBeenCalledWith({ x: 2835, z: 3445, level: 0 }, { tolerance: 0 });
    expect(tradePositions).toEqual([2834, 2836, 2836]);
    expect(f.state.inventory).toEqual([item(pot.id)]);
});

test('an invalid shark target fails before any game action', async () => {
    const f = fixture('guild', []);
    for (const target of [0, 1.2, 100_001, NaN]) {
        await expect(fishSharks(f.ctx, true, undefined, 'guild', target)).rejects.toThrow('bank target');
    }
    expect(f.log.bankOpens).toBe(0);
});

test('combat bank shortage provisions the exact reserve, keeps protected kit, and returns with the bank open', async () => {
    const key = 983;
    const f = fixture('catherby', [item(raw, 10), item(harpoon)], [item(key), item(995, 5000)]);
    f.state.equipment = [item(1305)] as BotWorldState['equipment'];
    Object.assign(f.state.player!, { worldX: 3185, worldZ: 3436 });
    f.state.bank.isOpen = true;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked,
        reserve: 4, reserveCoins: 5000 });
    expect(f.stored(cooked)).toBe(4);
    expect(f.log.casts).toBe(0);
    expect(f.state.inventory.map(i => i.id).sort()).toEqual([key, 995].sort());
    expect(f.state.equipment.map(i => i.id)).toEqual([1305]);
    expect(f.state.player).toMatchObject({ worldX: 3185, worldZ: 3436 });
    expect(f.state.bank.isOpen).toBe(true);
    // A subsequent trip uses the existing bank food rather than topping up.
    const cooks = f.log.cooks;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked, reserve: 250 });
    expect(f.log.cooks).toBe(cooks);
});

test('a permanently dry visible spot fails after bounded recasts', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    const observe = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout) => {
        if (timeout === 35_000) throw new Error('waitForCondition timed out');
        return observe(predicate, timeout);
    });
    await expect(fishSharks(f.ctx, false, undefined, 'catherby', 1)).rejects.toThrow('No productive fishing spot');
    expect(f.log.casts).toBe(8);
});

test('fish provider distinguishes raw and cooked exact bank goals', () => {
    const f = fixture('catherby', [item(raw, 12), item(cooked, 3)]);
    f.state.bank.isOpen = true;
    expect(resolveItemRequirements([{ itemId: cooked, quantity: 5, location: 'bank' }], f.state))
        .toMatchObject({ step: 'acquire', provider: 'fish', deficits: [{ itemId: cooked, banked: 3, missing: 2 }] });
    expect(resolveItemRequirements([{ itemId: raw, quantity: 10, location: 'bank' }], f.state))
        .toEqual({ step: 'satisfied' });
});

test('fresh maxed-melee account progresses from net through cooked sharks using the shared bank order', async () => {
    const f = fixture('catherby', [item(303), item(305), item(311), item(301)]);
    const fishing = f.state.skills.find(s => s.name === 'Fishing')!;
    const cooking = f.state.skills.find(s => s.name === 'Cooking')!;
    fishing.level = fishing.baseLevel = cooking.level = cooking.baseLevel = 1;
    const steps = [
        { raw: 317, fishing: 16, cooking: 10, npc: 320, option: 'Net' },
        { raw: 353, fishing: 35, cooking: 30, npc: 322, option: 'Net' },
        { raw: 359, fishing: 40, cooking: 40, npc: 321, option: 'Harpoon' },
        { raw: 377, fishing: 76, cooking: 80, npc: 321, option: 'Cage' },
        { raw: 383, fishing: 76, cooking: 80, npc: 322, option: 'Harpoon' },
    ];
    let stage = 0;
    const methods: string[] = [];
    const setSpot = () => {
        const spec = steps[stage]!;
        f.state.nearbyNpcs = [{ id: spec.npc, index: 1, x: 2844, z: 3429, distance: 1,
            optionsWithIndex: [{ text: spec.option, opIndex: 1 }] }] as NearbyNpc[];
    };
    setSpot();
    const original = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    const success = { success: true, message: 'Observed' };
    spyOn(f.ctx.sdk, 'sendInteractNpc').mockImplementation(async () => {
        methods.push(steps[stage]!.option);
        return success;
    });
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout) => {
        if (timeout === 35_000 && !predicate(f.state)) {
            const next = steps[stage]!;
            f.state.inventory.push(item(next.raw));
            fishing.level = fishing.baseLevel = next.fishing;
            fishing.experience++;
            expect(predicate(f.state)).toBe(true);
            return f.state;
        }
        return original(predicate, timeout);
    });
    spyOn(f.ctx.bot, 'useItemOnLoc').mockImplementation(async (fish) => {
        const row = fish as InventoryItem;
        const recipe = Object.values(fishRecipes).find(r => r.raw === row.id)!;
        f.state.inventory[f.state.inventory.indexOf(row)] = item(recipe.cooked);
        cooking.level = cooking.baseLevel = steps[stage]!.cooking;
        cooking.experience++;
        if (stage < steps.length - 1 && !f.state.inventory.some(i => i.id === row.id)) { stage++; setSpot(); }
        return success;
    });
    f.state.bank.isOpen = true;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked, reserve: 250 });
    expect(f.stored(cooked)).toBe(250);
    expect(fishing.baseLevel).toBe(76);
    expect(cooking.baseLevel).toBe(80);
    expect(methods.slice(0, 5)).toEqual(['Net', 'Net', 'Harpoon', 'Cage', 'Harpoon']);
    expect(methods.length).toBeGreaterThan(5);
    expect(methods.slice(4).every(method => method === 'Harpoon')).toBe(true);
});

function shopFallback(stockAfterWait: boolean | undefined) {
    const f = fixture('catherby', [item(995, 500)], [item(983)]);
    const {ctx,state} = f;
    const spot=state.nearbyNpcs[0]!;
    const harry={id:576,index:2,x:2835,z:3445} as NearbyNpc;
    const visits:string[]=[];
    const trips:number[][]=[];
    let bought=0, waited=0;
    const success={success:true,message:'Observed'};
    const travel=ctx.bot.travelTo.bind(ctx.bot), walk=ctx.bot.walkTo.bind(ctx.bot);
    const arrival=(x:number,z:number) => {
        if (x===2835 && z===3445) state.nearbyNpcs=[harry];
        else state.nearbyNpcs=[spot];
    };
    spyOn(ctx.bot,'travelTo').mockImplementation(async (target,opts)=>{
        trips.push([target.x,target.z]); const result=await travel(target,opts); arrival(target.x,target.z); return result;
    });
    spyOn(ctx.bot,'walkTo').mockImplementation(async (x,z,tolerance)=>{
        const result=await walk(x,z,tolerance); arrival(x,z); return result;
    });
    Object.assign(ctx.sdk,{waitForTicks:async (ticks:number)=>{waited+=ticks;return state;}});
    Object.assign(ctx.bot,{
        openShop:async ()=>{
            const gerrant=state.player!.worldX===3013;
            expect(gerrant||state.player!.worldX===2835).toBe(true);
            visits.push(gerrant?'Gerrant':'Harry');
            const stocked=gerrant&&(stockAfterWait===undefined || stockAfterWait && waited>=50);
            Object.assign(state.shop,{isOpen:true,shopItems:[{id:311,count:stocked?2:0,buyPrice:20,baseCost:20}]});
            return success;
        },
        closeShop:async ()=>{state.shop.isOpen=false;return success;},
        buyFromShop:async (row:ShopItem,count:number)=>{
            expect(state.player!.worldX).toBe(3013);
            expect(row.count).toBeGreaterThan(0);
            expect(count).toBe(1);
            const money=state.inventory.find(i=>i.id===995)!;
            money.count-=20;
            if (!money.count) state.inventory.splice(state.inventory.indexOf(money),1);
            state.inventory.push(item(311)); bought++;
            return success;
        },
    });
    return {...f,visits,trips,bought:()=>bought,waited:()=>waited};
}

test('Harry zero harpoon stock falls back to Gerrant and returns to the original combat bank with food', async () => {
    const f=shopFallback(undefined);
    f.state.bank.isOpen=true;
    await provisionCombatFood(f.ctx,{missing:4,reserve:4,acceptable:row=>row.id===385});
    expect(f.visits[0]).toBe('Harry');
    expect(f.visits).toContain('Gerrant');
    expect(f.bought()).toBe(1);
    expect(f.trips).toContainEqual([3013,3225]);
    expect(f.trips.slice(f.trips.findIndex(x=>x[0]===3013)+1)).toContainEqual([2809,3441]);
    expect(f.stored(385)).toBe(4);
    expect(f.state.inventory.map(i=>i.id)).toContain(983);
    expect(f.state.bank.isOpen).toBe(true);
});

test('both tackle shops empty recheck native restock without repurchasing; persistently empty is bounded', async () => {
    const restored=shopFallback(true);
    await fishSharks(restored.ctx,false,undefined,'catherby',1);
    expect(restored.visits.slice(0,2)).toEqual(['Harry','Gerrant']);
    expect(restored.waited()).toBeGreaterThanOrEqual(50);
    expect(restored.bought()).toBe(1);
    expect(restored.stored(383)).toBe(1);
    const dry=shopFallback(false);
    await expect(fishSharks(dry.ctx,false,undefined,'catherby',1)).rejects.toThrow(/harpoon is required.*harrys-fishing-shop.*gerrant-fishing-shop/);
    expect(dry.waited()).toBe(401);
    expect(dry.bought()).toBe(0);
});

test('live controller order explains the exact reserve, levels, selected recipe, failed shop and return, not flat receipt names', async () => {
    const audit = await import('../sdk/audit-trace');
    const { collectEvents } = await import('./dashboard-milestones');
    const { explainGoals } = await import('./dashboard-goal-work');
    const { planCatalog } = await import('./dashboard-task-catalog');
    const { controllerProgression } = await import('./controller-progression');
    const { renderPlan } = await import('./dashboard-roster-plan');
    const observed = spyOn(audit,'auditEvent');
    try {
        const f=shopFallback(undefined);
        const fishing=f.state.skills.find(s=>s.name==='Fishing')!, cooking=f.state.skills.find(s=>s.name==='Cooking')!;
        // Start at the legal shark checkpoint with no tackle, no cooked food.
        fishing.level=fishing.baseLevel=76;
        cooking.level=cooking.baseLevel=80;
        f.state.bank.isOpen=true;
        await provisionCombatFood(f.ctx,{missing:4,reserve:4,acceptable:row=>row.id===385});
        const events=observed.mock.calls.map(([kind,name,data],i)=>({id:i+1,at:i+1,data:{kind,name,...data}}));
        expect(events.some(e=>e.data.name==='fishing-production-order')).toBe(true);
        const check=events.findIndex(e=>e.data.name==='fishing-tackle-route' && (e.data as any).status==='sold-out');
        expect(check).toBeGreaterThan(0);
        const history={rows:[],cursor:{run:'live',id:0}} as import('./dashboard-milestones').StepHistory;
        const steps=[{task:'train-hill-giants',finish:{type:'forever' as const}}];
        const progression=controllerProgression(steps,{levels:{Fishing:76,Cooking:80,Defence:99}},[]);
        const data={catalog:planCatalog,progression,plan:{status:'blocked',index:0,steps,history:{0:history}}};
        const feed=(until:number)=>collectEvents(history,{previous:()=>undefined,events:(_,after)=>
            events.slice(0,until+1).filter(e=>e.id>after).map(e=>({...e,data:JSON.stringify(e.data)}))});
        const groups=()=>explainGoals([{key:'active-0',title:'Hill Giants',state:'Blocked',children:[structuredClone(progression[0]!.production)]}],data,{});
        feed(check);
        // Use the persisted receipts without the transient audit report, as
        // Fleet Desk does after a refresh, pause or retention eviction.
        expect(groups()[0].children.filter((r:any)=>r.key==='fishing-order')).toHaveLength(1);
        const reserve=groups()[0].children.find((r:any)=>r.key==='fishing-order');
        expect(reserve).toMatchObject({title:'Replenish combat food',status:'Blocked',detail:'0 / 4 cooked sharks banked'});
        expect(reserve.children.map((r:any)=>r.title)).toContain('Train Fishing to 76');
        expect(reserve.children.map((r:any)=>r.title)).toContain('Train Cooking to 80');
        expect(reserve.children.find((r:any)=>r.key==='tackle')).toMatchObject({title:'Obtain harpoon',status:'Blocked',
            children:[{title:'Buy harpoon at Harry’s Fishing Shop',status:'Out of stock'}]});
        expect(reserve.children.find((r:any)=>r.key==='catch')).toMatchObject({title:'Catch sharks at Catherby',status:'Planned'});
        expect(reserve.children.find((r:any)=>r.key==='return')).toMatchObject({title:'Return to combat bank',status:'Planned'});
        const html=renderPlan({groups:groups(),open:new Set(['active-0']),selection:'active-0/fishing-order/tackle'},{},{});
        expect(html).toContain('0 / 4 cooked sharks banked');
        expect(html).toContain('Out of stock');
        expect(html).not.toContain('Cooking batch');
        expect(html).not.toContain('harrys-fishing-shop');
        expect(html).not.toContain('>combat food reserve<');
        feed(events.length-1);
        const complete=groups()[0].children.find((r:any)=>r.key==='fishing-order');
        expect(complete).toMatchObject({status:'Complete',detail:'4 / 4 cooked sharks banked'});
        expect(complete.children.find((r:any)=>r.key==='return')).toMatchObject({status:'Complete'});
    } finally { observed.mockRestore(); }
});

test('the exact shark order forecasts tuna, lobsters then sharks from actual level thresholds', async () => {
    const audit=await import('../sdk/audit-trace');
    const observed=spyOn(audit,'auditEvent');
    try {
        const f=shopFallback(undefined);
        const fishing=f.state.skills.find(s=>s.name==='Fishing')!,cooking=f.state.skills.find(s=>s.name==='Cooking')!;
        fishing.level=fishing.baseLevel=35; cooking.level=cooking.baseLevel=30;
        const stop=new Error('Prepared tackle checkpoint');
        await expect(fishSharks(f.ctx,true,async()=>{throw stop},'catherby',250)).rejects.toThrow(stop.message);
        const order=observed.mock.calls.findLast(([,name,data])=>name==='fishing-production-order' && (data as any).action==='tackle')![2] as any;
        expect(order).toMatchObject({target:250,banked:0,tool:311,rows:[
            {title:'Train Fishing to 76',label:expect.stringContaining('Level 35 ·'),status:'Planned'},
            {title:'Train Cooking to 80',label:expect.stringContaining('Level 30 ·'),status:'Planned'},
            {title:'Obtain harpoon',status:'Current'},
            {title:'Catch tuna at Catherby',detail:'Fishing 35 · Cooking 30'},
            {title:'Cook tuna at Catherby'},
            {title:'Catch and cook lobsters',detail:'Fishing 40 · Cooking 40',status:'Conditional'},
            {title:'Catch and cook sharks',detail:'Fishing 76 · Cooking 80',status:'Conditional'},
            {title:'Bank cooked sharks',status:'Planned'}
        ]});
    } finally { observed.mockRestore(); }
});


test('a verified current combat trip does not present a previous failed fishing reserve as active work', async () => {
    const { explainGoals } = await import('./dashboard-goal-work');
    const { planCatalog } = await import('./dashboard-task-catalog');
    const history={cursor:{run:'resumed',id:2},rows:[
        {title:'combat food reserve',run:'blocked',event:1,at:1,state:'Planned',children:[{title:'cooked sharks',run:'blocked',event:1,at:1,state:'Planned'}]},
        {title:'Cooking batch',run:'blocked',event:2,at:2,count:26,unit:'processed'},
        {title:'harpoon',run:'blocked',event:3,at:3,state:'Planned'},
        {title:'combat food',run:'resumed',event:2,at:4}
    ]};
    const data={catalog:planCatalog,plan:{status:'running',index:0,steps:[{task:'train-hill-giants',finish:{type:'levels'}}],history:{0:history}}};
    const groups=()=>explainGoals([{key:'active-0',title:'Hill Giants',state:'Running',children:[]}],data,{});
    expect(groups()[0].children.map((row:any)=>row.title)).toEqual(['combat food']);
    expect(history.rows).toHaveLength(4);
    history.rows.pop();
    expect(groups()[0].children.map((row:any)=>row.title)).toContain('combat food reserve');
});

test('Guild kit takes one knife and one log from stock, skips short detours and leaves partial kits banked', async () => {
    for (const [ids, goal, ready] of [
        [[knife, log], 2, true], [[knife, 1351], 54, false], [[knife], 2000, false], [[], 2000, false],
    ] as const) {
        const f = fixture('guild', ids.map(id => item(id, 3)));
        f.state.bank.isOpen = true;
        const result = await prepareSharkTackle(f.ctx, goal, async () => { throw Error('unexpected trip'); });
        expect(result).toBe(ready);
        expect(f.state.inventory.map(i => i.id)).toEqual(ready ? [knife, log] : []);
        for (const id of ids) expect(f.stored(id)).toBe(ready ? 2 : 3);
    }
});

test('Guild uses banked gauntlets and retries only raw slots after a miss to reach exactly 2,000 cooked', async () => {
    const f = fixture('guild', [item(gauntlets), item(raw, 3), item(harpoon), item(cooked, 1998)]);
    Object.assign(f.ctx.bot, {
        equipItem(gloves: InventoryItem) {
            f.state.equipment.push(gloves);
            f.state.inventory = [];
            return { success: true };
        },
    });
    const observe = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    const sent: number[] = [];
    const withdraw = f.ctx.bot.withdrawItem.bind(f.ctx.bot);
    Object.assign(f.ctx.bot, { async withdrawItem(...args: Parameters<typeof withdraw>) {
        const result = await withdraw(...args);
        f.state.inventory.forEach((i, slot) => { i.slot = slot; });
        return result;
    } });
    Object.assign(f.ctx.sdk, {
        async waitForCondition(predicate: (s: BotWorldState) => boolean) {
            if (f.state.bank.isOpen) return observe(predicate, 5000);
            for (let n = 0; n < 15 && !predicate(f.state); n++) f.state.tick++;
            expect(predicate(f.state)).toBe(true);
            return f.state;
        },
        sendUseItemOnLoc(slot: number) {
            expect(f.state.equipment[0]?.id).toBe(gauntlets);
            sent.push(slot);
            if (slot === 0) f.state.inventory[slot] = item(cooked);
            return { success: slot === 0 };
        },
    });
    await fishSharks(f.ctx, true, undefined, 'guild', 2000);
    expect(sent).toEqual([0, 1]);
    expect(f.log.cooks).toBe(2);
    expect(f.log.casts).toBe(0);
    expect(f.stored(cooked)).toBe(2000);
    expect(f.stored(raw)).toBe(0);
    expect(f.stored(burnt)).toBe(1);
});

function sharkClock() {
    const f = fixture('guild', [], [item(knife), item(log), item(harpoon)]);
    Object.assign(f.state.nearbyNpcs[0]!, { x: 2586, z: 3418 });
    const current = () => ({ ...f.state, player: f.state.player! });
    async function observe(predicate: (s: BotWorldState) => boolean) {
        for (let i = 0; i < 30 && !predicate(f.state); i++) f.state.tick++;
        return predicate(f.state) ? f.state : null;
    }
    const ok = { success: true };
    Object.assign(f.ctx.sdk, {
        getDialog: () => ({ options: [{ text: '15 Arrow Shafts', componentId: 8889 }] }),
        sendClickComponent: () => ok, sendCloseModal: () => ok, sendUseItemOnItem: () => ok,
    });
    return { ...f, clock: { sdk: f.ctx.sdk, current, observe } };
}

test('three-tick harpoon recasts at +2 and starts the next cycle at +3, then stops on a lost log', async () => {
    const { clock, state } = sharkClock();
    const ticks: number[] = [];
    Object.assign(clock.sdk, { sendInteractNpc: () => {
        ticks.push(state.tick);
        if (ticks.length === 4) state.inventory = state.inventory.filter(i => i.id !== log);
        return { success: true };
    } });
    expect(await harpoonSharksFast(clock, () => state.nearbyNpcs[0], () => false)).toBe(false);
    expect(ticks).toEqual([1, 3, 4, 6]);
});

test('three-tick harpoon hands a persistent dry spot back to the ordinary cast loop', async () => {
    const { clock, state } = sharkClock();
    expect(await harpoonSharksFast(clock, () => state.nearbyNpcs[0], () => false)).toBe(false);
    expect(state.tick).toBeGreaterThanOrEqual(191);
    expect(state.tick).toBeLessThan(195);
});

test('never credit a raw shark disappearance without a cooked or burnt receipt', async () => {
    const { clock, state } = sharkClock();
    state.inventory = [item(raw), { ...item(raw), slot: 1 }];
    Object.assign(clock.sdk, { sendUseItemOnLoc(slot: number) {
        state.inventory = state.inventory.filter(i => i.slot !== slot);
        return { success: true };
    } });
    await expect(cookSharksFast(clock, state.nearbyLocs[0]!)).rejects.toThrow('Unverified shark cooking batch');
});

test('Guild timing opt-out keeps the original range and skips optional gear', async () => {
    const original = process.env.RS_SHARK_TIMING;
    process.env.RS_SHARK_TIMING = '0';
    try {
        const f = fixture('guild', [item(knife), item(log), item(gauntlets), item(raw, 3)]);
        await fishSharks(f.ctx, true, undefined, 'guild', 2);
        expect(f.stored(cooked)).toBe(2);
        expect(f.log.cooks).toBe(3);
        expect(f.stored(gauntlets)).toBe(1);
        expect(f.stored(knife)).toBe(1);
        expect(f.stored(log)).toBe(1);
    } finally {
        if (original === undefined) delete process.env.RS_SHARK_TIMING;
        else process.env.RS_SHARK_TIMING = original;
    }
});

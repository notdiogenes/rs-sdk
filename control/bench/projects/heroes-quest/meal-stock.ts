// Single-user local fixture. Preserve native prices, transactions, inventory and XP.
import sites from '../../../tasks/food-vessels.json';
const { HEROES_MEAL_ACTOR: actor, HEROES_MEAL_WORLD: config, LOGIN_SERVER, NODE_PROFILE } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config) throw new Error('Expected a private Heroes meal fixture.');
// Enable native attribution before the engine loads CombatAudit.ts. A pickup alone cannot prove a kill.
process.env.COMBAT_AUDIT_MESSAGES = '1';
const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');
const { default: ScriptRunner } = await import(engine + '/engine/script/ScriptRunner');
const { ScriptOpcode } = await import(engine + '/engine/script/ScriptOpcode');
const { stock, burn, grocery, tackle, returnSpell, directDrop, bite, stallRoll } = JSON.parse(config) as {
    tackle?: {shop:string; id:number} | null;
    returnSpell?: number | null;
    directDrop?: string | null;
    bite?: number | null;
    stallRoll?: { loc: number; raw: number } | null;
    grocery?: {shop:string; id:number} | null;
    stock: {shop:string; id:number; count:number}[]; burn: number | null;
};
const { remoteReturn } = JSON.parse(config) as { remoteReturn?: number };
if (directDrop && stallRoll) throw new Error('Expected one isolated food reward.');
function trace(event: string, data: object) {
    console.log('[heroes-meals] ' + JSON.stringify({ name: 'heroes-meal-engine', event, tick: World.currentTick, ...data }));
}
const interval = setInterval(() => {
    const player = World.getPlayerByUsername(actor);
    if (!player || World.getTotalPlayers() !== 1) return;
    if (player.getVar(188) !== 1) throw new Error('Expected an active J1 save.');
    clearInterval(interval);
    const bank = player.getInventory(InvType.getId('bank'))?.items.filter(Boolean) ?? [];
    trace('entry', { bank, flour: player.getVar(203), stage: player.getVar(188) });
    if (returnSpell) {
        const id = returnSpell, inv = InvType.getId('inv');
        const balance = (sku: number) => player.invTotal(inv, sku);
        const staff = () => player.getInventory(InvType.WORN)?.items[3]?.id === 1381;
        if (![1925,1931].includes(id) || balance(id) || !staff() || balance(556) || balance(557) !== 1 || balance(563) !== 1)
            throw new Error('Invalid container return supplies');
        const landing = setInterval(() => {
            if (World.getPlayerByUsername(actor) !== player || World.getTotalPlayers() !== 1 ||
                player.level !== 0 || Math.max(Math.abs(player.x - 3221), Math.abs(player.z - 3218)) > 2 ||
                !staff() || balance(id) !== 1 || [556,557,563].some(balance)) return;
            clearInterval(landing);
            trace('landing', {id,count:balance(id),level:player.level,x:player.x,z:player.z});
        }, 15);
        landing.unref();
    }
    if (remoteReturn) {
        const itemId = remoteReturn, pack = InvType.getId('inv'), worn = InvType.getId('worn');
        const have = (id:number) => player.invTotal(pack,id);
        const staff = () => player.invTotal(worn,1381);
        if (![1925,1931,1933].includes(itemId) || have(itemId) || have(556) || have(557)!==1 || have(563)!==1 ||
            staff()+have(1381)!==1) throw new Error('Invalid mainland return supplies');
        const monitor = setInterval(() => {
            if (World.getPlayerByUsername(actor)!==player || World.getTotalPlayers()!==1 ||
                player.level!==0 || Math.max(Math.abs(player.x-3221),Math.abs(player.z-3218))>2 ||
                have(itemId)!==1 || [556,557,563].some(have) || staff()!==1) return;
            clearInterval(monitor);
            trace('remote-landing',{itemId,level:player.level,x:player.x,z:player.z,count:have(itemId),staff:1381});
        },15);
        monitor.unref();
    }
    if (bite) {
        const pack = player.getInventory(InvType.INV)?.items;
        if (![1891,1893].includes(bite) || pack?.[2]?.id !== bite || player.levels[3] !== 70)
            throw new Error('Unexpected isolated cake injury');
        player.levels[3] = 47; // 47/70 requires healing. One four-point bite crosses the 70% threshold.
        trace('injury', { before: 70, after: player.levels[3], bite });
    }
    if (grocery?.shop === 'viking_general_store') {
        const {shop,id} = grocery;
        const type = InvType.getByName(shop), slot = type?.stockobj?.indexOf(id) ?? -1;
        const store = World.getInventory(type.id);
        const inv = InvType.getId('inv'), coins = player.invTotal(inv, 995);
        const row = store?.items[slot];
        if (id !== 1944 || player.level !== 0 || player.getVar(347) !== 10 || player.invTotal(inv,id) !== 0 ||
            stock.length || slot < 0 || type.stockcount?.[slot] !== 10 || row?.id !== id || row.count !== 10)
            throw new Error('Expected native eggs at Sigmund');
        trace('egg-stock', {shop,id,slot,count:row.count,level:player.level});
        const sold = setInterval(() => {
            if (World.getPlayerByUsername(actor) !== player || World.getTotalPlayers() !== 1) return;
            const row = store.items[slot];
            if (row?.id !== id || row.count !== 9) return;
            clearInterval(sold);
            trace('egg-sale', {shop,id,slot,count:row.count,level:player.level,carried:player.invTotal(inv,id),
                paid:coins-player.invTotal(inv,995)});
        }, 15);
        sold.unref();
    } else if (grocery) {
        const {shop,id} = grocery;
        const valid = shop === 'gnomeshop_hudo' && [1927,1933].includes(id) ||
            shop === 'gnomeshop_heck' && id === 1927;
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if (!valid || slot < 0 || player.level !== 1) throw new Error('Invalid Grand Tree grocery row');
        const row = World.getInventory(type.id)?.items[slot];
        if (row?.id !== id || row.count !== 5) throw new Error('Expected native grocery stock');
        trace('grocery', {shop,id,slot,count:row.count,level:player.level});
    }
    if (tackle) {
        // Observe native shop stock without inserting an item or changing a restock timer.
        const {shop,id} = tackle;
        const standard: Record<number,number> = {309:5,314:1000,311:2,301:2};
        const expected: Record<string,Record<number,number>> = {
            fishingshop: standard, viking_fishmonger: standard, misc_fishmonger: standard, etc_fishmonger: standard,
            shilofishingshop: {309:5,314:800}, shantayshop: {314:500}, fishingguild: {314:1500},
            fishingshop2: {311:2,301:2},
        };
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if (!expected[shop]?.[id] || slot < 0 || player.level !== 0) throw new Error('Invalid fishing gear row');
        const row = World.getInventory(type.id)?.items[slot];
        if (row?.id !== id || row.count !== expected[shop]![id]) throw new Error('Missing native fishing gear');
        trace('tackle', {shop,id,slot,count:row.count,level:player.level});
    }
    for (const {shop, id, count} of stock) {
        const fish = [331,335,359,371,377,383];
        const stores: Record<string, number[]> = {
            fancyclothesstore: [1949], fishingshop: [335,331,359,377,371], fishingshop2: [359,371,377,383],
            fishingguild: [359,371,377], shilofishingshop: [331,335],
            viking_fishmonger: fish, misc_fishmonger: fish, etc_fishmonger: fish,
        };
        const surplus = stores[shop]?.includes(id) && count === 1;
        const vessel = sites.find(site => site.shop === shop && site.itemId === id);
        const retry = count === 0 && (vessel !== undefined || shop === 'fishingguild' && [361,379,373].includes(id) ||
            shop === 'gnomeshop' && id === 2142);
        const depleted = count === 0 && (id === 1887 && ['arheinstore','cookeryshop'].includes(shop) ||
            id === 1933 && ['khazardshop','cookeryshop','wydinstore'].includes(shop));
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if ((!surplus && !depleted && !retry) || slot < 0 || !type?.stockrate) throw new Error('Invalid isolated stock row');
        const personal = shop === 'mm_general_shop';
        // Ifaba's inv defaults to temporary scope. Read that player's native
        // inventory, never fabricate a shared world inventory for her.
        const inv = personal ? player.getInventory(type.id) : World.getInventory(type.id);
        if (vessel && 'remote' in vessel && vessel.remote) {
            const worn = InvType.getId('worn');
            const access = shop === 'mm_general_shop' ? type.scope === InvType.SCOPE_TEMP &&
                player.getVar(365) === 9 && player.invTotal(worn,4031) === 1 && player.invTotal(worn,4021) === 1 :
                shop === 'razmiregeneralstore' ? player.getVar(339) === 85 && (player.getVar(340)&64) === 64 :
                shop === 'shilojunglestore' ? player.getVar(116) === 15 :
                shop === 'regicide_general_shop' ? player.getVar(328) === 3 :
                shop === 'regicide_general_shop_2' ? player.getVar(328) === 15 :
                shop === 'generalshop7' || shop === 'junglestore';
            if (!access || id!==remoteReturn || (!personal && type.scope !== InvType.SCOPE_SHARED))
                throw new Error('Missing native merchant access or scope');
            trace('remote-access',{shop,id,valid:true,personal});
        }
        if (shop === 'fancyclothesstore') {
            if (id !== 1949 || stock.length !== 1 || type.stockcount?.[slot] !== 0 || (inv.items[slot]?.count ?? 0) !== 0)
                throw new Error('Expected empty native hat row.');
            trace('hat-surplus', {shop,id,before:0,slot});
        }
        if (vessel) {
            const row = inv?.items[slot];
            if (stock.length !== 1 || player.level !== vessel.level || !vessel.stock ||
                type.stockcount?.[slot] !== vessel.stock || row?.id !== id || row.count !== vessel.stock) throw new Error('Expected native vessel stock');
            trace('vessel', {shop,id,slot,count:row.count,level:player.level});
        }
        type.stockrate[slot] = 0;
        inv.set(slot, {id,count});
        trace('stock', {shop,id,count,slot});
        if (retry) {
            // Wait until the player has seen and closed the empty shop. Never touch player stock.
            let openedAt: number | undefined;
            const afterClose = setInterval(() => {
                if (World.getPlayerByUsername(actor) !== player || World.getTotalPlayers() !== 1) return;
                const open = player.invListeners.some((listener: {type:number}) => listener.type === type.id);
                if (open) openedAt ??= World.currentTick;
                if (open || openedAt === undefined || World.currentTick <= openedAt) return;
                clearInterval(afterClose);
                if (inv.items[slot]?.count !== 0) throw new Error('Expected an exhausted shop');
                inv.set(slot, {id,count:1});
                trace('release', {shop,id,count:1,slot,closedAfter:openedAt});
                if (vessel) {
                    const pack = InvType.getId('inv');
                    const coins = player.invTotal(pack, 995);
                    const sale = setInterval(() => {
                        if (World.getPlayerByUsername(actor) !== player || World.getTotalPlayers() !== 1) return;
                        const row = inv.items[slot];
                        if (row?.id !== id || row.count !== 0) return;
                        clearInterval(sale);
                        trace('sold', {shop,id,slot,count:row.count,carried:player.invTotal(pack,id),
                            paid:coins - player.invTotal(pack,995),level:player.level});
                    }, 15);
                    sale.unref();
                }
            }, 15);
            afterClose.unref();
        }
    }
}, 15);
interval.unref();
if (burn !== null) {
    if (![2134,2136].includes(burn)) throw new Error('Unknown meat recipe.');
    // A single failed roll. RuneScript still consumes the raw item and produces the burnt item.
    const op = ScriptOpcode.STAT_RANDOM;
    const original = ScriptRunner.HANDLERS[op];
    ScriptRunner.HANDLERS[op] = (state: {
        _activePlayer: {username:string} | null; intStack:number[]; isp:number;
        popInt(): number; pushInt(v: number): void;
    }) => {
        const match = state._activePlayer?.username === actor && state.intStack[state.isp-3] === 7 &&
            state.intStack[state.isp-2] === 128 && state.intStack[state.isp-1] === 512;
        original(state);
        if (!match) return;
        ScriptRunner.HANDLERS[op] = original;
        const rolled = state.popInt();
        state.pushInt(0);
        trace('burn', {raw:burn, rolled});
    };
}

// Native random(128) or random(512) in the named death table after npc_findhero. The first
// credited death misses. On the next death RuneScript must generate the loot.
if (directDrop) {
    const wolves = [1030,1031,1032,1033,1034,1035];
    const tables: Record<string, [string, number[], number]> = {
        'drop-imp-1944': ['[ai_queue3,imp]', [708], 36],
        'drop-imp-1933': ['[ai_queue3,imp]', [708], 89],
        'drop-white-knight-1933': ['[ai_queue3,white_knight]', [19], 124],
        'drop-black-knight-1933': ['[label,black_knight_drops]', [178,179], 36],
        'drop-tribesman-1933': ['[ai_queue3,tribesman]', [191], 133],
        'drop-imp-1931': ['[ai_queue3,imp]', [708], 87],
        'drop-canafis-citizen-1925': ['[ai_queue3,_canafis_citizen]', [1024,1025,1026,1027,1028,1029], 464],
        'drop-imp-1925': ['[ai_queue3,imp]', [708], 77],
        'drop-viking-citizen-1925': ['[ai_queue3,_viking_citizen]', [1306,1307,1308,1310,1311,1312], 483],
        'drop-goblin-1949': ['[label,goblin_drop_table]', [100,101,102,489], 22],
        'drop-imp-1949': ['[ai_queue3,imp]', [708], 123],
        'drop-pirate-1949': ['[ai_queue3,_pirate]', [182,183,184,185], 107],
        'drop-imp-2138': ['[ai_queue3,imp]', [708], 41],
        'drop-werewolf-2138': ['[ai_queue3,_werewolf]', wolves, 118],
        'drop-werewolf-2132': ['[ai_queue3,_werewolf]', wolves, 128],
        'drop-werewolf-2136': ['[ai_queue3,_werewolf]', wolves, 138],
        'drop-viking-guard': ['[label,viking_guard_drops]', [1317,1318], 79],
        'drop-barbarian': ['[ai_queue3,_barbarian]', [12,17], 89],
        'drop-imp': ['[ai_queue3,imp]', [708], 59],
        'drop-greater-demon': ['[ai_queue3,greater_demon]', [83], 115],
        'drop-black-demon': ['[ai_queue3,_black_demon]', [84], 116],
        'drop-fire-giant': ['[ai_queue3,firegiant]', [110], 110],
    };
    if (!Object.hasOwn(tables, directDrop)) throw new Error('Unknown food drop table');
    const [script, ids, hit] = tables[directDrop]!;
    const bound = directDrop.startsWith('drop-werewolf-') || directDrop.endsWith('-citizen-1925')
        ? 512 : directDrop === 'drop-tribesman-1933' ? 138 : 128;
    const op = ScriptOpcode.RANDOM;
    const original = ScriptRunner.HANDLERS[op];
    let miss = true;
    ScriptRunner.HANDLERS[op] = (state: {
        _activePlayer: {username:string} | null; _activeNpc: {type:number; nid:number;x:number;z:number;level:number} | null;
        script:{name:string}; intStack:number[]; isp:number; popInt():number; pushInt(v:number):void;
    }) => {
        const npc = state._activeNpc;
        const match = npc && ids.includes(npc.type) && state.script.name === script &&
            state.intStack[state.isp-1] === bound && state._activePlayer?.username === actor && World.getTotalPlayers() === 1;
        original(state);
        if (!match || !npc) return;
        const rolled = state.popInt();
        const selected = miss ? 0 : hit;
        state.pushInt(selected);
        trace('direct-roll', { source: directDrop, bound, rolled, selected, npcId: npc.type,
            npcIndex: npc.nid, x: npc.x, z: npc.z, level: npc.level });
        if (!miss) ScriptRunner.HANDLERS[op] = original;
        miss = false;
    };
}


// Steal only from a real, accessible and unguarded stall. The native reward
// script visits the rows in reverse order and decreases the denominator after a miss.
if (stallRoll) {
    const { loc, raw } = stallRoll;
    if (![4277,4705,4707].includes(loc) || ![331,359,377].includes(raw)) throw new Error('Unknown stall reward');
    const rolls = loc === 4277
        ? raw === 331 ? [[20,6]] : [[20,0],[6,Number(raw === 359)]]
        : raw === 377 ? [[20,19]] : [[20,0],[19,raw === 359 ? 14 : 0]];
    const op = ScriptOpcode.RANDOM;
    const original = ScriptRunner.HANDLERS[op];
    ScriptRunner.HANDLERS[op] = (state: {
        _activePlayer: {username:string} | null; _activeLoc: {type:number; x:number; z:number} | null;
        script:{name:string}; intStack:number[]; isp:number; popInt():number; pushInt(v:number):void;
    }) => {
        const target = state._activeLoc, [bound, selected] = rolls[0]!;
        const match = state.script.name === '[proc,stealing_check_for_reward]' &&
            state._activePlayer?.username === actor && World.getTotalPlayers() === 1 &&
            target?.type === loc && state.intStack[state.isp-1] === bound;
        original(state);
        if (!match || !target) return;
        const rolled = state.popInt();
        state.pushInt(selected!);
        trace('stall-roll', { loc, raw, x:target.x, z:target.z, bound, selected, rolled });
        rolls.shift();
        if (!rolls.length) ScriptRunner.HANDLERS[op] = original;
    };
}
export {};

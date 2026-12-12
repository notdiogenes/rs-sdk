// Single-user local fixture. Preserve native prices, transactions, inventory and XP.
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
const { stock, burn, grocery } = JSON.parse(config) as {
    grocery?: {shop:string; id:number} | null;
    stock: {shop:string; id:number; count:number}[]; burn: number | null;
};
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
    if (grocery) {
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
    for (const {shop, id, count} of stock) {
        const fish = [331,335,359,371,377,383];
        const stores: Record<string, number[]> = {
            fishingshop: [335,331,359,377,371], fishingshop2: [359,371,377,383],
            fishingguild: [359,371,377], shilofishingshop: [331,335],
            viking_fishmonger: fish, misc_fishmonger: fish, etc_fishmonger: fish,
        };
        const surplus = stores[shop]?.includes(id) && count === 1;
        const retry = count === 0 && (shop === 'fishingguild' && [361,379,373].includes(id) ||
            shop === 'gnomeshop' && id === 2142);
        const depleted = count === 0 && (id === 1887 && ['arheinstore','cookeryshop'].includes(shop) ||
            id === 1933 && ['khazardshop','cookeryshop','wydinstore'].includes(shop));
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if ((!surplus && !depleted && !retry) || slot < 0 || !type?.stockrate) throw new Error('Invalid isolated stock row');
        const inv = World.getInventory(type.id);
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
export {};

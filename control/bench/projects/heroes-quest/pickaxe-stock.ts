// One shared shop row in a disposable local world. All client actions and sales remain native.
const { HEROES_PICKAXE_ACTOR: actor, HEROES_PICKAXE_WORLD: config, NODE_PROFILE, LOGIN_SERVER } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config) throw new Error('Expected a private Heroes shop fixture.');
const { kind, source, store, itemId } = JSON.parse(config) as {
    kind: string; source: string; store: string; itemId: number;
};
const stores = new Map(Object.entries({
    bob: 'axeshop', arhein: 'arheinstore', drogo: 'miningstore', aemad: 'adventurershop',
    kortan: 'adventurershop', khazard: 'khazardshop', bolkoy: 'gnomeshop', chadwell: 'upassgeneralshop',
    jiminua: 'junglestore', obli: 'shilojunglestore', taxfree: 'taxfree', nurmof: 'pickaxeshop',
}));
const picks = [1265, 1267, 1269, 1273, 1271, 1275];
if (kind !== 'restock' || !stores.has(source) || stores.get(source) !== store ||
    !picks.includes(itemId) || (source !== 'nurmof' && itemId !== 1265)) throw new Error('Unexpected pickaxe shop.');
const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');

let phase = 'wait', naturalRate = 0, before = 0;
const watch = setInterval(() => {
    if (World.getTotalPlayers() > 1) throw new Error('Expected one isolated player.');
    const player = World.getPlayerByUsername(actor);
    if (!player) {
        if (phase !== 'wait') throw new Error('Player left before the stock trial finished.');
        return;
    }
    const stage = player.getVar(188);
    if (stage !== 1) throw new Error('Expected active Heroes progress.');
    const type = InvType.getByName(store);
    const slot = type?.stockobj?.indexOf(itemId) ?? -1;
    if (!type?.restock || type.scope !== InvType.SCOPE_SHARED || slot < 0 ||
        !type.stockrate || !type.stockcount?.[slot]) throw new Error('Invalid restocking shop row.');
    const shop = World.getInventory(type.id);
    const row = shop?.get(slot);
    if (row?.id !== itemId) throw new Error('Shop row changed.');
    const base = type.stockcount[slot];
    const open = player.invListeners.some((l: {type: number; source: number}) => l.type === type.id && l.source === -1);
    const coins = player.invTotal(InvType.INV, 995);
    const packed = player.invTotal(InvType.INV, itemId);
    function trace(event: string, extra: object = {}) {
        console.log('[heroes-pickaxe] ' + JSON.stringify({
            name: 'heroes-pickaxe-engine', event, tick: World.currentTick, stage, store, source, itemId, slot, base,
            naturalRate, rate: type.stockrate[slot], quantity: shop.get(slot).count, open, coins, packed, ...extra,
        }));
    }
    if (phase === 'wait') {
        naturalRate = type.stockrate[slot];
        const bank = InvType.getId('bank');
        const otherPicks = picks.reduce((n, id) => n + player.invTotal(InvType.INV, id) +
            player.invTotal(InvType.WORN, id) + player.invTotal(bank, id), 0);
        if (open || otherPicks || !coins || row.count !== base || naturalRate <= 0)
            throw new Error('Invalid initial stock or inventory.');
        // Only this row is frozen. World.ts replenishes it when tick % rate === 0.
        type.stockrate[slot] = 0;
        shop.set(slot, { id: itemId, count: 0 });
        phase = 'depleted';
        trace(phase, { otherPicks });
    } else if (phase === 'depleted') {
        if (!open) return;
        if (row.count || packed) throw new Error('The first open did not observe depletion.');
        before = coins;
        phase = 'empty-open';
        trace(phase);
    } else if (phase === 'empty-open') {
        if (open) return;
        if (row.count || packed || coins !== before) throw new Error('Unexpected change during empty visit.');
        // Restore the original quantity after the player closes the exhausted shop.
        // Price, item, sale and payment are still determined by shop.rs2.
        shop.set(slot, { id: itemId, count: base });
        phase = 'released';
        trace(phase);
    } else if (phase === 'released') {
        if (!open) return;
        if (row.count !== base || packed || coins !== before) throw new Error('Wrong stock at second open.');
        phase = 'stocked-open';
        trace(phase);
    } else if (phase === 'stocked-open') {
        if (open && row.count === base) return;
        type.stockrate[slot] = naturalRate;
        if (row.count !== base - 1 || packed !== 1 || coins >= before) throw new Error('No paid single-item purchase.');
        trace('sold', { spent: before - coins });
        clearInterval(watch);
    }
}, 15);
watch.unref();
export {};

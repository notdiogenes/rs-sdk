// Private I02 fixture. Deplete one Aubury row and observe Betty's native sale.
const { HEROES_RUNE_ACTOR: actor, HEROES_RUNE_ITEM, NODE_PROFILE, LOGIN_SERVER } = process.env;
const itemId = Number(HEROES_RUNE_ITEM);
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || ![556, 558].includes(itemId)) throw new Error('Expected a private Phoenix rune fixture.');
const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');

function shelf(store: string) {
    const type = InvType.getByName(store);
    const slot = type?.stockobj?.indexOf(itemId) ?? -1;
    const inv = type && World.getInventory(type.id);
    const row = inv?.get(slot);
    if (slot < 0 || !type?.restock || type.scope !== InvType.SCOPE_SHARED || !type.stockrate?.[slot] ||
        !type.stockcount?.[slot] || row?.id !== itemId || row.count !== type.stockcount[slot])
        throw new Error('Invalid native rune stock.');
    return { type, slot, inv, base: row.count, rate: type.stockrate[slot] };
}

const start = setInterval(() => {
    const player = World.getPlayerByUsername(actor);
    if (!player) return;
    clearInterval(start);
    const aubury = shelf('runeshop'), betty = shelf('magicshop');
    const count = (id: number) => player.invTotal(InvType.INV, id);
    const open = (shop: ReturnType<typeof shelf>) => player.invListeners.some(
        (l: {type: number; source: number}) => l.type === shop.type.id && l.source === -1);
    if (World.getTotalPlayers() !== 1 || player.getVar(188) !== 1 || player.getVar(146) !== 10 ||
        count(itemId) || player.invTotal(InvType.WORN, itemId) || player.invTotal(InvType.getId('bank'), itemId) ||
        count(itemId === 556 ? 558 : 556) !== 55 || count(995) !== 1000 || open(aubury) || open(betty))
        throw new Error('Unexpected starting Phoenix stock or player.');
    function trace(event: string) {
        console.log('[heroes-runes] ' + JSON.stringify({ event, tick: World.currentTick, itemId,
            aubury: aubury.inv.get(aubury.slot).count, betty: betty.inv.get(betty.slot).count,
            slot: betty.slot, carried: count(itemId), coins: count(995), stage: player.getVar(188) }));
    }
    // World restocks on tick % rate === 0. Leave Betty's stock and rate untouched.
    aubury.type.stockrate[aubury.slot] = 0;
    aubury.inv.set(aubury.slot, { id: itemId, count: 0 });
    trace('depleted');
    let phase = 'depleted';
    const watch = setInterval(() => {
        if (World.getTotalPlayers() !== 1 || World.getPlayerByUsername(actor) !== player ||
            player.getVar(188) !== 1 || aubury.inv.get(aubury.slot)?.count !== 0)
            throw new Error('Lost isolated rune fixture.');
        if (phase === 'depleted' && open(aubury)) {
            phase = 'empty-open';
        } else if (phase === 'empty-open' && !open(aubury)) {
            phase = 'empty-closed';
        } else if (phase === 'empty-closed' && open(betty)) {
            phase = 'stocked-open';
        } else if (phase === 'stocked-open' && count(itemId) === 55) {
            trace('sold');
            clearInterval(watch);
            aubury.type.stockrate[aubury.slot] = aubury.rate;
            aubury.inv.set(aubury.slot, { id: itemId, count: aubury.base });
            return;
        } else return;
        trace(phase);
    }, 15);
    watch.unref();
}, 15);
start.unref();
export {};

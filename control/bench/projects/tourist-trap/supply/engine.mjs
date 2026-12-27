// The shared observer validates the disposable actor, profile, ports and clock.
await import('../../../dt_terminal.mjs');

const { RS_BENCH_TERMINAL_ACTOR: actor, RS_BENCH_SHELF: raw } = process.env;
if (raw) {
    const shelf = JSON.parse(raw);
    if (![[1823,0],[314,3]].some(expected => JSON.stringify(expected) === raw)) {
        throw Error('Undeclared shop fixture');
    }
    const [id, count] = shelf;
    const src = process.cwd() + '/src';
    const { default: World } = await import(src + '/engine/World');
    const { default: InvType } = await import(src + '/cache/config/InvType');
    const shop = 'shantayshop';
    const timer = setInterval(() => {
        if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
        clearInterval(timer);
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if (slot < 0 || !type.stockrate) throw Error('Missing fixture row');
        type.stockrate[slot] = 0;
        World.getInventory(type.id).set(slot, { id, count });
        console.log('DT_SHELF ' + JSON.stringify({ shop, shelf, tick: World.currentTick }));
    }, 15);
    timer.unref();
}

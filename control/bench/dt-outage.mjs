// Change only the requested shared stock row for a disposable simulated world.
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_OUTAGE_ACTOR: actor } = process.env;
if (!/^sp[0-9a-f]{9}$/.test(actor ?? '') || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !process.env.RS_BENCH_SIM) throw Error('Expected a disposable lockstep world.');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const [shop, id] = JSON.parse(process.env.RS_BENCH_OUTAGE_ROW);
const timer = setInterval(() => {
    if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
    clearInterval(timer);
    const type = InvType.getByName(shop);
    const slot = type?.stockobj?.indexOf(id) ?? -1;
    if (slot < 0 || !type.stockrate) throw Error('Unexpected shop inventory.');
    type.stockrate[slot] = 0;
    World.getInventory(type.id).set(slot, { id, count: 0 });
    console.log('DT_OUTAGE ' + JSON.stringify({ shop, id, count: 0, tick: World.currentTick }));
}, 15);
timer.unref();

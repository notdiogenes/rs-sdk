// Freeze only Harry's harpoon row in a disposable world. All travel, shop
// quotes, purchases, catches, cooking and bank transfers remain native.
const { NODE_PROFILE:profile, LOGIN_SERVER:login, RS_BENCH_FISH_ACTOR:actor } = process.env;
if (!actor || !/^cf[0-9a-f]{8}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false') throw new Error('Expected a disposable fishing-stock fixture.');
const src = process.cwd() + '/src';
const {default:World} = await import(src + '/engine/World');
const {default:InvType} = await import(src + '/cache/config/InvType');
const timer = setInterval(() => {
    if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
    clearInterval(timer);
    const type=InvType.getByName('fishingshop2');
    const slot=type?.stockobj?.indexOf(311) ?? -1;
    if (slot < 0 || !type.stockrate) throw new Error('Harry has no harpoon stock row.');
    type.stockrate[slot]=0;
    World.getInventory(type.id).set(slot,{id:311,count:0});
    console.log('FISHING_STOCK_DEPLETED',JSON.stringify({shop:'fishingshop2',itemId:311,stock:0,tick:World.currentTick}));
},15);
timer.unref();

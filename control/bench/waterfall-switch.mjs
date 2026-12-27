// Only the private engine sees this changing rope supply.
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_OUTAGE_ACTOR: actor } = process.env;
if (!/^sp[0-9a-f]{9}$/.test(actor ?? '') || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !process.env.RS_BENCH_SIM) throw Error('Expected a disposable lockstep world.');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');

function emptyRope(shop) {
    const type = InvType.getByName(shop);
    const slot = type?.stockobj?.indexOf(954) ?? -1;
    if (slot < 0 || !type.stockrate) throw Error('Missing rope shelf at ' + shop);
    type.stockrate[slot] = 0;
    World.getInventory(type.id).set(slot, { id: 954, count: 0 });
    console.log('ROPE_EMPTY ' + JSON.stringify({ shop, tick: World.currentTick }));
}
const cycle = World.cycle;
let phase = 0;
World.cycle = function () {
    const player = World.getPlayerByUsername(actor);
    if (player && World.getTotalPlayers() === 1) {
        if (phase === 0) {
            emptyRope('khazardshop');
            phase++;
        } else if (phase === 1 && player.invTotal(93, 995) > 0) {
            emptyRope('adventurershop');
            phase++;
        }
    }
    return cycle.call(this);
};

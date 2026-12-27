// Private local engine only. The controller receives no signals or gifts.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_LOSS_ACTOR: actor, RS_BENCH_LOSS_PLAN: raw } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || !raw || !process.env.RS_BENCH_SIM)
    throw Error('Expected a disposable lockstep world');
const plan = JSON.parse(raw);
if (![plan.varp, plan.value, plan.deaths].every(Number.isInteger) || ![1, 2].includes(plan.deaths))
    throw Error('Expected stage and death count');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');

function stock(player, inv, slots) {
    const items = [];
    for (let slot = 0; slot < slots; slot++) {
        const obj = player.invGetSlot(inv, slot);
        if (obj) items.push([obj.id, obj.count]);
    }
    return items;
}
const cycle = World.cycle;
let fired = 0, last = -Infinity;
World.cycle = function () {
    const p = World.getPlayerByUsername(actor);
    if (p && World.getTotalPlayers() === 1 && fired < plan.deaths && World.currentTick - last > 20 &&
        World.currentTick >= 10 && p.getVar(plan.varp) === plan.value &&
        (!plan.near || (p.level === plan.near.level && Math.abs(p.x - plan.near.x) <= plan.near.radius &&
            Math.abs(p.z - plan.near.z) <= plan.near.radius)) &&
        (!plan.item || p.invTotal(93, plan.item) > 0) &&
        (!plan.dialogue || (p.activeScript && p.modalChat > 0)) &&
        (!plan.walking || p.hasWaypoints()) && (!plan.target || p.target?.type === plan.target)) {
        const death = ScriptProvider.getByName('[debugproc,death]');
        if (!death) throw Error('Missing game death procedure');
        const event = { tick: World.currentTick, attempt: ++fired, stage: p.getVar(plan.varp),
            walking: p.hasWaypoints(), tile: [p.x, p.z, p.level], modal: p.modalChat, target: p.target?.type,
            inventory: stock(p, 93, 28), equipment: stock(p, 94, 14) };
        last = World.currentTick;
        if (!plan.partial) p.setVar(VarPlayerType.getId('pk_skull'), last + 1000);
        p.executeScript(ScriptRunner.init(death, p), false, true);
        console.log('DT_LOSS ' + JSON.stringify(event));
    }
    return cycle.call(this);
};

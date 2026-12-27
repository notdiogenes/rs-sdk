// This observer asserts the private actor, profile, ports, LOGIN_SERVER and
// 400 ms tick configuration before we attach any intervention to World.cycle.
await import('./dt_terminal.mjs');

const { RS_BENCH_TERMINAL_ACTOR: actor, RS_BENCH_LOSS_PLAN: raw } = process.env;
if (!raw) throw Error('Missing local quest loss plan');
const plan = JSON.parse(raw);
if (![plan.varp, plan.value, plan.deaths].every(Number.isInteger) || ![1, 2].includes(plan.deaths) ||
    !(plan.dialogue || plan.walking) || (plan.item !== undefined && !Number.isInteger(plan.item))) {
    throw Error('Expected a checkpoint, active dialogue or movement, and one or two deaths');
}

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

function ready(player) {
    if (player.getVar(plan.varp) !== plan.value) return false;
    if (plan.item !== undefined && !player.invTotal(93, plan.item)) return false;
    if (plan.dialogue && !(player.activeScript && player.modalChat > 0)) return false;
    if (plan.walking && !player.hasWaypoints()) return false;
    const near = plan.near;
    return !near || (player.level === near.level && Math.abs(player.x - near.x) <= near.radius &&
        Math.abs(player.z - near.z) <= near.radius);
}

const cycle = World.cycle;
let fired = 0, last = -Infinity;
World.cycle = function () {
    const p = World.getPlayerByUsername(actor);
    if (p && World.getTotalPlayers() === 1 && World.currentTick - last > 20 && ready(p)) {
        const death = ScriptProvider.getByName('[debugproc,death]');
        if (!death) throw Error('Missing native death procedure');
        const event = { tick: World.currentTick, attempt: ++fired, stage: p.getVar(plan.varp),
            walking: p.hasWaypoints(), tile: [p.x, p.z, p.level], modal: p.modalChat,
            inventory: stock(p, 93, 28), equipment: stock(p, 94, 14) };
        last = World.currentTick;
        if (!plan.partial) p.setVar(VarPlayerType.getId('pk_skull'), last + 1000);
        p.executeScript(ScriptRunner.init(death, p), false, true);
        console.log('DT_LOSS ' + JSON.stringify(event));
        if (fired === plan.deaths) World.cycle = cycle;
    }
    return cycle.call(this);
};

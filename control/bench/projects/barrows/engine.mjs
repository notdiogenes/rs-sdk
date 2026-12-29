// Engine-only preload for a single disposable script-project lockstep account.
// There is no controller callback, fixture reset, or replacement grant.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const env = process.env;
const actor = env.RS_BENCH_LOSS_ACTOR;
const simulation = JSON.parse(env.RS_BENCH_SIM || '{}');
const plan = JSON.parse(env.RS_BENCH_LOSS_PLAN || '{}');
if (env.LOGIN_SERVER !== 'false' || env.WEB_TRANSPORT_WORKER !== 'false' || env.EASY_STARTUP !== 'false' ||
    !/^sp[0-9a-f]{16}$/.test(env.NODE_PROFILE ?? '') || !/^sp[0-9a-f]{9}$/.test(actor ?? '') ||
    simulation.account !== actor || !Number.isSafeInteger(simulation.seed) || simulation.pvp ||
    !simulation.events?.endsWith('/simulation.jsonl') || env.GE_DATABASE !== join(dirname(simulation.events), 'market.sqlite')) {
    throw Error('Expected a disposable offline Barrows lockstep account');
}
if (!['prepare', 'mounds', 'tunnels'].includes(plan.stage) || ![0, 1, 2].includes(plan.deaths) ||
    typeof plan.partial !== 'boolean' || (plan.deaths === 0 && plan.stage !== 'prepare')) {
    throw Error('Expected a Barrows loss stage, partial flag, and zero to two deaths');
}
const ack = join(dirname(simulation.events), 'controller.ack');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');

function run(p, name, args = []) {
    const script = ScriptProvider.getByName(name);
    if (!script) throw Error('Missing Barrows fixture procedure ' + name);
    p.executeScript(ScriptRunner.init(script, p, null, args), true, true);
}

function stock(p, inv) {
    const result = [];
    for (let i = 0, n = p.invSize(inv); i < n; i++) {
        const item = p.invGetSlot(inv, i);
        if (item) result.push([item.id, item.count]);
    }
    return result;
}

let fired = 0, pending = false;
function snapshot(p) {
    return { tick: World.currentTick, attempt: fired, stage: plan.stage, partial: plan.partial,
        tile: [p.x, p.z, p.level], hp: p.levels[3], walking: p.hasWaypoints(),
        target: p.target?.type ?? null, modal: p.modalMain, skull: p.getVar(78), protectItem: p.getVar(91),
        layout: p.getVar(452), kills: p.getVar(453), inventory: stock(p, 93),
        equipment: stock(p, 94), bank: stock(p, 95) };
}

function ready(p) {
    if (p.level !== 0 || p.levels[3] <= 0 || p.getVar(219) || p.loggingOut) return false;
    if (plan.stage === 'prepare') return p.modalMain === 5292;
    if (p.x < 3520 || p.x >= 3584 || !p.invTotal(93, 952)) return false;
    if (plan.stage === 'mounds') return p.z >= 3264 && p.z < 3328 && p.hasWaypoints();
    const layout = p.getVar(452);
    const mask = p.getVar(453) & 63;
    return p.z >= 9664 && p.z < 9728 && !(layout & (1 << 26)) && (mask | (layout & 63)) === 63 &&
        (p.hasWaypoints() || p.target?.type >= 2025 && p.target.type <= 2037);
}

function loseKit(p, before) {
    // Keep the unrelated knife and all banked stock. Refresh the equipment
    // display and bonuses through the same procedure as normal unequipping.
    const previousWeapon = p.invGetSlot(94, 3)?.id ?? -1;
    const supplies = plan.partial ? [952] : [952, 554, 556, 563, 385, 2434];
    const gear = plan.partial ? [1163] : [1163, 1725, 4151, 1127, 1201, 1079];
    if (!supplies.every(id => p.invTotal(93, id)) || !gear.every(id => p.invTotal(94, id)))
        throw Error('Missing selected expedition items at the bank loss checkpoint');
    for (const id of supplies) p.invDel(93, id, p.invTotal(93, id));
    for (const id of gear) p.invDel(94, id, p.invTotal(94, id));
    run(p, '[proc,update_all]', [previousWeapon]);
    const after = snapshot(p);
    if (supplies.some(id => p.invTotal(93, id)) || gear.some(id => p.invTotal(94, id)) ||
        before.hp !== after.hp || JSON.stringify(before.bank) !== JSON.stringify(after.bank))
        throw Error('Barrows loss changed protected state or left selected items');
    console.log('BARROWS_LOSS ' + JSON.stringify({ ...before, kind: 'kit', after }));
}

// After native actions (including opening bank_main), before the client is
// sent that tick's updates. The first withdrawal cannot precede the loss.
const processPlayers = World.processPlayers;
World.processPlayers = function () {
    processPlayers.call(this);
    const p = World.getPlayerByUsername(actor);
    if (!p || World.getTotalPlayers() !== 1 || !World.benchClock || existsSync(simulation.events + '.stop')) return;
    if (pending) {
        // player_death respawns in Lumbridge, clears the skull, and restores
        // stats. Wait for the actual result before arming a second event.
        if (p.levels[3] <= 0 || p.getVar(219) || p.level !== 0 ||
            Math.max(Math.abs(p.x - 3221), Math.abs(p.z - 3218)) > 2) return;
        console.log('BARROWS_RESPAWN ' + JSON.stringify(snapshot(p)));
        pending = false;
        if (fired === plan.deaths) World.processPlayers = processPlayers;
        return;
    }
    if (!ready(p) || !existsSync(ack)) return;
    fired++;
    const before = snapshot(p);
    if (!plan.deaths) {
        loseKit(p, before);
        World.processPlayers = processPlayers;
        return;
    }
    if (before.protectItem || before.skull) throw Error('Unexpected death protection or skull at Barrows checkpoint');
    // Native unskulled deaths keep three high-value items. Full loss uses
    // the game's own skull rule. No inventory is changed by this branch.
    if (!plan.partial) p.setVar(78, World.currentTick + 1000);
    run(p, '[debugproc,death]');
    if (p.levels[3] !== 0) throw Error('Barrows native death did not reach zero Hitpoints');
    pending = true;
    console.log('BARROWS_LOSS ' + JSON.stringify({ ...before, kind: 'death', hpAfter: p.levels[3], skullAtDeath: p.getVar(78) }));
};

// Disposable LocalGame engine preload. Only the skull and the engine death
// procedure are stimuli. Travel, inventory, banking and journal stay in game.
import { existsSync } from 'node:fs';
const { HEROES_MINE_TRIGGER: mine, HEROES_LADDER_TRIGGER: ladder,
    HEROES_DEATH_ACTOR: actor, HEROES_DEATH_COUNT: count, HEROES_DEATH_SKULL: skull,
    NODE_PROFILE: profile, LOGIN_SERVER: login } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !/^[12]$/.test(count ?? '') || !/^[01]$/.test(skull ?? '')) {
    throw new Error('The ice-kit probe needs an isolated LocalGame and explicit death parameters.');
}

const src = process.cwd() + '/src';
const { default: World } = await import(`${src}/engine/World`);
const { CoordGrid } = await import(`${src}/engine/CoordGrid`);
const { default: InvType } = await import(`${src}/cache/config/InvType`);
const { default: VarPlayerType } = await import(`${src}/cache/config/VarPlayerType`);
const { default: ScriptRunner } = await import(`${src}/engine/script/ScriptRunner`);
const { default: ScriptProvider } = await import(`${src}/engine/script/ScriptProvider`);

// Interrupt the first ladder attempt in the lair, or the existing west slide approach.
const trigger = ladder ?? mine;
const target = ladder ? { x: 2849, z: 3513 } : { x: 2837, z: 3517 };
const gap = (p: { x: number; z: number }) => Math.max(Math.abs(p.x - target.x), Math.abs(p.z - target.z));
let attempt = 0;
let waiting = false;
let original: unknown;
const observe = setInterval(() => {
    const p = World.getPlayerByUsername(actor);
    if (!p) return;
    if (World.getTotalPlayers() > 1) throw new Error('C01 requires a private world.');
    if (World.getTotalPlayers() !== 1) return;
    const stage = p.getVar(188);
    if (!original && stage !== 1) return; // Also allow an acceptance → ice-kit pair.
    if (stage !== 1 || p.getVar(101) !== 55) throw new Error('Expected active stage 1 with 55 points.');
    const items = (type: number) => p.getInventory(type).items.filter(Boolean);
    const trace = (event: string) => console.log('[ice-death] ' + JSON.stringify({
        event, attempt, tick: World.currentTick, stage, qp: p.getVar(101), hp: p.levels[3],
        prayer: p.levels[5], mining: p.levels[14], x: p.x, z: p.z, level: p.level,
        skulled: p.getVar(78) > 0, destination: p.hasWaypoints() ? CoordGrid.unpackCoord(p.waypoints[0]) : null,
        inventory: items(InvType.INV), equipment: items(InvType.WORN), bank: items(InvType.getId('bank')),
    }));
    if (!original) {
        original = p;
        trace('entry');
    }
    if (p !== original) throw new Error('Player reloaded during ice-kit recovery.');
    if (waiting) {
        if (!p.levels[3]) return;
        // player/scripts/death.rs2 uses map_findsquare around 0_50_50_21_18.
        if (p.level !== 0 || Math.abs(p.x - 3221) > 2 || Math.abs(p.z - 3218) > 2) {
            throw new Error('Expected a living Lumbridge respawn.');
        }
        trace('respawn');
        waiting = false;
        return;
    }
    if (p.level !== 0 || !p.levels[3] || gap(p) > 12) return;
    // Interrupt the controller at the slide or ladder dispatch boundary.
    // Require a separate attempt by the new life for every subsequent loss.
    if (trigger && gap(p) !== 0) return;
    if (gap(p) === 0 && (!trigger || attempt === Number(count))) {
        if (attempt) trace('return');
        trace('ready');
        clearInterval(observe);
        return;
    }
    // Interrupt a real walking leg, not a timer or the controller's phase label.
    if (trigger) {
        if (!existsSync(trigger + '-' + (attempt + 1))) return;
    } else if (attempt >= Number(count) || !p.hasWaypoints() || gap(CoordGrid.unpackCoord(p.waypoints[0])) > 12) return;
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death || p.getVar(78) > 0 || p.getVar(VarPlayerType.getId('prayer8')) > 0) throw new Error('Unexpected skull or protection before death.');
    if (attempt) trace('return');
    if (skull === '1') p.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    attempt++;
    trace('death');
    p.executeScript(ScriptRunner.init(death, p), false, true);
    if (p.levels[3] !== 0) throw new Error('Server death did not reduce HP to zero.');
    trace('zero-hp');
    waiting = true;
}, 15);
observe.unref();

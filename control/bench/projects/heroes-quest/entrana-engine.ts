// Disposable LocalGame only. Each marker is a new approach to the Port Sarim monk.
// Only the optional skull and the native death procedure alter the player.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_ENTRANA_ACTOR: actor, HEROES_ENTRANA_DIR: dir, HEROES_ENTRANA_FAULT: fault,
    HEROES_DEATH_COUNT: count, HEROES_DEATH_SKULL: skull, NODE_PROFILE, LOGIN_SERVER, COMBAT_AUDIT_MESSAGES } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || COMBAT_AUDIT_MESSAGES !== '1' || fault !== 'death' ||
    !/^[12]$/.test(count ?? '') || !/^[01]$/.test(skull ?? ''))
    throw new Error('Expected an isolated Heroes’ Entrana death fixture.');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');

let deaths = 0, waiting = false;
let owner: unknown;
const observe = setInterval(() => {
    const total = World.getTotalPlayers();
    if (!total) return;
    const p = World.getPlayerByUsername(actor);
    if (total !== 1 || !p || p.username !== actor || (owner && p !== owner))
        throw new Error('Entrana recovery requires the original account alone in LocalGame.');
    owner = p;
    if (!waiting && !existsSync(join(dir, 'monk-' + (deaths + 1)))) return;
    if (p.getVar(188) !== 1 || p.getVar(101) !== 55)
        throw new Error('Expected active Heroes’ Quest stage 1 and 55 points.');

    const items = (inv: number) => p.getInventory(inv).items.flatMap(
        (item: { id: number; count: number } | null, slot: number) =>
            item ? [{ slot, id: item.id, count: item.count }] : []);
    const snapshot = (event: 'death' | 'zero-hp' | 'respawn' | 'return', life: number) => {
        console.log('[heroes-entrana] ' + JSON.stringify({ event, life, tick: World.currentTick,
            stage: p.getVar(188), qp: p.getVar(101), x: p.x, z: p.z, level: p.level,
            hp: p.levels[3], skulled: p.getVar(78) > 0, inventory: items(InvType.INV),
            equipment: items(InvType.WORN), bank: items(InvType.getId('bank')) }));
    };
    if (waiting) {
        if (p.levels[3] === 0) return;
        if (p.level !== 0 || Math.max(Math.abs(p.x - 3221), Math.abs(p.z - 3218)) > 2 || p.getVar(78) > 0)
            throw new Error('Expected a living unskulled Lumbridge respawn.');
        snapshot('respawn', deaths);
        waiting = false;
        return;
    }

    const hands = p.getInventory(InvType.WORN).items[9];
    if (p.level !== 0 || Math.max(Math.abs(p.x - 3047), Math.abs(p.z - 3235)) > 5 || p.levels[3] <= 0 ||
        hands?.id !== 1580 || hands.count !== 1 || p.getVar(78) > 0 || p.getVar(VarPlayerType.getId('prayer8')) > 0)
        throw new Error('Expected an unskulled Port Sarim approach wearing ice gloves without Protect Item.');
    if (deaths === Number(count)) {
        snapshot('return', deaths + 1);
        clearInterval(observe);
        return;
    }
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death) throw new Error('Missing LocalGame death script.');
    if (skull === '1') p.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    snapshot('death', ++deaths);
    p.executeScript(ScriptRunner.init(death, p), false, true);
    if (p.levels[3] !== 0) throw new Error('Engine death did not reduce HP to zero.');
    snapshot('zero-hp', deaths);
    waiting = true;
}, 15);
observe.unref();
export {};

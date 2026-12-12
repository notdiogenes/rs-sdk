// Observe real inventory changes at world-tick boundaries, including stack and
// slot identity. The only mutation is the requested local native death.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_EEL_ACTOR: actor, HEROES_EEL_DIR: dir, HEROES_EEL_STOP: stop, HEROES_EEL_FAULT: fault,
    HEROES_DEATH_COUNT: deaths, HEROES_DEATH_SKULL: skull, LOGIN_SERVER, NODE_PROFILE, COMBAT_AUDIT_MESSAGES } = process.env;
const dying = /^(kit|oil|rod|entry|jail|key|gate|fish|cook)-death$/.test(fault ?? '');
const gang = /^(phoenix|black-arm)$/.test(stop ?? '') &&
    (!fault || /^(kit-bank|kit-walk|kit-stale|cook-loss)$/.test(fault));
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || COMBAT_AUDIT_MESSAGES !== '1' ||
    (!gang && !/^eel-(kit|oil|rod|entry|jail|key|gate|fish|cook)$/.test(stop ?? '')) ||
    (dying && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ eel preparation fixture.');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');

let owner: unknown, last: string | undefined, life = 1, waiting = false;
let ground: object | undefined;
if (fault === 'oil-pile' || fault === 'oil-pile-second' || fault === 'rod-pile') {
    const { EntityLifeCycle } = await import(src + '/engine/entity/EntityLifeCycle');
    const { ScriptOpcode } = await import(src + '/engine/script/ScriptOpcode');
    const handlers = ScriptRunner.HANDLERS;
    const take = handlers[ScriptOpcode.OBJ_TAKEITEM];
    const [id, x, z] = fault === 'rod-pile' ? [307, 2860, 3335] as const :
        fault === 'oil-pile' ? [229, 2808, 3343] as const : [229, 2809, 3342] as const;
    type Obj = { type: number; count: number; level: number; x: number; z: number; receiver64: bigint;
        isValid(hash: bigint): boolean; lifecycle: number; lifecycleTick: number; isActive: boolean };
    type Player = { username: string; hash64: bigint; invTotal(inv: number, item: number): number };
    handlers[ScriptOpcode.OBJ_TAKEITEM] = (s: { _activeObj: Obj | null; _activePlayer: Player | null }) => {
        const obj = s._activeObj, p = s._activePlayer;
        if (obj?.type !== id || !p) return take(s);
        if (p !== owner || p.username !== actor || World.getTotalPlayers() !== 1 || ground ||
            obj.lifecycle !== EntityLifeCycle.RESPAWN || obj.receiver64 !== -1n || !obj.isValid(p.hash64) ||
            obj.count !== 1 || obj.level !== 0 || obj.x !== x || obj.z !== z)
            throw new Error('Expected the exact public eel supply spawn on the original account.');
        const before = p.invTotal(InvType.INV, id);
        const result = take(s);
        ground = { itemId: id, x, z, level: obj.level, count: obj.count, tick: World.currentTick,
            before, after: p.invTotal(InvType.INV, id), bank: p.invTotal(InvType.getId('bank'), id),
            active: obj.isActive, respawn: obj.lifecycleTick };
        return result;
    };
}
const observe = setInterval(() => {
    // Username lookup includes queued logins. Only observe active slots.
    const total = World.getTotalPlayers();
    if (!total) return;
    const p = World.getPlayerByUsername(actor);
    if (total !== 1 || !p || p.username !== actor) throw new Error('Expected one isolated player.');
    if (owner && p !== owner) { // The reload verifier observes the new login separately.
        clearInterval(observe);
        return;
    }
    owner = p;
    const items = (inv: number) => p.getInventory(inv).items.flatMap(
        (i: { id: number; count: number } | null, slot: number) =>
            i ? [{ id: i.id, count: i.count, slot }] : []);
    const read = () => ({ inventory: items(InvType.INV), equipment: items(InvType.WORN),
        bank: items(InvType.getId('bank')), stage: p.getVar(188), qp: p.getVar(101) });
    const snapshot = (event: string, state = read()) => {
        last = JSON.stringify(state);
        console.log('[heroes-eel] ' + JSON.stringify({ event, tick: World.currentTick, life, hp: p.levels[3],
            x: p.x, z: p.z, level: p.level, herblore: p.levels[15], skulled: p.getVar(78) > 0, ground, ...state }));
        ground = undefined;
    };
    if (waiting) {
        if (p.levels[3] === 0) return;
        if (p.level !== 0 || Math.max(Math.abs(p.x - 3221), Math.abs(p.z - 3218)) > 2 || p.getVar(78) > 0)
            throw new Error('Expected an unskulled Lumbridge respawn.');
        snapshot('respawn');
        life++;
        waiting = false;
        return;
    }
    const state = read();
    if (state.qp !== 55 && !last) return;
    if (JSON.stringify(state) !== last) snapshot('stock', state);
    if (!dying || !existsSync(join(dir, 'eel-' + life))) return;
    if (state.stage !== 1 || state.qp !== 55 || p.invTotal(InvType.INV, 1583) !== 1 || p.levels[3] <= 0 ||
        p.getVar(78) > 0 || p.getVar(VarPlayerType.getId('prayer8')) > 0)
        throw new Error('Unexpected eel attempt or protected inventory.');
    if (life > Number(deaths)) {
        snapshot('return');
        life++;
        return;
    }
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death) throw new Error('Missing native death procedure.');
    if (skull === '1') p.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    snapshot('death');
    p.executeScript(ScriptRunner.init(death, p), false, true);
    if (p.levels[3] !== 0) throw new Error('Expected native HP loss.');
    snapshot('zero-hp');
    waiting = true;
}, 15);
observe.unref();
export {};

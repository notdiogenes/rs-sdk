// Private LocalGame only. Observe real kill credit and object identity independently
// of the controller. Only C01 requests a skull and the native death procedure.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_GLOVE_ACTOR: actor, HEROES_GLOVE_DIR: dir, HEROES_GLOVE_FAULT: fault,
    HEROES_DEATH_COUNT: count, HEROES_DEATH_SKULL: skull, NODE_PROFILE, LOGIN_SERVER, COMBAT_AUDIT_MESSAGES } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || COMBAT_AUDIT_MESSAGES !== '1' ||
    (fault === 'death' && (!/^[12]$/.test(count ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ Queen fixture.');
const rival = 'rp' + actor.slice(2);
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const { ScriptOpcode: op } = await import(src + '/engine/script/ScriptOpcode');
const handlers = ScriptRunner.HANDLERS;
type Ground = {type: number; count: number; x: number; z: number; level: number; receiver64: bigint; isActive: boolean; isValid(hash: bigint): boolean};
type Player = {username: string; hash64: bigint; getVar(id: number): number; invTotal(inv: number, id: number): number};
type Context = {
    _activePlayer: Player | null; _activeNpc: {type: number; nid: number; x: number; z: number; level: number} | null;
    _activeObj: Ground | null; script: {name: string}; intStack: number[]; isp: number;
};
let owner: Player | undefined;
function trace(event: string, p: Player, data: object) {
    const n = World.getTotalPlayers();
    if (p.username !== actor || (owner && owner !== p) || p.getVar(188) !== 1 || p.getVar(101) !== 55 ||
        !(n === 1 || (fault === 'rival' && n === 2 && World.getPlayerByUsername(rival))))
        throw new Error('Expected original J1 account in private world.');
    owner = p;
    console.log('[heroes-gloves] ' + JSON.stringify({ event, tick: World.currentTick, stage: p.getVar(188),
        qp: p.getVar(101), held: p.invTotal(InvType.INV, 1580), worn: p.invTotal(InvType.WORN, 1580),
        stored: p.invTotal(InvType.getId('bank'), 1580), ...data }));
}

const script = '[proc,npc_default_death]';
const credit = handlers[op.NPC_FINDHERO], add = handlers[op.OBJ_ADD], take = handlers[op.OBJ_TAKEITEM];
let credited: Context | undefined;
let attempt = 0;
const drops = new Map<Ground, number>();
const player = (p: Player) => p.username === rival ? World.getPlayerByUsername(actor) : p;
const other = (p: Player) => fault === 'rival' && p.username === rival;
handlers[op.NPC_FINDHERO] = (s: Context) => {
    const result = credit(s);
    const npc = s._activeNpc, p = s._activePlayer;
    if (s.script.name !== script || npc?.type !== 795 || s.intStack[s.isp-1] !== 1 || !p || !(p.username === actor || other(p))) return result;
    credited = s;
    trace('credit', player(p), { rival: other(p), attempt: ++attempt, npcId: npc.type, index: npc.nid, x: npc.x, z: npc.z, level: npc.level });
    return result;
};
handlers[op.OBJ_ADD] = (s: Context) => {
    const result = add(s);
    if (s !== credited || s.script.name !== script) return result;
    const obj = s._activeObj, p = s._activePlayer;
    if (!p || !obj?.isActive || obj.type !== 1580 || obj.count !== 1 || obj.receiver64 !== p.hash64)
        throw new Error('Missing native Queen drop.');
    drops.set(obj, attempt);
    trace('drop', player(p), { rival: other(p), attempt, itemId: obj.type, count: obj.count, x: obj.x, z: obj.z, level: obj.level });
    credited = undefined;
    return result;
};
handlers[op.OBJ_TAKEITEM] = (s: Context) => {
    const obj = s._activeObj, p = s._activePlayer;
    if (!obj || obj.type !== 1580 || !p || !owner) return take(s);
    const other = fault === 'rival' && p.username === rival;
    if (!drops.has(obj) || !obj.isActive || (!other && p !== owner) || !obj.isValid(p.hash64))
        throw new Error('Pickup did not target a credited Queen drop.');
    const before = p.invTotal(InvType.INV, 1580);
    const result = take(s);
    trace(other ? 'rival' : 'pickup', owner, { attempt: drops.get(obj), itemId: obj.type, x: obj.x, z: obj.z,
        level: obj.level, before, after: p.invTotal(InvType.INV, 1580), active: obj.isActive });
    drops.delete(obj);
    return result;
};

if (fault === 'death') {
    let deaths = 0, waiting = false;
    const observe = setInterval(() => {
        const p = World.getPlayerByUsername(actor);
        if (!p || World.getTotalPlayers() !== 1) return;
        const snapshot = (event: string, life: number) => {
            const items = (inv: number) => p.getInventory(inv).items.filter(Boolean);
            trace(event, p, { life, hp: p.levels[3], prayer: p.levels[5], x: p.x, z: p.z, level: p.level,
                skulled: p.getVar(78) > 0, inventory: items(InvType.INV), equipment: items(InvType.WORN),
                bank: items(InvType.getId('bank')) });
        };
        if (waiting) {
            if (!p.levels[3]) return;
            if (Math.abs(p.x - 3221) > 2 || Math.abs(p.z - 3218) > 2 || p.level !== 0)
                throw new Error('Expected Lumbridge respawn.');
            snapshot('respawn', deaths);
            waiting = false;
            return;
        }
        if (!existsSync(join(dir, 'queen-' + (deaths + 1)))) return;
        if (p.level !== 0 || Math.max(Math.abs(p.x - 2866), Math.abs(p.z - 9954)) > 15 ||
            !p.levels[3] || p.getVar(78) > 0 || p.getVar(VarPlayerType.getId('prayer8')) > 0)
            throw new Error('Expected an unskulled Queen approach with no Protect Item.');
        if (deaths === Number(count)) {
            snapshot('return', deaths);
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
}
export {};

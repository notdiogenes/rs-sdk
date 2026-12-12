// Disposable local worlds only. Observe the native NPC credit and the exact
// private feather through pickup or expiry. Never create an item or award credit.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_FEATHER_ACTOR: actor, HEROES_FEATHER_DIR: dir, HEROES_FEATHER_FAULT: fault,
    HEROES_FEATHER_STOP: stop, HEROES_DEATH_COUNT: deaths, HEROES_DEATH_SKULL: skull,
    LOGIN_SERVER, NODE_PROFILE, COMBAT_AUDIT_MESSAGES } = process.env;
const dying = fault === 'bird-death' || fault === 'return-death';
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || COMBAT_AUDIT_MESSAGES !== '1' || !['fire-feather', 'sarim-return'].includes(stop ?? '') ||
    (dying && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ feather fixture.');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: NpcType } = await import(src + '/cache/config/NpcType');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { ScriptOpcode: op } = await import(src + '/engine/script/ScriptOpcode');
type Tile = {x: number; z: number; level: number};
type Bird = Tile & {type: number; nid: number; isActive: boolean};
type Obj = Tile & {type: number; count: number; receiver64: bigint; isActive: boolean; isValid(hash: bigint): boolean};
type Player = Tile & {username: string; hash64: bigint; getVar(id: number): number; invTotal(inv: number, id: number): number};
type Context = {
    _activePlayer: Player | null; _activeNpc: Bird | null; _activeObj: Obj | null;
    script: {name: string}; intStack: number[]; isp: number;
};
let owner: Player | undefined;
function check(p: Player) {
    if (!p || p.username !== actor || World.getTotalPlayers() !== 1 || (owner && owner !== p) ||
        p.getVar(188) !== 1 || p.getVar(101) !== 55) throw new Error('Expected the original J1 player alone.');
    owner = p;
}
function trace(event: string, p: Player, data: object) {
    check(p);
    console.log('[heroes-feather] ' + JSON.stringify({ event, tick: World.currentTick,
        stage: p.getVar(188), qp: p.getVar(101), held: p.invTotal(InvType.INV, 1583),
        worn: p.invTotal(InvType.WORN, 1580), stored: p.invTotal(InvType.getId('bank'), 1583), ...data }));
}
const tile = ({ x, z, level }: Tile) => ({ x, z, level });
const bird = (n: Bird) => ({ npcId: n.type, index: n.nid, ...tile(n) });
const feather = (o: Obj) => ({ itemId: o.type, count: o.count, ...tile(o) });
const handlers = ScriptRunner.HANDLERS;
const credit = handlers[op.NPC_FINDHERO], add = handlers[op.OBJ_ADD], take = handlers[op.OBJ_TAKEITEM];
let credited: Context | undefined, attempt = 0;
const drops = new Map<Obj, number>();
handlers[op.NPC_FINDHERO] = (s: Context) => {
    const result = credit(s);
    const npc = s._activeNpc, p = s._activePlayer;
    if (s.script.name === '[ai_queue3,fire_bird]' && npc?.type === 139 && s.intStack[s.isp - 1] === 1 && p) {
        if (credited) throw new Error('Previous Fire Bird credit had no feather.');
        credited = s;
        trace('credit', p, { ...bird(npc), attempt: ++attempt });
    }
    return result;
};
handlers[op.OBJ_ADD] = (s: Context) => {
    const result = add(s);
    const obj = s._activeObj, p = s._activePlayer;
    // The ordinary death drop precedes the Heroes' Quest feather.
    if (s !== credited || obj?.type !== 1583) return result;
    if (!p || !obj.isActive || obj.count !== 1 || obj.receiver64 !== p.hash64)
        throw new Error('Expected a single private Fire Bird drop.');
    trace('drop', p, { ...feather(obj), attempt });
    drops.set(obj, attempt);
    credited = undefined;
    return result;
};
handlers[op.OBJ_TAKEITEM] = (s: Context) => {
    const obj = s._activeObj, p = s._activePlayer;
    if (obj?.type !== 1583 || !p) return take(s);
    const n = drops.get(obj);
    if (!n || p !== owner || !obj.isActive || !obj.isValid(p.hash64) || p.invTotal(InvType.WORN, 1580) !== 1)
        throw new Error('Attempted to collect an uncredited feather or missing gloves.');
    const before = p.invTotal(InvType.INV, 1583);
    const result = take(s);
    trace('pickup', p, { ...feather(obj), attempt: n, before, after: p.invTotal(InvType.INV, 1583), active: obj.isActive });
    if (!obj.isActive) drops.delete(obj);
    return result;
};

if (fault === 'replace-feather') {
    const watch = setInterval(() => {
        for (const [obj, n] of drops) {
            if (obj.isActive) continue;
            trace('expired', World.getPlayerByUsername(actor), { ...feather(obj), attempt: n, active: false });
            drops.delete(obj);
        }
    }, 15);
    watch.unref();
}

if (fault === 'bird-absent') {
    // Use the map spawn's configured respawn and engine lifecycle. No kill
    // is fabricated. The actor must observe absence, wait and earn the drop.
    let missing: Bird | undefined;
    const watch = setInterval(() => {
        if (!World.getTotalPlayers()) return; // Username lookup includes queued logins.
        const p = World.getPlayerByUsername(actor);
        if (!p) return;
        if (missing) {
            if (!missing.isActive) return;
            trace('respawned', p, bird(missing));
            clearInterval(watch);
            return;
        }
        if (p.level !== 0 || Math.max(Math.abs(p.x - 2847), Math.abs(p.z - 3386)) > 12 ||
            p.invTotal(InvType.WORN, 1580) !== 1 || p.invTotal(InvType.INV, 1583)) return;
        check(p);
        const candidates = [...World.npcs].filter(n => n.type === 139 && n.isActive && n.level === 0 &&
            Math.max(Math.abs(n.x - 2847), Math.abs(n.z - 3386)) <= 20);
        if (candidates.length !== 1 || attempt) throw new Error('Expected a single unclaimed local Fire Bird.');
        const npc: Bird = candidates[0];
        const duration = NpcType.get(139).respawnrate;
        if (duration !== 70) throw new Error('Unexpected Fire Bird respawn rate.');
        World.removeNpc(npc, duration);
        if (npc.isActive) throw new Error('Fire Bird remained visible.');
        missing = npc;
        trace('absent', p, { ...bird(npc), duration });
    }, 15);
    watch.unref();
}

if (dying) {
    let life = 1, waiting = false;
    const watch = setInterval(() => {
        const marker = join(dir, 'feather-' + life);
        if (!waiting && !existsSync(marker)) return;
        const p = World.getPlayerByUsername(actor);
        check(p);
        const items = (inv: number) => p.getInventory(inv).items.flatMap(
            (i: {id: number; count: number} | null, slot: number) => i ? [{ slot, id: i.id, count: i.count }] : []);
        const snapshot = (event: string, data: object = {}) => trace(event, p, { life, ...tile(p), hp: p.levels[3],
            skulled: p.getVar(78) > 0, inventory: items(InvType.INV), equipment: items(InvType.WORN),
            bank: items(InvType.getId('bank')), ...data });
        if (waiting) {
            if (p.levels[3] === 0) return;
            if (p.level !== 0 || Math.max(Math.abs(p.x - 3221), Math.abs(p.z - 3218)) > 2 || p.getVar(78) > 0)
                throw new Error('Expected an unskulled Lumbridge respawn.');
            snapshot('respawn');
            waiting = false;
            life++;
            return;
        }
        const index = Number(readFileSync(marker, 'utf8'));
        const npc = World.getNpc(index);
        const attacking = fault === 'bird-death';
        if (!npc?.isActive || npc.type !== (attacking ? 139 : 658) || npc.level !== 0 || p.level !== 0 ||
            Math.max(Math.abs(p.x - npc.x), Math.abs(p.z - npc.z)) > 16 || !p.levels[3] ||
            p.getVar(78) > 0 || p.getVar(VarPlayerType.getId('prayer8')) > 0 ||
            p.getInventory(InvType.WORN).items[9]?.id !== 1580 || p.invTotal(InvType.INV, 1583) !== Number(!attacking))
            throw new Error('Unexpected feather death approach or target.');
        const target = { npcId: npc.type, index, npcX: npc.x, npcZ: npc.z };
        if (life > Number(deaths)) {
            snapshot('return', target);
            clearInterval(watch);
            return;
        }
        const death = ScriptProvider.getByName('[debugproc,death]');
        if (!death) throw new Error('Missing native death procedure.');
        if (skull === '1') p.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
        snapshot('death', target);
        p.executeScript(ScriptRunner.init(death, p), false, true);
        if (p.levels[3] !== 0) throw new Error('Expected native HP loss.');
        snapshot('zero-hp');
        waiting = true;
    }, 15);
    watch.unref();
}
export {};

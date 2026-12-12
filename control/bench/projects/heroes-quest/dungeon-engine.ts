// Disposable local worlds only. Observe the native NPC credit and the exact
// private key through pickup or expiry. Never create an item or award credit.
const { HEROES_EEL_ACTOR: actor, HEROES_EEL_DIR: dir, HEROES_EEL_FAULT: fault,
    HEROES_EEL_STOP: stop,
    LOGIN_SERVER, NODE_PROFILE, COMBAT_AUDIT_MESSAGES } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || COMBAT_AUDIT_MESSAGES !== '1' || !['eel-entry', 'eel-jail', 'eel-key'].includes(stop ?? ''))
    throw new Error('Expected an isolated Heroes’ key fixture.');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { EntityLifeCycle } = await import(src + '/engine/entity/EntityLifeCycle');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { ScriptOpcode: op } = await import(src + '/engine/script/ScriptOpcode');
type Tile = {x: number; z: number; level: number};
type Jailer = Tile & {type: number; nid: number; isActive: boolean};
type Obj = Tile & {type: number; count: number; receiver64: bigint; isActive: boolean; isValid(hash: bigint): boolean;
    lifecycle: number; lifecycleTick: number};
type Player = Tile & {username: string; hash64: bigint; getVar(id: number): number; invTotal(inv: number, id: number): number};
type Context = {
    _activePlayer: Player | null; _activeNpc: Jailer | null; _activeObj: Obj | null;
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
    console.log('[heroes-jailer] ' + JSON.stringify({ event, tick: World.currentTick,
        stage: p.getVar(188), qp: p.getVar(101), held: p.invTotal(InvType.INV, 1591),
        worn: p.invTotal(InvType.WORN, 1540), stored: p.invTotal(InvType.getId('bank'), 1591), ...data }));
}
const tile = ({ x, z, level }: Tile) => ({ x, z, level });
const jailer = (n: Jailer) => ({ npcId: n.type, index: n.nid, ...tile(n) });
const key = (o: Obj) => ({ itemId: o.type, count: o.count, ...tile(o) });
const handlers = ScriptRunner.HANDLERS;
const credit = handlers[op.NPC_FINDHERO], add = handlers[op.OBJ_ADD], take = handlers[op.OBJ_TAKEITEM];
let credited: Context | undefined, attempt = 0;
const drops = new Map<Obj, number>();
handlers[op.NPC_FINDHERO] = (s: Context) => {
    const result = credit(s);
    const npc = s._activeNpc, p = s._activePlayer;
    if (s.script.name === '[ai_queue3,jailer]' && npc?.type === 201 && s.intStack[s.isp - 1] === 1 && p) {
        if (credited) throw new Error('Previous Jailer credit had no key.');
        credited = s;
        trace('credit', p, { ...jailer(npc), attempt: ++attempt });
    }
    return result;
};
handlers[op.OBJ_ADD] = (s: Context) => {
    const result = add(s);
    const obj = s._activeObj, p = s._activePlayer;
    // The ordinary death drop precedes the Heroes' Quest key.
    if (s !== credited || obj?.type !== 1591) return result;
    if (!p || !obj.isActive || obj.count !== 1 || obj.receiver64 !== p.hash64)
        throw new Error('Expected a single private Jailer drop.');
    trace('drop', p, { ...key(obj), attempt });
    drops.set(obj, attempt);
    credited = undefined;
    return result;
};
handlers[op.OBJ_TAKEITEM] = (s: Context) => {
    const obj = s._activeObj, p = s._activePlayer;
    if (fault === 'key-spawn' && obj?.type === 1590 && p) {
        check(p);
        if (obj.lifecycle !== EntityLifeCycle.RESPAWN || obj.receiver64 !== -1n || !obj.isValid(p.hash64) ||
            obj.count !== 1 || obj.level || obj.x !== 2900 || obj.z !== 9766)
            throw new Error('Expected the public map spawn at 2900,9766.');
        const before = p.invTotal(InvType.INV, 1590);
        const result = take(s);
        trace('dusty-spawn', p, { ...key(obj), before, after: p.invTotal(InvType.INV, 1590),
            bank: p.invTotal(InvType.getId('bank'), 1590), active: obj.isActive, respawn: obj.lifecycleTick });
        return result;
    }
    if (obj?.type !== 1591 || !p) return take(s);
    const n = drops.get(obj);
    if (!n || p !== owner || !obj.isActive || !obj.isValid(p.hash64) || p.invTotal(InvType.WORN, 1540) !== 1)
        throw new Error('Attempted to collect an uncredited key or missing shield.');
    const before = p.invTotal(InvType.INV, 1591);
    const result = take(s);
    trace('pickup', p, { ...key(obj), attempt: n, before, after: p.invTotal(InvType.INV, 1591), active: obj.isActive });
    if (!obj.isActive) drops.delete(obj);
    return result;
};

if (fault === 'jail-expiry') {
    const watch = setInterval(() => {
        for (const [obj, n] of drops) {
            if (obj.isActive) continue;
            trace('expired', World.getPlayerByUsername(actor), { ...key(obj), attempt: n, active: false });
            drops.delete(obj);
        }
    }, 15);
    watch.unref();
}
export {};

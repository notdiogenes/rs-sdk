// Select two native drop branches for the named disposable player's credited kills.
// No inventory, combat, damage, death, loot creation or pickup actions are simulated.
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_DWARF: actor } = process.env;
if (!actor || !/^sp[a-f0-9]{9}$/.test(actor) || !/^sp[a-f0-9]{16}$/.test(profile ?? '') ||
    login !== 'false') throw Error('Expected an isolated Falador supply case');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { ScriptOpcode } = await import(src + '/engine/script/ScriptOpcode');
const log = (event: string, fields: object) =>
    console.log('FALADOR_DWARF ' + JSON.stringify({ event, tick: World.currentTick, ...fields }));

// Leave the stock row present with zero quantity until the second credited roll.
let restore: (() => void) | undefined;
const ready = setInterval(() => {
    if (!World.getPlayerByUsername(actor)) return;
    clearInterval(ready);
    const type = InvType.getByName('axeshop');
    const slot = type?.stockobj?.indexOf(1265) ?? -1;
    if (slot !== 0 || !type.stockrate) throw Error('Unexpected Bob shop definition');
    const shop = World.getInventory(type.id);
    const rate = type.stockrate[slot];
    type.stockrate[slot] = 0;
    shop.set(slot, { id: 1265, count: 0 });
    log('depleted', { slot, id: 1265, count: 0 });
    restore = () => {
        type.stockrate[slot] = rate;
        log('restock-enabled', { slot, rate });
    };
}, 15);
ready.unref();

// dwarf.rs2 runs npc_death and npc_findhero before this specific random(128).
const random = ScriptRunner.HANDLERS[ScriptOpcode.RANDOM];
const rolls = [120, 0];
ScriptRunner.HANDLERS[ScriptOpcode.RANDOM] = (state: {
    script: { name: string }; _activePlayer: { username: string } | null;
    _activeNpc: { type: number; x: number; z: number; level: number } | null;
    intStack: number[]; isp: number; popInt(): number; pushInt(value: number): void;
}) => {
    const npc = state._activeNpc;
    const match = rolls.length > 0 && state.script.name === '[label,dwarf_drop_table]' &&
        state._activePlayer?.username === actor && state.intStack[state.isp - 1] === 128;
    random(state);
    if (!match || !npc || ![118, 120, 121].includes(npc.type)) return;
    const original = state.popInt();
    const roll = rolls.shift()!;
    state.pushInt(roll);
    log('roll', { npc: npc.type, tile: [npc.x, npc.z, npc.level], original, roll });
    if (!rolls.length) restore?.();
};

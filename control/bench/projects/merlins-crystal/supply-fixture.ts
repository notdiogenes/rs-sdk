// Disposable LocalGame engine only. Pick a native drop branch or exhaust real shop stock.
const { MERLIN_SUPPLY_ACTOR: actor, MERLIN_SUPPLY_FAULT: fixture,
    NODE_PROFILE: profile, LOGIN_SERVER: login } = process.env;
if (!actor || !/^supply[0-9a-f]{6}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !fixture) throw new Error('Expected a disposable supply test profile.');

const engine = '../../../../server/engine/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');
const options = JSON.parse(fixture) as {
    stock: { shop: string; id: number; count: number | null }[];
    drop?: string;
};
function trace(event: string, details: object) {
    console.log('MERLIN_SUPPLY ' + JSON.stringify({ event, tick: World.currentTick, ...details }));
}

let attached: unknown;
let initialized = false;
const observe = setInterval(() => {
    const player = World.getPlayerByUsername(actor);
    if (!player || player === attached) return;
    attached = player;
    trace('login', { stage: player.getVar(14), components: player.getVar(15) });
    if (initialized) return;
    initialized = true;
    for (const { shop, id, count } of options.stock) {
        const type = InvType.getByName(shop);
        const slot = type?.stockobj?.indexOf(id) ?? -1;
        if (slot < 0 || !type.stockrate) throw new Error('Missing stock slot for ' + id);
        type.stockrate[slot] = 0;
        World.getInventory(type.id).set(slot, count === null ? null : { id, count });
        trace('stock', { shop, id, count, slot });
    }
}, 15);
observe.unref();

if (options.drop) {
    // Target only the configured 128-way loot branch for this player's credited kill.
    const rolls = new Map<string, [string, number]>([
        ['barbarian', ['[ai_queue3,_barbarian]', 10]],
        ['black-knight', ['[label,black_knight_drops]', 6]],
    ]);
    const choice = rolls.get(options.drop);
    if (!choice) throw new Error('Invalid isolated loot selection');
    const [script, roll] = choice;
    const { default: ScriptRunner } = await import(engine + '/engine/script/ScriptRunner');
    const { ScriptOpcode } = await import(engine + '/engine/script/ScriptOpcode');
    const random = ScriptRunner.HANDLERS[ScriptOpcode.RANDOM];
    ScriptRunner.HANDLERS[ScriptOpcode.RANDOM] = (state: {
        script: { name: string }; _activePlayer: { username: string } | null;
        intStack: number[]; isp: number; popInt(): number; pushInt(value: number): void;
    }) => {
        const match = state.script.name === script && state._activePlayer?.username === actor &&
            state.intStack[state.isp - 1] === 128;
        random(state);
        if (!match) return;
        const original = state.popInt();
        state.pushInt(roll);
        trace('roll', { script, original, roll });
    };
}

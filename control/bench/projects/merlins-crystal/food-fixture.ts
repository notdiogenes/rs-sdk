// Engine preload for a single disposable LocalGame. Never grant the player a meal.
const { MERLIN_FOOD_ACTOR: actor, MERLIN_FOOD_FIXTURE: fixture,
    NODE_PROFILE: profile, LOGIN_SERVER: login } = process.env;
if (!actor || !/^food[0-9a-f]{6}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !fixture) throw new Error('Expected an isolated food test profile.');

const engine = '../../../../server/engine/src';
const { default: World } = await import(`${engine}/engine/World`);
const { default: InvType } = await import(`${engine}/cache/config/InvType`);
const { default: VarPlayerType } = await import(`${engine}/cache/config/VarPlayerType`);
const { default: ScriptRunner } = await import(`${engine}/engine/script/ScriptRunner`);
const { default: ScriptProvider } = await import(`${engine}/engine/script/ScriptProvider`);
const { ScriptOpcode } = await import(`${engine}/engine/script/ScriptOpcode`);
const { existsSync } = await import('node:fs');
const options = JSON.parse(fixture) as {
    stock?: { shop: string; id: number; count: number | null }[];
    burn?: boolean;
    death?: string;
    release?: string;
};
function trace(event: string, details: object) {
    console.log('MERLIN_FOOD ' + JSON.stringify({ event, tick: World.currentTick, ...details }));
}

function stock(shop: string, id: number, count: number | null) {
    const type = InvType.getByName(shop);
    const slot = type?.stockobj?.indexOf(id) ?? -1;
    if (slot < 0 || !type.stockrate) throw new Error(`Missing stock slot in ${shop} for ${id}`);
    // Freeze this single row's automatic restock. Keep native pricing and purchase handling.
    type.stockrate[slot] = 0;
    World.getInventory(type.id).set(slot, count === null ? null : { id, count });
    trace('stock', { shop, id, count, slot });
}

let attached: unknown;
let initialized = false;
let deaths = 0;
const observe = setInterval(() => {
    const player = World.getPlayerByUsername(actor);
    if (!player || World.getTotalPlayers() !== 1) return;
    if (player !== attached) {
        attached = player;
        trace('login', { stage: player.getVar(14) });
    }
    if (!initialized) {
        for (const row of options.stock ?? []) stock(row.shop, row.id, row.count);
        initialized = true;
    }
    if (options.release && existsSync(options.release)) {
        stock('bakery', 1891, 1);
        options.release = undefined;
    }
    if (options.death && existsSync(options.death + (deaths + 1))) {
        const death = ScriptProvider.getByName('[debugproc,death]');
        if (!death || player.getVar(14) !== 0) throw new Error('Expected a stage 0 preparation death.');
        player.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
        trace('death', { attempt: ++deaths, stage: player.getVar(14) });
        player.executeScript(ScriptRunner.init(death, player), false, true);
    }
}, 15);
observe.unref();

if (options.burn) {
    // Only the first beef roll. Let the game consume it and produce burnt meat.
    const random = ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM];
    ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM] = (state: {
        _activePlayer: { username: string } | null; intStack: number[]; isp: number;
        popInt(): number; pushInt(value: number): void;
    }) => {
        const match = state._activePlayer?.username === actor && state.intStack[state.isp - 3] === 7 &&
            state.intStack[state.isp - 2] === 128 && state.intStack[state.isp - 1] === 512;
        random(state);
        if (!match) return;
        ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM] = random;
        const original = state.popInt();
        state.pushInt(0);
        trace('burn', { original });
    };
}

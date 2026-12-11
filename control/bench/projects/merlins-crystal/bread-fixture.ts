// Bun --preload for the disposable LocalGame engine only. The controller runs normally.
const { MERLIN_BREAD_PLAYER: actor, MERLIN_BREAD_WYDIN: wydin, MERLIN_BREAD_BAKER: baker,
    MERLIN_BREAD_DROP: drop, NODE_PROFILE: profile, LOGIN_SERVER: login } = process.env;
if (!actor || !/^sp[0-9a-f]{16}$/.test(profile ?? '') || login !== 'false') {
    throw new Error('Bread fixtures require an isolated LocalGame profile and MERLIN_BREAD_PLAYER.');
}

// Resolve inside the engine package so its private module aliases stay outside the SDK build.
const engine = '../../../../server/engine/src';
const { default: World } = await import(`${engine}/engine/World`);

if (wydin || baker) {
    if (wydin && !['one', 'empty'].includes(wydin) || baker && !['empty', 'missing'].includes(baker)) {
        throw new Error('Expected Wydin one/empty and Baker empty/missing.');
    }
    const { default: InvType } = await import(`${engine}/cache/config/InvType`);
    const { default: ObjType } = await import(`${engine}/cache/config/ObjType`);
    const ready = setInterval(() => {
        if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
        clearInterval(ready);
        const bread = ObjType.getId('bread');
        for (const [shop, stock] of [['wydinstore', wydin], ['bakery', baker]] as const) {
            if (!stock) continue;
            const type = InvType.getByName(shop);
            const slot = type?.stockobj?.indexOf(bread) ?? -1;
            if (slot < 0 || !type.stockrate) throw new Error(`Missing bread stock in ${shop}`);
            // Disable the engine's tick % stockrate === 0 adjustment for just this slot.
            // Preserve stockcount for native pricing and let actual purchases consume the loaf.
            type.stockrate[slot] = 0;
            const inventory = World.getInventory(type.id);
            if (shop === 'wydinstore' && process.env.MERLIN_BREAD_RESTOCK) {
                const file = process.env.MERLIN_BREAD_RESTOCK;
                const release = setInterval(() => {
                    if (!Bun.file(file).size) return;
                    clearInterval(release);
                    inventory.set(slot, { id: bread, count: 1 });
                    console.log('MERLIN_BREAD_RESTOCK', JSON.stringify({ shop, stock: 1, tick: World.currentTick }));
                }, 15);
                release.unref();
            }
            inventory.set(slot, stock === 'missing' ? null : { id: bread, count: stock === 'one' ? 1 : 0 });
            console.log('MERLIN_BREAD_SHOP', JSON.stringify({ actor, shop, stock, slot, tick: World.currentTick }));
        }
    }, 15);
    ready.unref();
}

if (drop) {
    // Each entry selects one existing branch of the NPC's drop table after npc_findhero.
    const rolls = new Map<string, [string, number, number]>([
        ['imp', ['[ai_queue3,imp]', 128, 58]],
        ['imp-dough', ['[ai_queue3,imp]', 128, 56]],
        ['tribesman', ['[ai_queue3,tribesman]', 138, 131]],
        ['black-knight', ['[label,black_knight_drops]', 128, 104]],
    ]);
    const target = rolls.get(drop);
    if (!target) throw new Error(`Unknown MERLIN_BREAD_DROP: ${drop}`);
    const [script, bound, roll] = target;
    const { default: ScriptRunner } = await import(`${engine}/engine/script/ScriptRunner`);
    const { ScriptOpcode } = await import(`${engine}/engine/script/ScriptOpcode`);
    const random = ScriptRunner.HANDLERS[ScriptOpcode.RANDOM];
    ScriptRunner.HANDLERS[ScriptOpcode.RANDOM] = (state: {
        script: { name: string }; _activePlayer: { username: string } | null;
        intStack: number[]; isp: number; popInt(): number; pushInt(value: number): void;
    }) => {
        const match = state.script.name === script && state._activePlayer?.username === actor &&
            state.intStack[state.isp - 1] === bound;
        random(state);
        if (!match) return;
        const original = state.popInt();
        state.pushInt(roll);
        console.log('MERLIN_BREAD_ROLL', JSON.stringify({ actor, drop, script, bound, original, roll, tick: World.currentTick }));
    };
}

if (process.env.MERLIN_BREAD_DEATH) {
    const file = process.env.MERLIN_BREAD_DEATH;
    const fs = await import('node:fs');
    const { default: ScriptProvider } = await import(`${engine}/engine/script/ScriptProvider`);
    const { default: ScriptRunner } = await import(`${engine}/engine/script/ScriptRunner`);
    const { default: VarPlayerType } = await import(`${engine}/cache/config/VarPlayerType`);
    const trigger = setInterval(() => {
        if (!fs.existsSync(file)) return;
        clearInterval(trigger);
        const player = World.getPlayerByUsername(actor);
        const death = ScriptProvider.getByName('[debugproc,death]');
        if (!player || !death || World.getTotalPlayers() !== 1 || player.getVar(14) !== 5) {
            throw new Error('Expected a single stage 5 test player.');
        }
        player.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
        console.log('MERLIN_BREAD_DEATH', JSON.stringify({ tick: World.currentTick, stage: player.getVar(14) }));
        player.executeScript(ScriptRunner.init(death, player), false, true);
    }, 15);
    trigger.unref();
}

if (process.env.MERLIN_BREAD_BURN) {
    // Force the first bread check only. The engine consumes the dough and makes burnt bread.
    const { default: ScriptRunner } = await import(`${engine}/engine/script/ScriptRunner`);
    const { ScriptOpcode } = await import(`${engine}/engine/script/ScriptOpcode`);
    const random = ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM];
    ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM] = (state: {
        script: { name: string }; _activePlayer: { username: string } | null;
        intStack: number[]; isp: number; popInt(): number; pushInt(value: number): void;
    }) => {
        const match = state._activePlayer?.username === actor && state.intStack[state.isp - 3] === 7 &&
            state.intStack[state.isp - 2] === 118 && state.intStack[state.isp - 1] === 492;
        random(state);
        if (!match) return;
        ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM] = random;
        const original = state.popInt();
        state.pushInt(0);
        console.log('MERLIN_BREAD_BURN', JSON.stringify({ actor, script: state.script.name, original, tick: World.currentTick }));
    };
}

// A failed Fletching roll consumes ten feathers but leaves the same tip.
export async function fletchPrototypeDart(
    before: () => { feathers: number; tip: boolean; dart: boolean },
    restock: () => Promise<void>,
    attempt: () => Promise<void>,
    onLoss?: (feathersLeft: number, feathersBefore: number) => void,
) {
    for (;;) {
        let start = before();
        if (start.dart) return;
        if (!start.tip) throw new Error('A dart tip and ten feathers are required.');
        if (start.feathers < 10) {
            await restock();
            start = before();
            if (start.dart) return;
        }
        if (!start.tip || start.feathers < 10) throw new Error('A dart tip and ten feathers are required.');
        await attempt();
        const result = before();
        if (result.dart) return;
        if (!result.tip || start.feathers - result.feathers !== 10)
            throw new Error('Unconfirmed prototype dart attempt.');
        onLoss?.(result.feathers, start.feathers);
    }
}

// A missed dialogue does not spend a bar or count as a Smithing roll.
export function recordAnvilAttempt(before: number, after: number, misses: number) {
    if (before - after === 1) return 0;
    if (before !== after) throw new Error('Unexpected bronze bar change at the experimental anvil.');
    if (misses >= 2) throw new Error('Three consecutive anvil interactions did not consume a bar.');
    return misses + 1;
}

// The experimental anvil removes one bar per roll. A lost bar is recoverable
// while the character still holds the plans and can replenish the materials.
export async function forgePrototypeDartTip(
    read: () => { bars: number; hammer: boolean; plans: boolean; tip: boolean },
    prepare: () => Promise<void>,
    attempt: () => Promise<void>,
    onRetry: (state: { rolls: number; misses: number; barsBefore: number; barsLeft: number }) => void,
) {
    let misses = 0, rolls = 0;
    while (!read().tip) {
        await prepare();
        const start = read();
        if (start.tip) return;
        if (!start.plans || !start.hammer || start.bars < 1) {
            throw new Error('The experimental anvil requires technical plans, a hammer and a bronze bar.');
        }
        await attempt();
        const result = read();
        if (result.tip) return;
        if (!result.plans || !result.hammer) throw new Error('Lost plans or hammer at the experimental anvil.');
        misses = recordAnvilAttempt(start.bars, result.bars, misses);
        if (!misses) rolls++;
        onRetry({ rolls, misses, barsBefore: start.bars, barsLeft: result.bars });
    }
}

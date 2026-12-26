// A failed Fletching roll consumes ten feathers but leaves the same tip.
export async function fletchPrototypeDart(
    before: () => { feathers: number; tip: boolean; dart: boolean },
    restock: () => Promise<void>,
    attempt: () => Promise<void>,
) {
    for (let n = 0; n < 12; n++) {
        if (before().dart) return;
        if (before().feathers < 10) await restock();
        const start = before();
        if (!start.tip || start.feathers < 10) throw new Error('A dart tip and ten feathers are required.');
        await attempt();
        const result = before();
        if (result.dart) return;
        if (!result.tip || start.feathers - result.feathers !== 10)
            throw new Error('Unconfirmed prototype dart attempt.');
    }
    throw new Error('Twelve prototype dart rolls consumed feathers without producing a dart.');
}

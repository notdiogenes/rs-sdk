import { miningResources } from './mining-resources';

export const bronzeBar = 2349;
export const bronzeOres = [miningResources.copper.items[0], miningResources.tin.items[0]] as const;
export type BronzeMode = 'stock' | 'deficit' | 'training';

/** A stock request can withdraw bars. A deficit already credits every stored
 * bar. Training must actually smelt the pairs, regardless of existing bars. */
export function planBronzeLoad(target: number, mode: BronzeMode, carried: (id: number) => number,
    banked: (id: number) => number, slots: number, needsTool: boolean) {
    const left = Math.max(0, target - carried(bronzeBar));
    const bars = mode === 'stock' ? Math.min(left, banked(bronzeBar), slots) : 0;
    const a = carried(bronzeOres[0]), b = carried(bronzeOres[1]);
    const capacity = (room: number) => Math.min(left - bars, a + room, b + room, Math.floor((room + a + b) / 2));
    const available = slots - bars;
    const mine = bronzeOres.some(id => carried(id) + banked(id) < capacity(available));
    const takeTool = needsTool && mine && available > 0;
    const pairs = capacity(available - Number(takeTool));
    const ores = bronzeOres.map(itemId => ({
        itemId, quantity: pairs, location: 'inventory' as const,
        withdraw: Math.min(banked(itemId), Math.max(0, pairs - carried(itemId))),
        missing: Math.max(0, pairs - carried(itemId) - banked(itemId)),
    }));
    return { bars, pairs, takeTool, ores };
}

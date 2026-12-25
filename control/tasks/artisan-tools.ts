import type { ItemSupplySource } from './supply-sources';
import { buyQuestSupply, groundItem, walk, type QuestContext } from './quests/shared';

const shearsName = 'Shears';
const generalStore = /^shop (?:keeper|assistant)$/i;

export function artisanShearsSources(ctx: QuestContext, {
    maxPrice, beforeShop, approach = () => walk(ctx, 3211, 3246),
}: {
    maxPrice: number;
    beforeShop?: () => Promise<void>;
    approach?: () => Promise<void>;
}): { ground: ItemSupplySource; shop: ItemSupplySource } {
    return {
        ground: { id: 'shears-spawn', acquire: () => groundItem(ctx, /^shears$/i, 3152, 3306) },
        shop: {
            id: 'lumbridge-general-store', acquire: async () => {
                await beforeShop?.();
                await approach();
                await buyQuestSupply(ctx, generalStore, shearsName, maxPrice);
            },
        },
    };
}

export async function pickUpArtisanKnife(ctx: QuestContext, lumbridge = false) {
    const [x, z]: [number, number] = lumbridge ? [3224, 3202] : [2700, 3407];
    await groundItem(ctx, /^knife$/i, x, z);
}

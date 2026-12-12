import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { onKaramja } from './bread-merchants';
import type { FoodSource } from './food';
import { buyShopSupply, type ShopSupply } from './shop-supply';
import { continueDialog, readQuest, talk, travel, type QuestContext } from './quests/shared';

type Vendor = {
    key: string;
    npcId: number;
    npc: RegExp;
    tile: readonly [number, number];
    level?: number;
    quest?: number;
    fishing?: number;
    raw?: readonly number[];
    meals?: readonly number[];
};
export type LocalFoodShop = Vendor & ShopSupply;

// Map spawns and owned_shop inventories. Except for Rufus and Bolkoy, these
// stock rows start at zero. Never travel across the world on spec for them.
const fish = [331, 335, 359, 371, 377, 383];
const vendors: Vendor[] = [
    { key: 'canifis', npcId: 1038, npc: /^Rufus$/i, tile: [3507, 3496], quest: 8115,
        raw: [2132, 2138, 2134, 2136, 331, 335, 383] },
    { key: 'catherby', npcId: 576, npc: /^Harry$/i, tile: [2835, 3445], raw: [359, 371, 377, 383] },
    { key: 'guild', npcId: 592, npc: /^Roachey$/i, tile: [2596, 3400], fishing: 68,
        raw: [359, 371, 377], meals: [361, 379, 373] },
    { key: 'shilo', npcId: 517, npc: /^Fernahei$/i, tile: [2870, 2972], quest: 7376, raw: [331, 335] },
    { key: 'rellekka', npcId: 1315, npc: /^Fish monger$/i, tile: [2646, 3675], quest: 10115, raw: fish },
    { key: 'misc', npcId: 1393, npc: /^Fishmonger$/i, tile: [2518, 3866], raw: fish },
    { key: 'etc', npcId: 1369, npc: /^Fishmonger$/i, tile: [2605, 3876], raw: fish },
    { key: 'gnomeshop', npcId: 471, npc: /^Bolkoy$/i, tile: [2527, 3161], level: 1, meals: [2142] },
];

function shops(kind: 'raw' | 'meals'): LocalFoodShop[] {
    return vendors.flatMap(vendor => (vendor[kind] ?? []).map(itemId => ({
        ...vendor, id: vendor.key + '-' + itemId, itemId,
    })));
}

export const rawFoodShops = shops('raw');
export const cookedFoodShops = shops('meals');

// After paying Fernahei retain enough for the cart to Brimhaven (10..200)
// and the ship to Ardougne (30). The cart costs 5% of the remaining purse.
function reserve(shop: LocalFoodShop) {
    return shop.key === 'shilo' ? 40 : 0;
}

export function localFoodBlocker(ctx: QuestContext, shop: LocalFoodShop) {
    const state = ctx.sdk.getState(), player = state?.player;
    if (!state?.inGame || !player || player.isDead || player.hp <= 0 || player.combat?.inCombat ||
        player.level !== (shop.level ?? 0)) return 'Unavailable trading location';
    if (shop.quest && readQuest(ctx, shop.quest) !== 'complete') return 'Shop access unavailable';
    if (shop.fishing && (ctx.sdk.getSkill('Fishing')?.level ?? 0) < shop.fishing) return 'Requires Fishing 68';
    if (shop.key === 'shilo' && !onKaramja(ctx)) return 'Requires access on Karamja';
    if (countItems(state.inventory, 995) <= reserve(shop)) return 'No available coins for trade';
    const vendor = state.nearbyNpcs?.find(n => n.id === shop.npcId && n.reachable !== false &&
        n.hp !== 0 && !n.inCombat && shop.npc.test(n.name) && n.optionsWithIndex.some(op => /^trade$/i.test(op.text)));
    if (!vendor) return 'No eligible local merchant';
}

export async function buyLocalFood(ctx: QuestContext, shop: LocalFoodShop, deficit: () => number) {
    const reason = localFoodBlocker(ctx, shop);
    if (reason) throw new Error(reason);
    const budget = countItems(ctx.sdk.getInventory(), 995) - reserve(shop);
    const receipt = await buyShopSupply(ctx, shop, deficit, { auditFamily: 'food', budget });
    if (receipt.acquired !== receipt.requested || receipt.acquired !== receipt.quantity ||
        receipt.acquired > 0 && (receipt.coinsSpent < 1 || receipt.acquired === 1 && receipt.coinsSpent !== receipt.price))
        throw new Error('Unconfirmed local meal purchase from ' + shop.id);
}

export function localMealSources(ctx: QuestContext, deficit: () => number): FoodSource[] {
    return cookedFoodShops.map(shop => ({
        id: shop.id, blocked: () => localFoodBlocker(ctx, shop), work: () => buyLocalFood(ctx, shop, deficit),
    }));
}

/** Return with the actual purchased fish before looking for a mainland range. */
export async function leaveFishMarket(ctx: QuestContext, shop: Pick<LocalFoodShop, 'id' | 'itemId' | 'key'>) {
    if (shop.key !== 'misc' && shop.key !== 'etc') return;
    const { sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.lifeId !== life || state.player.isDead || state.player.hp <= 0 ||
            sdk.getStateAge() > 10_000 || !countItems(state.inventory, shop.itemId)) throw new Error('Lost fish or player state');
        return state;
    }
    const before = auditFrame(current());
    await travel(ctx, 2581, 3846, 2);
    current();
    if (sdk.findNearbyNpc(/^Sailor$/i)?.id !== 1385) throw new Error('Missing Miscellania sailor');
    await talk(ctx, /^Sailor$/i, [/^Let's go!$/i]);
    const arrived = () => {
        const player = current().player!;
        return player.level === 0 && player.worldX === 2629 && player.worldZ === 3692;
    };
    if (!arrived()) await sdk.waitForCondition(arrived, 10_000);
    await sdk.waitForTicks(7);
    current();
    await continueDialog(ctx);
    if (!arrived()) throw new Error('Rellekka landing not confirmed');
    auditEvent('check', 'food-longship-return', { source: shop.id, itemId: shop.itemId, before, after: auditFrame(current()) });
}

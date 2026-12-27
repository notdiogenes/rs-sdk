import { countItems } from '../../sdk/action-quantity';
import { enterGnomeStronghold, leaveGnomeStronghold } from './gnome-stronghold';
import { buyShopSupply, type PurchaseFunding, type ShopSupply } from './shop-supply';
import { ensureCoins } from './coin-supply';
import { crossAt, hasItem, leaveTenzingHut, openTenzingHut, position, travel } from './quests/burthorpe-quest';
import { changeFloor, continueDialog, prepareQuestStep, talk, type QuestContext } from './quests/shared';
import { resolveItemSupply } from './supply-sources';

const boots = 3105;
const tenzingPrice = 12;

/** Batch these with the rest of the departure kit. The final funding
 * decision belongs to the provider, after other purchases are complete. */
export const climbingBootsWithdrawal = [
    { name: 'Climbing boots', id: boots, count: 1 },
    { name: 'Coins', id: 995, count: tenzingPrice },
] as const;
export type BootsOptions = {
    funding?: PurchaseFunding;
    keep?: RegExp;
    /** Only consult the bank and Tenzing at a safe surface checkpoint. */
    carriedOnly?: boolean;
    bankChecked?: boolean;
};

export async function ensureClimbingBoots(ctx: QuestContext, options: BootsOptions = {}) {
    const { sdk, bot } = ctx;
    const equipped = () => sdk.getEquipment().some(item => item.id === boots && item.slot === 10);
    if (equipped()) return;
    const bank = { bank: 'nearest' as const, keep: options.keep, slots: 1 };
    const supply = await resolveItemSupply(ctx, {
        name: 'Climbing boots', itemId: boots, count: () => Number(hasItem(ctx, boots)),
        sources: options.carriedOnly ? [] : [
            { id: 'bank', unavailable: () => options.bankChecked ? 'Already checked at departure' : undefined,
                acquire: () => prepareQuestStep(ctx, { ...bank, withdraw: [{ id: boots, name: 'Climbing boots', count: 1 }] }) },
            { id: 'tenzing', async acquire() {
                const target = tenzingPrice + Math.max(0, options.funding?.reserveCoins ?? 0);
                const balance = () => countItems(sdk.getInventory(), 995);
                if (balance() < target) {
                    if (options.funding) await options.funding.fund(target);
                    else await ensureCoins(ctx, target, bank, [], { protectFood: true, reserveBread: true });
                }
                if (balance() < target) throw new Error('Climbing boots funding unconfirmed before visiting Tenzing.');
                await openTenzingHut(ctx);
                const shopMenu = /^can i buy some climbing boots/i;
                await talk(ctx, /^tenzing$/i, [], 35, shopMenu);
                const selected = await sdk.clickDialogByText(shopMenu);
                if (!selected.success) throw new Error(selected.message);
                await continueDialog(ctx, [/ok, sounds good/i, /^nothing, thanks/i], 35);
                await leaveTenzingHut(ctx);
            } },
        ],
    });
    const item = sdk.getInventory().find(entry => entry.id === boots);
    if (!item || supply.shortage) throw new Error('Missing climbing boots: ' + supply.blocker);
    const result = await bot.equipItem(item);
    if (!result.success || !equipped()) throw new Error('Climbing boots not equipped: ' + result.message);
}

function inGrandTreeTrunk(ctx: QuestContext) {
    const p = position(ctx);
    return !!p && p.level === 0 && p.worldX >= 2463 && p.worldX <= 2468 && p.worldZ >= 3493 && p.worldZ <= 3498;
}

function upstairsAtGrandTree(ctx: QuestContext) {
    const p = position(ctx);
    return !!p && p.level === 1 && p.worldX >= 2460 && p.worldX <= 2490 && p.worldZ >= 3477 && p.worldZ <= 3508;
}

export async function leaveGrandTree(ctx: QuestContext) {
    if (upstairsAtGrandTree(ctx)) {
        await travel(ctx, [2466, 3495], 2);
        await changeFloor(ctx, 'down', 2466, 3495, 0);
    }
    if (inGrandTreeTrunk(ctx)) {
        await crossAt(ctx, [2465, 3493], [2464, 3492], [1967, 1969], () => !inGrandTreeTrunk(ctx));
    }
}

async function reachBar(ctx: QuestContext) {
    if (upstairsAtGrandTree(ctx)) return;
    await enterGnomeStronghold(ctx);
    await crossAt(ctx, [2465, 3491], [2464, 3492], [1967, 1969], () => inGrandTreeTrunk(ctx));
    await travel(ctx, [2466, 3495], 2);
    await changeFloor(ctx, 'up', 2466, 3495, 0);
}

const drinks = {
    1905: { name: 'Asgarnian ale', id: 'tostig', tile: [2908, 3539], npc: /^tostig$/i, level: 0, baseStock: 12, max: 10 },
    2028: { name: 'Premade Blurberry Special', id: 'blurberry-bar', tile: [2482, 3488], npc: /^barman$/i, level: 1, baseStock: 10, max: 50 },
} as const;
export type DrinkId = keyof typeof drinks;
export type DrinkOptions = {
    keep?: RegExp;
    reserveCoins?: number;
    bankChecked?: boolean;
    funding?: PurchaseFunding;
};

/** Buy a single drink, retaining any parent wager. If a quote requires more
 * coins, leave the upstairs shop before funding and return for a fresh quote. */
export async function ensureBurthorpeDrink(ctx: QuestContext, itemId: DrinkId, options: DrinkOptions = {}) {
    const { sdk, bot } = ctx;
    const drink = drinks[itemId];
    const held = () => Number(hasItem(ctx, itemId));
    const bank = { bank: 'nearest' as const, slots: 1, keep: options.keep };
    const shop: ShopSupply = {
        ...drink, itemId, shopDelta: 10,
        async open() {
            const result = await bot.openShop(drink.npc);
            if (!result.success) throw new Error(result.message);
            const listed = sdk.getState()?.shop.shopItems.find(row => row.id === itemId);
            if (listed?.count === 0) {
                await sdk.waitForCondition(s => !s.shop.isOpen || s.shop.shopItems.some(row => row.id === itemId && row.count > 0),
                    75_000, { expectedTimeout: true });
            }
        },
    };
    const leave = async () => {
        if (itemId !== 2028) return;
        await leaveGrandTree(ctx);
        await leaveGnomeStronghold(ctx);
    };
    const result = await resolveItemSupply(ctx, {
        name: drink.name, itemId, count: held, sources: [
            { id: 'bank', unavailable: () => options.bankChecked ? 'Already checked at departure' : undefined,
                async acquire() {
                    await leave();
                    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: drink.name, id: itemId, count: 1 }] });
                } },
            { id: drink.id, async acquire() {
                if (itemId === 2028) await reachBar(ctx);
                await buyShopSupply(ctx, shop, () => 1 - held(), {
                    reserveCoins: Math.max(options.reserveCoins ?? 0, options.funding?.reserveCoins ?? 0),
                    maxUnitPrice: drink.max,
                    async fund(amount) {
                        await leave();
                        if (options.funding) await options.funding.fund(amount);
                        else await ensureCoins(ctx, amount, bank, [], { protectFood: true, reserveBread: true });
                        if (itemId === 2028) await reachBar(ctx);
                    },
                });
                await leave();
            } },
        ],
    });
    if (result.shortage) throw new Error(drink.name + ' unavailable: ' + result.blocker);
}

import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { questFood } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { groundItem, prepareQuestStep, questPhase, travel, type QuestContext } from './shared';

const bank = [2809, 3441] as const;
const keep = /^(?:Coins|Bread|Bucket|Insect repellent|Tinderbox|.* mace|.* longsword|.* platebody|.* platelegs|.* full helm|.* kiteshield|Lobster|Cake|Bat bones|(?:Lit )?Black candle|Excalibur)$/i;
const food = [
    { id: 379, name: 'Lobster' }, { id: 1891, name: 'Cake' },
    { id: 333, name: 'Trout' }, { id: 329, name: 'Salmon' }, { id: 361, name: 'Tuna' },
];
const ironMace = { id: 1420, name: 'Iron mace' };
const gear = [
    { id: 1430, name: 'Adamant mace' }, { id: 1424, name: 'Steel mace' }, ironMace,
    { id: 1123, name: 'Adamant platebody' }, { id: 1073, name: 'Adamant platelegs' },
    { id: 1161, name: 'Adamant full helm' }, { id: 1199, name: 'Adamant kiteshield' },
];
const maceIds = new Set(gear.slice(0, 3).map(item => item.id));
const items = [
    { id: 2309, name: 'Bread' }, { id: 1925, name: 'Bucket' },
    { id: 28, name: 'Insect repellent' }, { id: 590, name: 'Tinderbox' },
];
const minimumFood = 3;
const coinsId = 995;

const count = ({ sdk }: QuestContext, id: number) => sdk.getInventory()
    .reduce((total, item) => total + (item.id === id ? item.count : 0), 0);
const foodCount = ({ sdk }: QuestContext) => sdk.getInventory()
    .reduce((total, item) => total + (item.id !== 2309 && questFood.test(item.name) ? item.count : 0), 0);
const weapon = ({ sdk }: QuestContext) => sdk.getEquipment().some(item => item.slot === 3 && maceIds.has(item.id));

export function merlinsLoadoutReady(ctx: QuestContext) {
    return weapon(ctx) && foodCount(ctx) >= minimumFood && items.every(item => count(ctx, item.id) >= 1);
}

async function buySupplies(ctx: QuestContext, npc: RegExp, tile: readonly [number, number],
    supplies: readonly { id: number; name: string; desired: () => number }[]) {
    await travel(ctx, ...tile, 3);
    const { bot, sdk } = ctx;
    const opened = await bot.openShop(npc);
    if (!opened.success) throw new Error(opened.message);
    try {
        for (const { id, name, desired } of supplies) {
            const quantity = desired();
            if (quantity <= 0) continue;
            const stock = sdk.getState()?.shop.shopItems.find(item => item.id === id);
            if (!stock || stock.count < quantity || !Number.isFinite(stock.buyPrice)) {
                throw new Error(`Merlin's Crystal needs ${quantity} × ${name}; the shop has ${stock?.count ?? 0}.`);
            }
            const before = count(ctx, id);
            const coins = count(ctx, coinsId);
            const bought = await bot.buyFromShop(stock, quantity);
            const received = count(ctx, id) - before;
            if (received < quantity) throw new Error(bought.message);
            auditEvent('milestone', 'merlins-crystal-supply-bought', {
                shop: npc.source, id, stock: stock.count, quantity: received, coinsSpent: coins - count(ctx, coinsId),
            });
        }
    } finally {
        await bot.closeShop();
    }
}

async function prepareBankLoadout(ctx: QuestContext) {
    const { sdk } = ctx;
    const startInventory = sdk.getInventory();
    const bankOptions = { bank, keep };
    const missing = items.filter(item => !count(ctx, item.id));
    const needsFood = Math.max(0, minimumFood - foodCount(ctx));
    const carriedMace = sdk.getInventory().some(item => maceIds.has(item.id));
    await prepareQuestStep(ctx, {
        ...bankOptions,
        slots: missing.length + needsFood + Number(!carriedMace && !weapon(ctx)),
        withdraw: missing.map(item => ({ ...item, count: 1 })),
        selectWithdrawals: stock => {
            const result = missing.map(item => ({ ...item, count: 1 }));
            const existing = sdk.getEquipment();
            let slots = 28 - sdk.getInventory().length - missing.length - needsFood;
            if (!carriedMace && !weapon(ctx)) {
                const preferred = gear.slice(0, 3).find(item => stock.some(entry => entry.id === item.id && entry.count > 0));
                if (preferred) {
                    result.push({ ...preferred, count: 1 });
                    slots--;
                }
            }
            for (const item of gear.slice(3)) {
                if (slots <= 0 || count(ctx, item.id) || existing.some(entry => entry.id === item.id)) continue;
                if (stock.some(entry => entry.id === item.id && entry.count > 0)) {
                    result.push({ ...item, count: 1 });
                    slots--;
                }
            }
            let meals = needsFood;
            for (const item of food) {
                const available = stock.filter(entry => entry.id === item.id).reduce((sum, entry) => sum + entry.count, 0);
                const quantity = Math.min(meals, available);
                if (quantity > 0) result.push({ ...item, count: count(ctx, item.id) + quantity });
                meals -= quantity;
            }
            return result;
        },
        observeBank: stock => {
            const carried = sdk.getInventory();
            const observed = new Set([...startInventory, ...carried].map(item => item.id));
            auditEvent('check', 'merlins-crystal-preparation-bank', {
                freeSlots: 28 - carried.length,
                inventory: [...observed].map(id => ({ id, carried: count(ctx, id),
                    banked: stock.filter(item => item.id === id).reduce((total, item) => total + item.count, 0) })),
            });
        },
    });
}

export async function prepareMerlinsCrystal(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const dialogue = sdk.getState()?.dialog;
    if (dialogue?.isOpen || dialogue?.isWaiting) {
        await sdk.sendCloseModal();
        await sdk.waitForCondition(state => !state.dialog.isOpen && !state.dialog.isWaiting, 5_000);
    }
    if (merlinsLoadoutReady(ctx)) return;
    questPhase('merlins-crystal-preparation', "Preparing for Merlin's Crystal");
    const bankOptions = { bank, keep };
    for (let attempt = 1; ; attempt++) {
        const before = await sdk.waitForTicks(1);
        try {
            await prepareBankLoadout(ctx);
            break;
        } catch (error) {
            throwIfExecutionAborted();
            const current = await sdk.waitForTicks(1);
            if (attempt === 3 || !current.player || current.player.isDead || current.player.lifeId !== before.player?.lifeId) {
                throw error;
            }
            auditEvent('setback', 'merlins-crystal-preparation-bank-retry', {
                attempt, tick: current.tick, reason: String(error),
            });
        }
    }
    const needsMace = !weapon(ctx) && !sdk.getInventory().some(item => maceIds.has(item.id));
    const bread = () => Math.max(0, 1 - count(ctx, 2309));
    const cake = () => Math.max(0, minimumFood - foodCount(ctx));
    const tinderbox = () => Math.max(0, 1 - count(ctx, 590));
    // Allow for price changes as each shop's stock is purchased.
    const budget = 66 * Number(needsMace) + 15 * bread() + 55 * cake() + 3 * tinderbox();
    if (budget > 0) {
        const slots = items.filter(item => !count(ctx, item.id)).length + cake() + Number(needsMace) + Number(!count(ctx, coinsId));
        await ensureQuestCoins(ctx, budget, { ...bankOptions, slots }, [[2803, 3431]], { revisitSources: true });
    }
    if (needsMace) {
        await buySupplies(ctx, /^Flynn$/i, [2951, 3386], [{ ...ironMace, desired: () => 1 }]);
    }
    for (const { id } of gear) {
        const carried = sdk.getInventory().find(item => item.id === id);
        if (!carried || maceIds.has(id) && weapon(ctx)) continue;
        const equipped = await bot.equipItem(carried);
        if (!equipped.success && maceIds.has(id)) throw new Error(equipped.message);
    }

    if (!count(ctx, 28)) {
        await travel(ctx, 2806, 3451, 0);
        await groundItem(ctx, /^Insect repellent$/i, 2807, 3450);
    }
    if (tinderbox()) {
        await buySupplies(ctx, /^Arhein$/i, [2803, 3430],
            [{ id: 590, name: 'Tinderbox', desired: tinderbox }]);
    }
    if (!count(ctx, 1925)) {
        await travel(ctx, 2766, 3441, 0);
        await groundItem(ctx, /^Bucket$/i, 2766, 3441);
    }

    if (bread() || cake()) {
        await buySupplies(ctx, /^Baker$/i, [2654, 3311],
            [{ id: 2309, name: 'Bread', desired: bread }, { id: 1891, name: 'Cake', desired: cake }]);
    }
    if (!merlinsLoadoutReady(ctx)) throw new Error('Merlin’s Crystal preparation ended with an incomplete loadout.');
}

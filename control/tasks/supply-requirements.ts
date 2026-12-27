import { requireFreshSupply } from './supply-freshness';
import { explainSupply } from '../activity-explanations';
import { bronzeBar as bronze, bronzeOres, planBronzeLoad, type BronzeMode } from '../../sdk/bronze';
import type { Ore } from '../../sdk/item-requirements';
import { productionPlan } from '../../sdk/supply-planning';
import { planSteelGathering } from '../../sdk/production';
import { miningResources } from '../../sdk/mining-resources';
import { carriedMiningPickaxe, eligibleMiningPickaxes, miningPickaxes, selectMiningPickaxe } from '../../sdk/mining-tools';
export { carriedMiningPickaxe, eligibleMiningPickaxes, miningPickaxes } from '../../sdk/mining-tools';
import { resolveItemSupply } from './supply-sources';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { ensureCoins } from './coin-supply';
import { collectFlour } from './quests/flour';
import { fillQuestWater, ensureWaterContainer } from './quests/quest-world-supplies';
import { countItems } from '../../sdk/action-quantity';
import { auditEnabled, auditEvent, auditOperation } from '../../sdk/audit-trace';
import { throwIfExecutionAborted, withExecutionDeadline } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementPath, type RequirementSource } from '../requirements';
import { ensureBread, type BreadOptions } from './bread';
import { ensureFood, mealItems, type FoodOptions } from './food';
import { ensureMerlinTool, type MerlinToolOptions } from './merlin-tools';
import { ensureBurthorpeDrink, ensureClimbingBoots, type BootsOptions, type DrinkId, type DrinkOptions } from './burthorpe-supplies';
import { ensureMeleeKit, type MeleeKitOptions } from './melee-kit';
import { ensureMerlinGear, type MerlinGearOptions } from './merlin-gear';
import { ensureBatBones, type BatBonesOptions } from './merlin-bones';
import { adventure } from './adventure';
import { ironBar, ironOre, smeltIronOre, smithingXpForLevel } from './smithing-iron';
import { gatherOre } from './gather-ore';
import { journalText, lootFromNpc, openNearestQuestBank, prepareQuestStep, talk, travel, type QuestBankVisit } from './quests/shared';
import { questFood } from './quests/quest-combat';
import { trainCows } from './train-cows';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export { ensureMerlinTool, ensureMerlinGear, ensureBatBones, type MerlinToolOptions, type MerlinGearOptions, type BatBonesOptions };
export { ensureBread, type BreadOptions, ensureFood, type FoodOptions };
export { resolveItemSupply, type ItemSupplySource } from './supply-sources';
export { ensureCoins, coinSupplySourceIds, type CoinSupplyOptions } from './coin-supply';
export { collectFlour, fillQuestWater, ensureWaterContainer };

const coins = 995;
const [copper, tin] = bronzeOres;
const bronzePickaxe = 1265;
type Supply = { item: number; count: number } | 'pickaxe' | 'dwarf-readiness';
type Withdrawal = { id: number; name: string; count: number };
type Options = {
    funding?: PurchaseFunding;
    withdraw?: false | ((items: readonly Withdrawal[], slots: number, any?: boolean, visit?: QuestBankVisit) => Promise<void>);
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    /** Leave long-running acquisition under controller cancellation and live observations. */
    continuous?: boolean;
    onPickaxe?: (id: number, source: string, count: number) => void;
};
type Work = (stop: () => boolean) => Promise<void>;
type Source = RequirementSource<Supply, Work> & {
    timeout?: number;
    available?: () => boolean;
    relatedProgress?: () => number;
    retryState?: string;
};
type SourceFailure = { reason: string; message: string; retryState?: string };

class SupplySourceError extends Error {
    constructor(readonly reason: 'out-of-stock' | 'insufficient-coins', message: string) {
        super(message);
    }
}

const names: Record<number, string> = {
    [coins]: 'Coins', [bronze]: 'Bronze bar', [copper]: 'Copper ore', [tin]: 'Tin ore',
    ...Object.fromEntries(miningPickaxes.map(pick => [pick.id, pick.name])),
};
const item = (id: number, count = 1): Supply => ({ item: id, count });
const key = (goal: Supply) => typeof goal === 'string' ? goal : String(goal.item);
const label = (goal: Supply) => typeof goal === 'string' ? goal : `${goal.count} × ${names[goal.item]}`;
const sourceKey = (goal: Supply, source: string) => `${key(goal)}:${source}`;
const describePath = (path: RequirementPath<Supply>) => path.map(({ goal, source }) => ({
    need: label(goal), itemId: typeof goal === 'object' ? goal.item : undefined, source,
}));
const dwarfCombat = 25;
const dwarfHp = 16;
const furnaces = [[3226, 3255], [3272, 3185], [2975, 3368]] as const;

export function createSupplyResolver(ctx: ScriptContext, options: Options = {}) {
    let stock: ReadonlyMap<number, number> | undefined;
    const observeBank: NonNullable<QuestBankVisit['observeBank']> = items => {
        stock = new Map(items.map(({ id, count }) => [id, count]));
    };
    const bank = { stock: () => stock, observeBank };
    function shared(supply: Pick<MerlinToolOptions, 'observeBank' | 'unavailable'>) {
        const unavailable = new Map(supply.unavailable);
        if (options.withdraw === false) unavailable.set('bank', 'Bank disabled');
        return { unavailable, observeBank: (items: Parameters<typeof observeBank>[0]) => {
            observeBank(items);
            supply.observeBank?.(items);
        } };
    }
    async function workSmithing(targetLevel: number, reserveIron: number, bars = 0) {
        if (!Number.isInteger(targetLevel) || targetLevel < 1 || targetLevel > 99) throw new Error('Invalid Smithing target.');
        if (!Number.isSafeInteger(reserveIron) || reserveIron < 0) throw new Error('Invalid iron reserve.');
        const { current, count, leaveBank } = smithingState(ctx);
        const skill = () => {
            const value = current().skills.find(entry => entry.name === 'Smithing');
            if (!value?.baseLevel) throw new Error('Waiting for Smithing game data.');
            return value;
        };
        let ironXp = 312.5; // Default 25x world. Re-estimate from verified bars.
        let bronzeXp: number | undefined;
        let lossesSinceBar = 0;
        async function ironBatch() {
            await openNearestQuestBank(ctx);
            try {
                // A stock-only withdrawal can preserve the rest of the kit. Production
                // banks complete stacks, especially coal which would select steel.
                const remaining = bars - count(ironBar);
                const stockOnly = bars && remaining <= 28 - current().inventory.length &&
                    remaining <= (ctx.sdk.getBankItems().find(i => i.id === ironBar)?.count ?? 0);
                const keep = carriedMiningPickaxe(current())?.id;
                for (const id of new Set(stockOnly ? [] : current().inventory.map(i => i.id))) {
                    if (id === keep || (bars && id === ironBar)) continue;
                    const entry = current().inventory.find(i => i.id === id);
                    if (!entry) continue;
                    const deposited = await ctx.bot.depositItem(entry, -1);
                    if (count(id)) throw new Error('Could not bank ' + entry.name + ': ' + deposited.message);
                }
                observeBank(ctx.sdk.getBankItems());
                if (bars) {
                    const entry = ctx.sdk.getBankItems().find(i => i.id === ironBar);
                    if (entry) {
                        const before = count(ironBar);
                        const amount = Math.min(entry.count, bars - before);
                        await ctx.bot.withdrawItem(entry, amount, { asNote: false });
                        if (count(ironBar) !== before + amount) throw new Error('Iron bar withdrawal unconfirmed.');
                        auditEvent('milestone', 'iron-bar-stock', { amount, target: bars });
                    }
                    if (count(ironBar) >= bars) return true;
                    if (skill().baseLevel < 15) {
                        await leaveBank();
                        await workSmithing(15, 0);
                        return true;
                    }
                }
                const available = Math.max(0, (stock?.get(ironOre) ?? 0) - reserveIron);
                const capacity = 28 - current().inventory.length;
                const xpLeft = smithingXpForLevel(targetLevel) - skill().experience;
                const desired = bars ? bars - count(ironBar) : Math.min(capacity, Math.max(1, Math.ceil(xpLeft / ironXp)));
                // Keep production reserves untouched. Estimate one impurity per bar
                // for long level goals, then use actual XP and losses on the tail.
                const trainingOre = bars ? 0 : 2 * Math.max(1, Math.ceil(xpLeft / ironXp));
                const miningLevel = current().skills.find(s => s.name === 'Mining')?.baseLevel ?? 1;
                if (!bars && miningLevel >= 15 && productionPlan(trainingOre, available, 27).trips > 1 &&
                    reserveIron + trainingOre <= 100_000) {
                    const { mineResources } = await import('./mine-resources');
                    await mineResources(ctx, 'mine-iron-bank', reserveIron + trainingOre, options.checkpoint, 'Automatic');
                    return true;
                }
                if (available) {
                    // Allow for ordinary impurity losses in a bank trip.
                    const amount = Math.min(capacity, available, bars ? desired : 2 * desired);
                    const entry = ctx.sdk.getBankItems().find(item => item.id === ironOre)!;
                    const taken = await ctx.bot.withdrawItem(entry, amount, { asNote: false });
                    if (count(ironOre) !== amount) throw new Error('Iron withdrawal was not confirmed: ' + taken.message);
                    auditEvent('milestone', 'smithing-iron-load', { source: 'bank', amount, reserveIron });
                } else {
                    const mining = current().skills.find(s => s.name === 'Mining')?.baseLevel ?? 1;
                    if (bars && mining < 15) {
                        const { advanceBankedRequirement } = await import('./resolve-activity');
                        const { worldX: x, worldZ: z } = current().player!;
                        await advanceBankedRequirement(ctx, [{ type: 'level', skill: 'Mining', level: 15 }],
                            { x, z }, options.checkpoint);
                        return true;
                    }
                    if (!bars && (mining < 15 || (stock?.get(copper) && stock.get(tin)))) return false;
                    await readyMiningTool(ctx, ctx.sdk.getBankItems(), options.checkpoint, options.onPickaxe);
                    // One failed ore can otherwise force another round trip for a single bar.
                    // Budget at most one replacement per needed bar after observed losses.
                    const allowance = Math.min(desired, lossesSinceBar);
                    const target = Math.min(desired + allowance, 28 - current().inventory.length);
                    if (!target) throw new Error('No space for iron ore.');
                    await gatherOre(ctx, 'iron', target, () => !carriedMiningPickaxe(current()) ||
                        current().inventory.length >= 28, { avoidCombat: true });
                    auditEvent('milestone', 'smithing-iron-load', { source: 'mine', amount: count(ironOre), desired, allowance, target, reserveIron });
                }
            } finally {
                await leaveBank();
            }
            if (!count(ironOre)) return true; // Lost tool or full bag. Reinspect at the bank.
            const { worldX, worldZ } = current().player!;
            const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(x - worldX), Math.abs(z - worldZ));
            for (const [x, z] of [...furnaces].sort((a, b) => distance(a) - distance(b))) {
                await travel(ctx, x, z, 2);
                const furnace = (await ctx.sdk.scanNearbyLocs(8)).find(loc => loc.id === 2781 && loc.x === x && loc.z === z);
                if (!furnace) continue;
                const before = skill().experience;
                while (count(ironOre) && !done()) {
                    await options.checkpoint?.();
                    const smelt = await smeltIronOre(ctx, furnace);
                    if (smelt.outcome === 'bar') {
                        ironXp = smelt.xp;
                        lossesSinceBar = 0;
                    } else if (smelt.outcome === 'impure') lossesSinceBar++;
                }
                auditEvent('milestone', 'smithing-training-progress', {
                    metal: 'iron', before, after: skill().experience, level: skill().baseLevel,
                    ...(bars ? { targetBars: bars, carried: count(ironBar) } : { targetLevel }),
                });
                return true;
            }
            throw new Error('No furnace visible while training Smithing with iron.');
        }
        const done = () => bars ? count(ironBar) >= bars : skill().baseLevel >= targetLevel;
        while (!done()) {
            await options.checkpoint?.();
            if (!bars) await leaveBank();
            if ((bars || skill().baseLevel >= 15) && await ironBatch()) continue;
            // Re-evaluate the recipe as soon as iron becomes available.
            const stopAt = skill().baseLevel < 15 ? Math.min(15, targetLevel) : targetLevel;
            await prepareQuestStep(ctx, { bank: 'nearest', keep: /pickaxe$/i, slots: 20, observeBank });
            const before = skill().experience;
            const pairs = Math.min(stock?.get(copper) ?? 0, stock?.get(tin) ?? 0);
            // Size the next batch from XP actually earned in this world.
            // Do not mine a full batch just before the switch to iron.
            const heldBars = count(bronze);
            const needed = bronzeXp ? Math.max(1, Math.ceil((smithingXpForLevel(stopAt) - before) / bronzeXp)) : 9;
            const target = heldBars + Math.min(9, pairs || 9, needed);
            await ensureSupply(ctx, item(bronze, target), options, bank, stopAt);
            const after = skill();
            if (after.experience <= before) throw new Error('Smelting bronze produced no verified Smithing XP.');
            const made = count(bronze) - heldBars;
            if (made > 0) bronzeXp = (after.experience - before) / made;
            auditEvent('milestone', 'smithing-training-progress', {
                metal: 'bronze', made, before, after: after.experience, level: after.baseLevel, targetLevel,
            });
        }
    }
    const defaults = { beforeTravel: options.beforeTravel, checkpoint: options.checkpoint, stock: bank.stock };
    const resolver = {
        observeBank,
        async ensureStrikeRunes(magicGoal?: number) {
            if (options.withdraw !== undefined) throw new Error('Strike runes need a bankable backpack.');
            await options.beforeTravel?.();
            const { ensureStrikeRunes } = await import('./strike-runes');
            try { return await ensureStrikeRunes(ctx, options.checkpoint, magicGoal); }
            finally { stock = undefined; }
        },
        ensureCoins(target: number, bankOptions?: Parameters<typeof ensureCoins>[2],
            nearbySpots?: Parameters<typeof ensureCoins>[3], coinOptions: Parameters<typeof ensureCoins>[4] = {}) {
            const withdraw = options.withdraw;
            const unavailable = new Map(coinOptions.unavailable);
            if (withdraw === false) unavailable.set('bank', 'Bank disabled');
            return ensureCoins(ctx, target, { ...bankOptions, observeBank(items) {
                observeBank(items);
                bankOptions?.observeBank?.(items);
            } }, nearbySpots, {
                ...coinOptions, unavailable, withdrawCoins: coinOptions.withdrawCoins ?? (withdraw
                    ? (count, slots, visit) => withdraw([{ id: coins, name: 'Coins', count }], slots, false, visit)
                    : undefined),
            });
        },
        ensureMerlinTool(id: Parameters<typeof ensureMerlinTool>[1], supply: MerlinToolOptions = {}) {
            return ensureMerlinTool(ctx, id, { ...defaults, withdrawTool: options.withdraw || undefined,
                ...supply, ...shared(supply) });
        },
        ensureBurthorpeDrink(itemId: DrinkId, supply: DrinkOptions = {}) {
            return ensureBurthorpeDrink(ctx, itemId, { funding: options.funding, bankChecked: options.withdraw === false, ...supply });
        },
        ensureClimbingBoots(supply: BootsOptions = {}): Promise<void> {
            return ensureClimbingBoots(ctx, {
                bankChecked: options.withdraw === false,
                funding: options.funding ?? { fund: target => resolver.ensureCoins(target,
                    { bank: 'nearest', keep: supply.keep, slots: 2 }, [], { protectFood: true, reserveBread: true }) },
                ...supply,
            });
        },
        ensureMeleeKit(supply: MeleeKitOptions = {}) {
            return ensureMeleeKit(ctx, { funding: options.funding, skipBank: options.withdraw === false, ...supply });
        },
        ensureMerlinGear(supply: MerlinGearOptions = {}) {
            return ensureMerlinGear(ctx, { ...defaults, withdrawMace: options.withdraw || undefined,
                ...supply, ...shared(supply) });
        },
        ensureBatBones(supply: BatBonesOptions = {}) {
            const withdraw = options.withdraw;
            const withdrawBones = withdraw ? (slots: number, visit: QuestBankVisit) =>
                withdraw([{ id: 530, name: 'Bat bones', count: 1 }], slots, false, visit) : undefined;
            const tracked = shared(supply);
            if (stock && !stock.get(530)) tracked.unavailable.set('bank', 'Already observed without bat bones');
            return ensureBatBones(ctx, { beforeTravel: options.beforeTravel, checkpoint: options.checkpoint,
                withdrawBones, ...supply, ...tracked });
        },
        async ensureFeathers(target: number) {
            const held = () => countItems(ctx.sdk.getInventory(), 314);
            if (!Number.isSafeInteger(target) || target < 0) throw new Error('Invalid feather target.');
            if (held() >= target) return;
            await options.beforeTravel?.();
            await lootFromNpc(ctx, /^feather$/i, /^chicken$/i, 2650, 3441, target,
                { itemId: 314, beforeAttack: options.checkpoint });
            if (held() < target) throw new Error('Feather collection did not cover the fishing plan.');
        },
        ensureBread(target = 1, supply: BreadOptions = {}) {
            const unavailable = new Map(supply.unavailable);
            if (options.withdraw === false || stock && !stock.get(2309)) {
                unavailable.set('bank', 'Bank unavailable or observed empty');
            }
            const track: NonNullable<QuestBankVisit['observeBank']> = items => {
                observeBank(items);
                supply.observeBank?.(items);
            };
            const withdraw = options.withdraw;
            const withdrawBread = withdraw ? (count: number, slots: number) =>
                withdraw([{ id: 2309, name: 'Bread', count }], slots, false, { observeBank: track }) : undefined;
            return ensureBread(ctx, target, { withdrawBread, beforeTravel: options.beforeTravel, checkpoint: options.checkpoint,
                funding: options.funding, ...supply, unavailable, observeBank: track });
        },
        ensureFood(target = 3, supply: FoodOptions = {}) {
            const unavailable = new Map(supply.unavailable);
            const observed = stock;
            if (options.withdraw === false || observed && !mealItems.some(item => observed.get(item.id))) {
                unavailable.set('bank', 'Bank unavailable or observed without meals');
            }
            const withdraw = options.withdraw;
            const withdrawMeals = withdraw ? (slots: number, visit: QuestBankVisit) =>
                withdraw([{ id: 1891, name: 'Cake', count: target }], slots, false, visit) : undefined;
            return ensureFood(ctx, target, { beforeTravel: options.beforeTravel, checkpoint: options.checkpoint,
                withdrawMeals, stock: () => stock, ...supply, unavailable, observeBank(items) {
                    observeBank(items);
                    supply.observeBank?.(items);
                } });
        },
        async ensureMiningPickaxe() {
            await ensureSupply(ctx, 'pickaxe', options, bank);
            return carriedMiningPickaxe(ctx.sdk.getState()!)!.id;
        },
        trainSmithing(targetLevel: number, reserveIron = 0) {
            return workSmithing(targetLevel, reserveIron);
        },
        /** At a bankable checkpoint. The caller reloads its quest kit after production. */
        async ensureIronBar(target = 1) {
            if (!Number.isSafeInteger(target) || target < 1 || target > 27) throw new Error('Invalid iron bar target.');
            const { count } = smithingState(ctx);
            if (count(ironBar) >= target) return;
            if (options.withdraw !== undefined) throw new Error('Iron production needs a bankable backpack.');
            await options.beforeTravel?.();
            try {
                await workSmithing(15, 0, target);
                if (count(ironBar) < target) throw new Error('Iron bar acquisition unconfirmed.');
            } finally { stock = undefined; }
        },
        ensureBronzeBar(target = 1, mode: Exclude<BronzeMode, 'training'> = 'stock') {
            return ensureSupply(ctx, item(bronze, target), options, bank, undefined, mode);
        },
    };
    return resolver;
}

export function ensureMiningPickaxe(ctx: ScriptContext, options?: Options) {
    return createSupplyResolver(ctx, options).ensureMiningPickaxe();
}

export function ensureBronzeBar(ctx: ScriptContext, options?: Options, target = 1) {
    return createSupplyResolver(ctx, options).ensureBronzeBar(target);
}

async function ensureSupply(ctx: ScriptContext, goal: Supply, options: Options, bankState: {
    stock: () => ReadonlyMap<number, number> | undefined;
    observeBank: NonNullable<QuestBankVisit['observeBank']>;
}, trainingLevel?: number, bronzeMode: BronzeMode = trainingLevel === undefined ? 'stock' : 'training') {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const current = sdk.getState();
        if (!current?.inGame || !current.player || current.player.isDead || current.player.lifeId !== life)
            throw new Error('Supply recovery requires fresh state from the same living player.');
        requireFreshSupply(sdk.getStateAge(), 'Supply recovery requires fresh state from the same living player.');
        return current as BotWorldState & { player: NonNullable<BotWorldState['player']> };
    }
    const count = (id: number) => countItems(state().inventory, id);
    const remaining = (need: Supply) => {
        if (trainingLevel !== undefined && need === goal &&
            (state().skills.find(entry => entry.name === 'Smithing')?.baseLevel ?? 0) >= trainingLevel) return 0;
        if (need === 'pickaxe') return Number(!carriedMiningPickaxe(state()));
        if (need === 'dwarf-readiness') {
            const { player } = state();
            return Math.max(0, dwarfCombat - player.combatLevel) + Math.max(0, dwarfHp - player.maxHp);
        }
        return Math.max(0, need.count - count(need.item));
    };
    const met = (need: Supply) => remaining(need) === 0;
    const failed = new Map<string, SourceFailure>();
    const reportedSkips = new Set<string>();
    const root = { goal: label(goal) };
    let permitTraining = false;
    const withdraw = options.withdraw === undefined
        ? (items: readonly Withdrawal[], slots: number, any?: boolean, visit?: QuestBankVisit) =>
            prepareQuestStep(ctx, { slots, withdraw: items, keep: /.*/, withdrawAny: any,
                ...(trainingLevel !== undefined && { bank: 'nearest' as const }), ...visit })
        : options.withdraw;
    const mayHave = (id: number) => bankState.stock() === undefined || (bankState.stock()?.get(id) ?? 0) > 0;
    const freeSlots = () => 28 - state().inventory.length;
    const request = (id: number, count: number): Withdrawal => ({ id, count, name: names[id]! });

    function bank(id: number, target: number): Source[] {
        if (withdraw === false) return [];
        return [{ id: 'bank', available: () => mayHave(id), work: () =>
            withdraw([request(id, target)], id === coins ? Number(count(coins) === 0) : target - count(id),
                false, { observeBank: bankState.observeBank }) }];
    }

    function pairsThatFit(slots: number) {
        const heldCopper = count(copper);
        const heldTin = count(tin);
        return Math.min(heldCopper + slots, heldTin + slots, Math.floor((slots + heldCopper + heldTin) / 2));
    }

    function bankBronzeSupplies(target: number, batch: number): Source[] {
        if (withdraw === false) return [];
        const ores = [copper, tin];
        const picks = carriedMiningPickaxe(state()) || ores.every(id => count(id) >= batch)
            ? [] : eligibleMiningPickaxes(state()).map(pick => pick.id);
        const available = () => (bronzeMode === 'stock' && mayHave(bronze)) || ores.some(id => count(id) < batch && mayHave(id))
            || picks.some(mayHave);
        return [{
            id: 'bank', available,
            // Consuming previously held ingredients can make banked stock relevant.
            retryState: [target, batch, count(bronze), count(copper), count(tin), freeSlots()].join(':'),
            relatedProgress: () => count(copper) + count(tin) + Number(!!carriedMiningPickaxe(state())),
            work: () => withdraw([request(bronze, target)], 0, false, {
                observeBank: bankState.observeBank,
                selectWithdrawals: stock => {
                    const banked = (id: number) => stock.find(entry => entry.id === id)?.count ?? 0;
                    const pick = picks.find(id => banked(id) > 0);
                    const load = planBronzeLoad(target, bronzeMode, count, banked, freeSlots(), pick !== undefined);
                    auditEvent('decision', 'bronze-load', { mode: bronzeMode, target, ...load });
                    const withdrawals = load.bars ? [request(bronze, count(bronze) + load.bars)] : [];
                    if (pick !== undefined && load.takeTool) withdrawals.push(request(pick, 1));
                    for (const ore of load.ores) {
                        if (ore.withdraw) withdrawals.push(request(ore.itemId, count(ore.itemId) + ore.withdraw));
                    }
                    return withdrawals;
                },
            }),
        }];
    }

    async function buy(id: number, x: number, z: number, shopkeeper: RegExp, reserve: number, target = 1) {
        await options.beforeTravel?.();
        await travel(ctx, x, z, 3);
        const opened = await bot.openShop(shopkeeper);
        if (!opened.success) throw new Error(opened.message);
        const before = count(id);
        try {
            while (count(id) < target && freeSlots() > 0) {
                const stock = state().shop.shopItems.find(entry => entry.id === id && entry.count > 0);
                if (!stock) {
                    if (count(id) > before) return;
                    throw new SupplySourceError('out-of-stock', `${names[id]} is out of stock.`);
                }
                const price = Math.max(1, stock.buyPrice || stock.baseCost * 3);
                if (count(coins) < price + reserve) {
                    if (count(id) > before) return;
                    throw new SupplySourceError('insufficient-coins', `Need ${price + reserve} coins to buy ${names[id]}.`);
                }
                const held = count(id);
                const result = await bot.buyFromShop(stock, 1);
                if (count(id) === held) throw new Error(result.message);
            }
        } finally {
            await bot.closeShop();
        }
    }

    async function recoverForDwarves() {
        if (state().player.hp >= dwarfHp) return;
        const food = sdk.findInventoryItem(questFood);
        if (food) await bot.eatFood(food);
        await sdk.waitForCondition(next => next.player?.lifeId !== life || !!next.player?.isDead ||
            (next.player?.hp ?? 0) >= dwarfHp, 120_000);
        state();
    }

    function dwarfDrop(id: number, target: number): Source {
        return { id: 'dwarf-drop', requires: ['dwarf-readiness'], timeout: 180_000, work: async stop => {
            await options.beforeTravel?.();
            await lootFromNpc(ctx, new RegExp(`^${names[id]}$`, 'i'), /^Dwarf$/i, 2999, 3449, target, {
                stop, beforeAttack: recoverForDwarves,
                itemId: id, priorityItemId: typeof goal === 'object' && goal.item === bronze && id !== bronze ? bronze : undefined,
            });
        } };
    }

    function sources(need: Supply): Source[] {
        if (need === 'dwarf-readiness') {
            if (!permitTraining) return [];
            const hp = state().player.maxHp;
            return [{ id: hp < dwarfHp ? 'train-hitpoints' : 'train-melee', timeout: 480_000, work: async () => {
                await options.beforeTravel?.();
                if (hp < dwarfHp) await adventure(ctx, options.checkpoint).trainHitpoints(dwarfHp);
                else await trainCows(ctx, options.checkpoint, {
                    type: 'melee-levels', levels: { Attack: 25, Strength: 25, Defence: 20, Hitpoints: 20 }, style: 'Balanced',
                });
            } }];
        }

        if (need === 'pickaxe') {
            const picks = eligibleMiningPickaxes(state());
            const banked: Source[] = withdraw === false ? [] : [{
                id: 'bank', available: () => picks.some(pick => mayHave(pick.id)),
                work: () => withdraw(picks.map(pick => request(pick.id, 1)), 1, true,
                    { observeBank: bankState.observeBank }),
            }];
            const ground: Source = { id: 'pickaxe-spawn', work: async stop => {
                await options.beforeTravel?.();
                // The three surface spawns are blocked. All callers can use
                // the same walkable landing on Lumbridge Castle's upper floor.
                await travel(ctx, 3229, 3223, 0, 2);
                if (stop()) return;
                const spawn = (await sdk.scanGroundItems(3)).find(row =>
                    row.id === bronzePickaxe && row.x === 3229 && row.z === 3223 && row.reachable !== false);
                if (stop()) return;
                if (!spawn) throw new Error('No pickaxe at the Lumbridge castle landing');
                const pickup = await bot.pickupItem(spawn);
                if (!carriedMiningPickaxe(state())) throw new Error(pickup.message);
            } };
            const purchase: Source = { id: 'bob', work: async () => {
                await options.beforeTravel?.();
                await buyShopSupply(ctx, {
                    id: 'bob', npc: /^Bob$/i, tile: [3231, 3203], itemId: bronzePickaxe,
                }, () => remaining('pickaxe'), options.funding ?? {
                    fund: target => ensureSupply(ctx, item(coins, target), options, bankState),
                });
            } };
            return [...banked, ground, purchase, dwarfDrop(bronzePickaxe, 1)];
        }

        const { item: id, count: target } = need;
        switch (id) {
            case coins:
                return [...bank(id, target), { id: 'quest-coin-sources', timeout: 180_000, work: async () => {
                    await options.beforeTravel?.();
                    await ensureCoins(ctx, target, { keep: /.*/ }, [], {
                        unavailable: new Map([['bank', 'The supply resolver already checked the bank']]),
                    });
                } }];
            case copper:
            case tin:
                return [{ id: 'mine', requires: ['pickaxe'], timeout: 360_000, work: async stop => {
                    await options.beforeTravel?.();
                    const other = id === copper ? tin : copper;
                    const otherOre = other === copper ? 'copper' : 'tin';
                    await gatherOre(ctx, id === copper ? 'copper' : 'tin', target, stop,
                        { nearbyOre: count(other) < target ? otherOre : undefined });
                    if (!met(goal) && met(need) && count(other) < target) {
                        await gatherOre(ctx, otherOre, target, () => met(goal), {});
                    }
                } }, dwarfDrop(id, target)];
            case bronze: {
                const reserve = state().player.worldX < 3268 ? 10 : 0;
                const batch = Math.min(target - count(bronze), Math.max(1, pairsThatFit(freeSlots())));
                const funding = options.funding;
                const purchase: Source = funding ? { id: 'shantay', work: async () => {
                    await options.beforeTravel?.();
                    await buyShopSupply(ctx, {
                        id: 'shantay', npc: /^Shantay$/i, tile: [3304, 3124], itemId: bronze, baseStock: 10, shopDelta: 10,
                    }, () => remaining(need), { ...funding, reserveCoins: reserve + (funding.reserveCoins ?? 0) });
                } } : {
                    id: 'shantay', requires: [item(coins, 16 + reserve)],
                    work: () => buy(bronze, 3304, 3124, /^Shantay$/i, reserve, target),
                };
                const smelt: Source = { id: 'smelt', requires: [item(copper, batch), item(tin, batch)], work: async stop => {
                    await options.beforeTravel?.();
                    const { worldX, worldZ } = state().player;
                    const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(x - worldX), Math.abs(z - worldZ));
                    let feedback = 'No furnace available';
                    for (const [x, z] of [...furnaces].sort((a, b) => distance(a) - distance(b))) {
                        if (stop() || !count(copper) || !count(tin)) return;
                        try {
                            await travel(ctx, x, z, 2);
                            const furnace = (await sdk.scanNearbyLocs(8)).find(loc => loc.id === 2781 && loc.x === x && loc.z === z);
                            if (!furnace) continue;
                            for (let remaining = batch; remaining > 0 && !stop(); remaining--) {
                                if (trainingLevel !== undefined && state().dialog?.isOpen) await bot.dismissBlockingUI();
                                const ore = state().inventory.find(entry => entry.id === copper);
                                if (!ore || !count(tin)) return;
                                const before = count(bronze);
                                const action = await bot.useItemOnLoc(ore, furnace);
                                feedback = action.message;
                                if (stop()) return;
                                await sdk.waitForCondition(() => count(bronze) > before, 8_000, { expectedTimeout: true });
                                if (count(bronze) <= before) return;
                            }
                            return;
                        } catch (error) {
                            state();
                            feedback = error instanceof Error ? error.message : String(error);
                        }
                    }
                    throw new Error(feedback);
                } };
                if (trainingLevel !== undefined) return [...bankBronzeSupplies(target, batch), smelt];
                const readyToBuy = count(coins) >= 16 + reserve && !(met(item(copper, batch)) && met(item(tin, batch)));
                return [...bankBronzeSupplies(target, batch), ...(readyToBuy ? [purchase, smelt] : [smelt, purchase]), dwarfDrop(bronze, target)];
            }
            default:
                return bank(id, target);
        }
    }

    let retryMaterials = false;

    function plan() {
        return nextRequirement<Supply, Source>(goal, {
            key, met, sources,
            unavailable: (need, source) => {
                const failure = failed.get(sourceKey(need, source.id));
                return (failure !== undefined && failure.retryState === source.retryState) || source.available?.() === false;
            },
            onSkip: auditEnabled ? (path, reason) => {
                const leaf = path.at(-1);
                const prior = leaf?.source === undefined ? undefined : failed.get(sourceKey(leaf.goal, leaf.source));
                const detail = {
                    path: describePath(path),
                    reason: reason === 'no-source' && leaf?.goal === 'dwarf-readiness' && !permitTraining ? 'training-deferred' : reason,
                    sourceReason: prior?.reason, message: prior?.message,
                };
                const signature = JSON.stringify(detail);
                if (reportedSkips.has(signature)) return;
                reportedSkips.add(signature);
                auditEvent('decision', 'requirement-source-skipped', { ...root, ...detail });
            } : undefined,
        });
    }

    await auditOperation('requirement-resolution', `Satisfy ${root.goal}`, root, () => sdk.getState(), async () => {
        let attempts = 0;
        while ((options.continuous || attempts < 60) && !met(goal)) {
            let step = plan();
            if (!step && !permitTraining) {
                permitTraining = true;
                auditEvent('decision', 'requirement-training-fallback', { ...root, reason: 'initial-sources-exhausted',
                    title: 'Consider training', explanation:{decision:`Initial sources exhausted for ${root.goal}.`} });
                step = plan();
            }
            if (!step) break;

            const { goal: need, source, path } = step;
            const before = remaining(need);
            const relatedBefore = source.relatedProgress?.() ?? 0;
            const stop = () => met(goal) || met(need);
            const attemptKey = sourceKey(need, source.id);
            const parameters = {
                ...root, need: label(need), source: source.id, path: describePath(path), attempt: ++attempts,
                remaining: before, timeoutMs: options.continuous ? undefined : source.timeout ?? 120_000,
            };
            await auditOperation('requirement-source-outcome', `Use ${source.id} to satisfy ${label(need)}`, parameters,
                () => sdk.getState(), async () => {
                    auditEvent('decision', 'requirement-source', {...parameters,explanation:explainSupply(parameters)});
                    let failure: SourceFailure | undefined;
                    try {
                        if (parameters.timeoutMs === undefined) {
                            await source.work(stop);
                        } else {
                            const timedOut = await withExecutionDeadline(parameters.timeoutMs,
                                async () => { await source.work(stop); return false; }, () => true);
                            if (timedOut) failure = { reason: 'source-timeout', message: 'Source timed out' };
                        }
                    } catch (error) {
                        if (error instanceof TaskUpdateAccepted) throw error;
                        state();
                        failure = {
                            reason: error instanceof SupplySourceError || error instanceof ShopSupplyError ? error.reason : 'source-error',
                            message: error instanceof Error ? error.message : String(error),
                        };
                    }
                    const after = remaining(need);
                    const goalRemaining = remaining(goal);
                    if (need === 'pickaxe' && after === 0) {
                        options.onPickaxe?.(carriedMiningPickaxe(state())!.id, source.id, 1);
                    }
                    const consumed = source.id === 'smelt' && after === before && (!count(copper) || !count(tin));
                    const retry = consumed && !retryMaterials;
                    if (retry) retryMaterials = true;
                    const progress = after < before || goalRemaining === 0 || (source.relatedProgress?.() ?? 0) > relatedBefore;
                    if (!progress) {
                        if (consumed) failure = { reason: 'materials-consumed', message: failure?.message ?? 'Smelting consumed ore without producing the bar.' };
                        failure ??= source.id === 'bank'
                            ? { reason: 'bank-shortage', message: 'Bank visit did not reduce the shortage.' }
                            : { reason: 'no-progress', message: 'No required change observed' };
                        if (!retry) failed.set(attemptKey, { ...failure, retryState: source.retryState });
                    }
                    const outcome = goalRemaining === 0 || after === 0 ? 'satisfied' : progress ? 'partial' : retry ? 'retry' : 'blocked';
                    const reason = goalRemaining === 0 ? 'goal-satisfied' : after === 0 ? 'requirement-satisfied'
                        : progress ? 'partial-progress' : failure?.reason;
                    const result = { ...parameters, before, remaining: after, goalRemaining, outcome, reason,
                        message: progress ? undefined : failure?.message };
                    if (!progress) auditEvent('setback', 'requirement-source-outcome', result);
                    return result;
                }, result => result);
            if (!met(goal)) await options.checkpoint?.();
        }

        const shortage = remaining(goal);
        if (shortage) {
            const reason = !options.continuous && attempts >= 60 ? 'attempt-limit' : 'no-executable-source';
            const sources = [...failed].map(([source, feedback]) => ({ source, ...feedback }));
            const message = `Could not satisfy ${root.goal}. Remaining: ${shortage}. ${sources.map(({ source, message }) => `${source}: ${message}`).join('; ')}`;
            auditEvent('failure', 'requirement-unresolved', { ...root, remaining: shortage, attempts, reason, sources, message });
            throw new Error(message);
        }
        auditEvent('milestone', 'requirement-satisfied', { ...root, attempts });
        return attempts;
    }, attempts => ({ ...root, outcome: 'satisfied', attempts }));
}

export type SupplyReport = (id: number, source: string, count: number) => void;

function smithingState(ctx: ScriptContext) {
    const life = ctx.sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s = ctx.sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || ctx.sdk.getStateAge() > 10_000) {
            throw new Error('Lost live player while restocking Smithing supplies.');
        }
        return s;
    }
    const count = (id: number) => countItems(current().inventory, id);
    async function leaveBank() {
        if (current().bank.isOpen) {
            const closed = await ctx.bot.closeBank();
            if (current().bank.isOpen) throw new Error(closed.message);
        }
    }
    return { current, count, leaveBank };
}

export async function readyMiningTool(ctx: ScriptContext, bank: readonly { id: number; count: number }[],
    checkpoint?: TaskCheckpoint, report?: SupplyReport, funding?: PurchaseFunding) {
    const { current, leaveBank } = smithingState(ctx);
    const choice = selectMiningPickaxe(current());
    if (choice.source === 'inspect-bank') throw new Error('Inspect the bank before replacing a pickaxe.');
    auditEvent('decision', 'mining-tool-source', { source: choice.source, itemId: choice.pickaxe?.id });
    if (choice.source === 'held') report?.(choice.pickaxe.id, 'carried', 1);
    else {
        const resolver = createSupplyResolver(ctx, {
            checkpoint, continuous: true, beforeTravel: leaveBank, onPickaxe: report, funding,
            withdraw: (items, slots, any, visit) => prepareQuestStep(ctx, {
                ...visit, bank: 'nearest', keep: /.*/, slots, withdrawAny: any, withdraw: items,
            }),
        });
        resolver.observeBank(bank);
        await resolver.ensureMiningPickaxe();
    }
    await leaveBank();
    if (!carriedMiningPickaxe(current())) throw new Error('No eligible pickaxe after bank handoff.');
}

export async function acquireBronzeDeficit(ctx: ScriptContext, target: number, checkpoint: TaskCheckpoint | undefined,
    funding: PurchaseFunding, report: SupplyReport) {
    const { current, leaveBank } = smithingState(ctx);
    const resolver = createSupplyResolver(ctx, {
        continuous: true, checkpoint, funding, beforeTravel: leaveBank, onPickaxe: report,
        withdraw: (items, slots, any, visit) => prepareQuestStep(ctx, {
            ...visit, bank: 'nearest', keep: /.*/, slots, withdrawAny: any, withdraw: items,
        }),
    });
    resolver.observeBank(current().bank.items);
    await resolver.ensureBronzeBar(target, 'deficit');
    await leaveBank();
}

/** Acquire only the ore missing from a verified bank snapshot. Caller rechecks bank before use. */
export async function gatherSteelDeficit(ctx: ScriptContext, bars: number, bank: readonly { id: number; count: number }[],
    report: SupplyReport, checkpoint?: TaskCheckpoint) {
    const { current } = smithingState(ctx);
    const level = current().skills.find(skill => skill.name === 'Mining')?.level ?? 0;
    const { feasible, ores, iron, coal } = planSteelGathering(bars, level, bank);
    if (feasible < 1) {
        auditEvent('decision', 'requirement-source-skipped', { source: 'mine', reason: 'Mining level', level, iron, coal });
        return false;
    }
    return gatherOreDeficits(ctx, ores, bank, report, checkpoint);
}

/** Targets are amounts to carry, including any ore already in the bag. */
export async function gatherOreDeficits(ctx: ScriptContext,
    ores: readonly { id: number; ore: Ore; target: number }[],
    bank: readonly { id: number; count: number }[], report: SupplyReport, checkpoint?: TaskCheckpoint,
    funding?: PurchaseFunding) {
    const { current, count } = smithingState(ctx);
    if (ores.every(o => count(o.id) >= o.target)) return true;
    const level = current().skills.find(skill => skill.name === 'Mining')?.level ?? 0;
    if (ores.some(o => count(o.id) < o.target && level < miningResources[o.ore].level)) return false;
    await readyMiningTool(ctx, bank, checkpoint, report, funding);
    for (const { id, target, ore } of ores) {
        if (count(id) >= target) continue;
        const result = await resolveItemSupply(ctx, {
            itemId: id, name: ore, count: () => count(id), target, checkpoint,
            sources: [{ id: 'mine', acquire: async () => {
                // Extra coins or drops from replacing a tool can reduce capacity.
                const room = 28 - current().inventory.length;
                if (room > 0) await gatherOre(ctx, ore, Math.min(target, count(id) + room),
                    () => !carriedMiningPickaxe(current()) || current().inventory.length >= 28,
                    ore === 'iron' || ore === 'coal' ? { preferredArea: [2907, 3359], avoidCombat: true } :
                        { nearbyOre: ores.find(other => other.id !== id && count(other.id) < other.target)?.ore });
            } }],
        });
        if (result.source) report(id, result.source, result.count);
        if (result.shortage) break; // A partial kit or broken tool needs a fresh bank decision.
    }
    return true;
}

/** A replacement is free during delivery. Trading requires completed Dwarf Cannon. */
export async function ensureSmithingMould(ctx: ScriptContext, report: SupplyReport, checkpoint: TaskCheckpoint | undefined,
    resumeQuest: () => Promise<void>, funding: PurchaseFunding) {
    const { current, count, leaveBank } = smithingState(ctx);
    const status = current().questJournal?.[7356];
    if (count(4)) return true;
    if (status !== 'complete' && status !== 'in-progress') return false;
    await leaveBank();
    if (status === 'in-progress') {
        const text = await journalText(ctx, 7356, /^Dwarf Cannon$/i);
        if (!/He gave me an ammo mould and notes/i.test(text)) {
            // Earlier stages belong to the bespoke controller. Reinspect stock
            // before buying anything after its journal-confirmed completion.
            await checkpoint?.();
            await resumeQuest();
            return current().questJournal?.[7356] === 'complete';
        }
        if (!count(3)) {
            await prepareQuestStep(ctx, { bank: 'nearest', keep: /.*/,
                withdraw: [{ name: "Nulodion's notes.", id: 3, count: 1 }] });
        }
    }
    const result = await resolveItemSupply(ctx, {
        itemId: 4, name: 'Ammo mould', count: () => count(4), checkpoint,
        sources: [
            { id: 'replacement', unavailable: () => status !== 'in-progress' ? 'Not delivering notes' : undefined,
                acquire: async () => {
                    await travel(ctx, 3012, 3453, 1);
                    // When both items were lost, the first conversation only restores the notes.
                    if (!count(3)) await talk(ctx, /^Nulodion$/i, []);
                    if (!count(4) && count(3)) await talk(ctx, /^Nulodion$/i, []);
                } },
            { id: 'shop', unavailable: () => status !== 'complete' ? 'Dwarf Cannon incomplete' : undefined,
                acquire: () => buyShopSupply(ctx, {
                    id: 'shop', itemId: 4, npc: /^Nulodion$/i, tile: [3012, 3453], tolerance: 1,
                }, () => Math.max(0, 1 - count(4)), funding) },
        ],
    });
    if (result.source) report(4, result.source, result.count);
    return !result.shortage;
}

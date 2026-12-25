import { pocketCooldown } from '../pickpocket-timing';
import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { bankLocations } from '../../bank-locations';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { resolveItemSupply } from '../supply-sources';
import { questSkill } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { groundItem, itemNamed, prepareQuestStep, questPhase, travel, type QuestContext } from './shared';
import { exactWalk, exitWestArdougne, food, held, position, recoverHealth, requireEffect, travelOutOfWestArdougne,
    worn, type Tile } from './underground-pass-route';

export const kit = { bow: 841, arrows: 882, tinderbox: 590, rope: 954, spade: 952, bucket: 1925, plank: 960, coins: 995 };
const bank = [bankLocations.ardougne.x, bankLocations.ardougne.z] as const;
const weapons = [
    { id: 1333, name: 'Rune scimitar' }, { id: 1303, name: 'Rune longsword' },
    { id: 1289, name: 'Rune sword' }, { id: 1331, name: 'Adamant scimitar' },
    { id: 1317, name: 'Adamant 2h sword' }, { id: 1329, name: 'Mithril scimitar' },
    { id: 1369, name: 'Mithril battleaxe' }, { id: 1315, name: 'Mithril 2h sword' },
    { id: 1365, name: 'Steel battleaxe' }, { id: 1311, name: 'Steel 2h sword' },
    { id: 1279, name: 'Iron sword' },
];
const questItems = new Set([598, 942, 1033, 1035, 1409, 2529, ...Array.from({ length: 23 }, (_, i) => 1480 + i)]);
const keepId = new Set([...Object.values(kit), ...weapons.map(w => w.id), ...questItems]);
const count = ({ sdk }: QuestContext, id: number) => sdk.getInventory().reduce((sum, item) => sum + (item.id === id ? item.count : 0), 0);

export function meleeWeapon(ctx: QuestContext) {
    return weapons.find(w => held(ctx, w.id) || worn(ctx, w.id));
}

export async function equip(ctx: QuestContext, id: number) {
    if (worn(ctx, id)) return;
    const item = held(ctx, id);
    requireEffect(item, `Underground Pass equipment ${id} is missing.`);
    const result = await ctx.bot.equipItem(item);
    requireEffect(worn(ctx, id), result.message);
}

const adventurer = { tile: [2613, 3295] as Tile, npc: /^aemad$/i };
const kortan = { tile: adventurer.tile, npc: /^kortan$/i };
const lumbridgeGeneral = { tile: [3211, 3246] as Tile, npc: /^shop ?(?:keeper|assistant)$/i };
const training = { tile: [2514, 3385] as Tile, npc: /^shop ?keeper$/i };
const brian = { tile: [3028, 3250] as Tile, npc: /^brian$/i };
const archery = { tile: [2822, 3442] as Tile, npc: /^hickton$/i };
const baker = { tile: [2654, 3311] as Tile, npc: /^baker$/i };
const chadwell = { tile: [2464, 3287] as Tile, npc: /^chadwell$/i };
const arhein = { tile: [2803, 3430] as Tile, npc: /^arhein$/i };

async function earnSupplyCoins(ctx: QuestContext, target: number) {
    const coins = () => count(ctx, kit.coins);
    const largerPurchase = target - coins() >= 100;
    const life = ctx.sdk.getState()?.player?.lifeId;
    const bankVisit = { bank, beforeBank: () => exitWestArdougne(ctx) };
    const acquired = await resolveItemSupply(ctx, {
        name: 'Underground Pass supply coins', itemId: kit.coins, target, count: coins,
        sources: [
            ...(largerPurchase ? [{
                id: 'bank-coins',
                acquire: () => prepareQuestStep(ctx, { ...bankVisit, withdraw: [{ id: kit.coins, name: 'Coins', count: target }] }),
            }, {
                id: 'pickpocket-ardougne-market',
                recover: (error: unknown) => recoverableSupplyError(ctx, life, error),
                acquire: async () => {
                    try {
                        await earnMarketCoins(ctx, target);
                    } catch (error) {
                        auditEvent('setback', 'upass-market-coin-source', { target, carried: coins(), message: String(error) });
                        throw error;
                    }
                },
            }] : []),
            {
                id: 'quest-coin-sources',
                acquire: () => ensureQuestCoins(ctx, target, bankVisit, [[2614, 3318], [2567, 3384]], { revisitSources: true }),
            },
        ],
    });
    requireEffect(!acquired.shortage, `Could not acquire ${target} coins for Underground Pass supplies.`);
}

async function earnMarketCoins(ctx: QuestContext, target: number) {
    const coins = () => count(ctx, kit.coins);
    await travelOutOfWestArdougne(ctx, 2657, 3310, 4);
    questPhase('upass-market-coins', { target, carried: coins() }, 'Pickpocketing for Underground Pass supplies');
    const thieves = questSkill(ctx, 'Thieving') >= 55 ? [23, 26, 32] : [32];
    for (let misses = 0; coins() < target && misses < 8;) {
        if (position(ctx).hp <= 20) {
            const meal = ctx.sdk.findInventoryItem(food);
            if (!meal) break;
            await ctx.bot.eatFood(meal);
        }
        const npc = ctx.sdk.getNearbyNpcs().filter(npc => thieves.includes(npc.id) && npc.reachable !== false &&
            npc.optionsWithIndex.some(option => /^pickpocket$/i.test(option.text)))
            .sort((a, b) => Number(a.id === 32) - Number(b.id === 32) || a.distance - b.distance)[0];
        const before = coins();
        let settled = false;
        if (npc) {
            const result = await ctx.bot.pickpocketNpc(npc);
            const delay = pocketCooldown(result, npc.name, ctx.sdk.getState()!.tick);
            if (delay || result.success) {
                await ctx.sdk.waitForTicks(delay || 1);
                settled = true;
            }
            auditEvent('check', 'upass-market-coin-attempt', { id: npc.id, gained: coins() - before,
                carried: coins(), target, message: result.message });
        }
        if (coins() > before) misses = 0;
        else {
            misses++;
            if (!settled) await ctx.sdk.waitForTicks(8);
        }
    }
}

function recoverableSupplyError(ctx: QuestContext, life: number | undefined, error: unknown) {
    const player = ctx.sdk.getState()?.player;
    return error instanceof Error && !!player && !player.isDead && player.lifeId === life;
}

type Source = typeof adventurer;
async function purchase(ctx: QuestContext, id: number, quantity: number, sources: readonly Source[]) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    await resolveItemSupply(ctx, {
        name: 'Underground Pass shop supply', itemId: id, target: quantity, count: () => count(ctx, id),
        sources: sources.map(source => ({
            id: `shop-${source.tile.join('-')}-${source.npc.source.replace(/\W/g, '')}`,
            recover: (error: unknown) => recoverableSupplyError(ctx, life, error),
            acquire: async missing => {
                const { tile, npc } = source;
                const travelToShop = source === chadwell ? travel : travelOutOfWestArdougne;
                try {
                    await travelToShop(ctx, ...tile, 3);
                    const opened = await bot.openShop(npc);
                    if (!opened.success) throw new Error(opened.message);
                    const item = sdk.getState()?.shop.shopItems.find(item => item.id === id);
                    if (!item?.count) throw new Error('Stock unavailable.');
                    const amount = Math.min(item.count, missing);
                    const price = Math.ceil(item.buyPrice * amount * 1.1);
                    if (count(ctx, kit.coins) < price) {
                        await bot.closeShop();
                        await earnSupplyCoins(ctx, price);
                        if (count(ctx, id) >= quantity) return;
                        await travelToShop(ctx, ...tile, 3);
                        const reopened = await bot.openShop(npc);
                        if (!reopened.success) throw new Error(reopened.message);
                    }
                    const entry = sdk.getState()?.shop.shopItems.find(item => item.id === id);
                    const before = count(ctx, id);
                    if (before >= quantity) return;
                    if (!entry?.count) throw new Error('Stock unavailable after earning coins.');
                    const result = await bot.buyFromShop(entry, Math.min(quantity - before, amount, entry.count));
                    auditEvent('check', 'upass-supply-purchase', { id, tile, obtained: count(ctx, id) - before,
                        quantity, outstanding: Math.max(0, quantity - count(ctx, id)), message: result.message });
                } catch (error) {
                    throwIfExecutionAborted();
                    auditEvent('setback', 'upass-supply-source', { id, tile, message: String(error) });
                    await bot.closeInterface();
                    throw error;
                } finally {
                    if (sdk.getState()?.shop.isOpen) await bot.closeShop();
                }
            },
        })),
    });
}

async function groundSupply(ctx: QuestContext, id: number, name: RegExp, sources: readonly Tile[]) {
    const life = ctx.sdk.getState()?.player?.lifeId;
    const result = await resolveItemSupply(ctx, {
        name: name.source, itemId: id, count: () => count(ctx, id),
        sources: sources.map(([x, z]) => ({
            id: `ground-${x}-${z}`,
            acquire: () => groundItem(ctx, name, x, z),
            recover: (error: unknown) => {
                if (!recoverableSupplyError(ctx, life, error)) return false;
                auditEvent('setback', 'upass-supply-ground', { id, x, z, message: String(error) });
                return true;
            },
        })),
    });
    requireEffect(!result.shortage, `Could not acquire the required ${name.source} (${id}).`);
}

function foodCount(ctx: QuestContext) {
    return ctx.sdk.getInventory().filter(item => food.test(item.name)).length;
}

async function stealBakeryFood(ctx: QuestContext, total: number) {
    const stands = [
        { from: [2666, 3310] as Tile, stall: [2667, 3310] as Tile },
        { from: [2654, 3312] as Tile, stall: [2655, 3311] as Tile },
    ];
    await travel(ctx, 2658, 3310, 5);
    let misses = 0;
    for (let attempt = 0; misses < 70 && foodCount(ctx) < total; attempt++) {
        if (ctx.sdk.getInventory().length >= 24) break;
        const p = position(ctx);
        if (p.hp < p.maxHp / 2) {
            if (!ctx.sdk.findInventoryItem(food)) break;
            await recoverHealth(ctx, Math.ceil(p.maxHp * 0.65));
        }
        const { from, stall } = stands[Math.floor(attempt / 5) % stands.length]!;
        await exactWalk(ctx, from);
        const loc = (await ctx.sdk.scanNearbyLocs(5)).find(loc => loc.id === 2561 && loc.x === stall[0] && loc.z === stall[1]);
        const option = loc?.optionsWithIndex.find(o => /steal/i.test(o.text));
        const before = foodCount(ctx);
        if (loc && option) await ctx.sdk.sendInteractLoc(loc.x, loc.z, loc.id, option.opIndex);
        // The bakery stall refills after eight ticks.
        await ctx.sdk.waitForTicks(9);
        if (foodCount(ctx) > before) {
            misses = 0;
            auditEvent('milestone', 'upass-supply-food', { stall, held: foodCount(ctx), target: total });
        } else misses++;
    }
}

async function stockFood(ctx: QuestContext, total: number) {
    if (foodCount(ctx) >= total) return;
    questPhase('upass-food', 'Stocking food for the Underground Pass');
    // Stealing from a stall can close the baker's shop to this player.
    const foodStock = [[329, chadwell], [2327, chadwell], [2142, chadwell],
        [1891, baker], [2309, baker], [1901, baker]] as const;
    const result = await resolveItemSupply(ctx, {
        name: 'Underground Pass meals', target: total, count: () => foodCount(ctx),
        sources: [
            { id: 'ardougne-bakery-stalls', acquire: () => stealBakeryFood(ctx, total) },
            ...foodStock.map(([id, merchant]) => ({
                id: `food-shop-${id}`,
                acquire: (missing: number) => purchase(ctx, id, count(ctx, id) + missing, [merchant]),
            })),
        ],
    });
    requireEffect(!result.shortage, `Underground Pass needs ${total} meals before entering. Acquired ${result.count}.`);
}

export async function prepareUndergroundPass(ctx: QuestContext, {
    preserve = [], meals: foodTarget = 14, includeBucket = true, bankSpareCoins = false,
}: { preserve?: readonly number[]; meals?: number; includeBucket?: boolean; bankSpareCoins?: boolean } = {}) {
    if (questSkill(ctx, 'Hitpoints') < 40 || questSkill(ctx, 'Attack') < 40 || questSkill(ctx, 'Strength') < 40
        || questSkill(ctx, 'Defence') < 40) {
        throw new Error('Underground Pass melee route needs 40 Hitpoints and 40 Attack, Strength, and Defence for the trapped crossings and quest fights.');
    }
    const protectedItem = (item: { id: number }) => keepId.has(item.id) || preserve.includes(item.id);
    const carried = ctx.sdk.getInventory().filter(protectedItem);
    const keep = new RegExp([...carried.map(item => itemNamed(item.name).source), food.source].join('|'), 'i');
    const tools = [
        { id: kit.bow, name: 'Shortbow', count: 1 }, { id: kit.arrows, name: 'Bronze arrow', count: 15 },
        { id: kit.rope, name: 'Rope', count: 3 },
        { id: kit.tinderbox, name: 'Tinderbox', count: 1 }, { id: kit.spade, name: 'Spade', count: 1 },
        { id: kit.bucket, name: 'Bucket', count: 1 },
    ].filter(tool => (includeBucket || tool.id !== kit.bucket) && !worn(ctx, tool.id));
    const surplusFood = (item: { name: string }) => food.test(item.name) && foodCount(ctx) > foodTarget;
    const travelSurplus = (item: { id: number; name: string }) => surplusFood(item) || (bankSpareCoins && item.id === kit.coins);
    const storedFood = [385, 1891, 379, 329, 2309, 1901];
    const beforeBank = () => exitWestArdougne(ctx);
    const weapon = meleeWeapon(ctx);
    const needed = tools.some(tool => count(ctx, tool.id) < tool.count) || !weapon || foodCount(ctx) < foodTarget;
    // Four free slots cover the entrance and bridge pickups. Later stages make room for their own items.
    if (needed || ctx.sdk.getInventory().length > 24) {
        const toolSlots = tools.reduce((slots, tool) => slots + (tool.id === kit.rope
            ? Math.max(0, tool.count - count(ctx, tool.id)) : Number(!count(ctx, tool.id))), 0);
        await prepareQuestStep(ctx, { bank, beforeBank, slots: Math.max(4, toolSlots + Number(!weapon)), keep,
            bankIfNeeded: needed ? surplusFood : travelSurplus, withdraw: [
            ...tools,
            ...(!weapon ? [{ ...weapons[0]!, count: 1 }] : []),
        ] });
        if (foodCount(ctx) < foodTarget || !meleeWeapon(ctx)) {
            await travelOutOfWestArdougne(ctx, ...bank, 3);
            const bankResult = await ctx.bot.openBank();
            requireEffect(bankResult.success, bankResult.message);
            try {
                await resolveItemSupply(ctx, {
                    name: 'Underground Pass banked melee weapon', count: () => Number(!!meleeWeapon(ctx)),
                    sources: weapons.map(weaponOption => ({
                        id: `bank-weapon-${weaponOption.id}`,
                        acquire: async () => {
                            const entry = ctx.sdk.getBankItems().find(item => item.id === weaponOption.id);
                            if (entry) await ctx.bot.withdrawItem(entry, 1, { asNote: false });
                        },
                    })),
                });
                await resolveItemSupply(ctx, {
                    name: 'Underground Pass banked meals', target: foodTarget, count: () => foodCount(ctx),
                    sources: storedFood.map(candidate => ({
                        id: `bank-food-${candidate}`,
                        acquire: async missing => {
                            const entry = ctx.sdk.getBankItems().find(item => item.id === candidate);
                            const amount = Math.min(missing, entry?.count ?? 0, 24 - ctx.sdk.getInventory().length);
                            if (entry && amount > 0) await ctx.bot.withdrawItem(entry, amount, { asNote: false });
                        },
                    })),
                });
            } finally {
                await ctx.bot.closeBank();
            }
        }
    }
    type Need = 'entry-kit' | 'shortbow' | 'arrows' | 'rope' | 'tinderbox' | 'spade' | 'bucket' | 'weapon' | 'food' | 'space';
    type EntrySource = RequirementSource<Need, () => Promise<void>>;
    let triedRopeSuppliers = false;
    const checks: Record<Need, () => boolean> = {
        'entry-kit': () => kitNeeds.every(goal => checks[goal]()),
        shortbow: () => !!held(ctx, kit.bow) || worn(ctx, kit.bow),
        arrows: () => count(ctx, kit.arrows) >= 15,
        rope: () => count(ctx, kit.rope) >= 3 || triedRopeSuppliers && count(ctx, kit.rope) >= 1,
        tinderbox: () => !!held(ctx, kit.tinderbox),
        spade: () => !!held(ctx, kit.spade),
        bucket: () => !includeBucket || !!held(ctx, kit.bucket),
        weapon: () => !!meleeWeapon(ctx),
        food: () => foodCount(ctx) >= foodTarget,
        space: () => ctx.sdk.getInventory().length <= 24,
    };
    const kitNeeds = ['shortbow', 'arrows', 'rope', 'tinderbox', 'spade', 'bucket', 'food', 'weapon', 'space'] as const;
    const sources: Record<Need, EntrySource> = {
        'entry-kit': { id: 'prepare-entry-kit', requires: kitNeeds, work: async () => {} },
        shortbow: { id: 'buy-shortbow', work: () => purchase(ctx, kit.bow, 1, [training, archery]) },
        arrows: { id: 'buy-bronze-arrows', work: () => purchase(ctx, kit.arrows, 15, [adventurer, kortan, training, archery]) },
        rope: {
            id: 'buy-rope', work: async () => {
                await purchase(ctx, kit.rope, 3, [adventurer, kortan, arhein]);
                triedRopeSuppliers = true;
            },
        },
        tinderbox: { id: 'buy-tinderbox', work: () => purchase(ctx, kit.tinderbox, 1, [adventurer, kortan, arhein, lumbridgeGeneral]) },
        spade: { id: 'pick-up-spade', work: () => groundSupply(ctx, kit.spade, /^spade$/i, [[2574, 3331]]) },
        bucket: { id: 'pick-up-bucket', work: () => groundSupply(ctx, kit.bucket, /^bucket$/i, [[2766, 3441], [3225, 3294], [3307, 3195]]) },
        weapon: {
            id: 'buy-melee-weapon', work: async () => {
                await resolveItemSupply(ctx, {
                    name: 'Underground Pass melee weapon', count: () => Number(!!meleeWeapon(ctx)),
                    sources: [
                        { id: 'training-shop-mithril-two-handed-sword', acquire: () => purchase(ctx, 1315, 1, [training]) },
                        { id: 'brian-steel-battleaxe', acquire: () => purchase(ctx, 1365, 1, [brian]) },
                    ],
                });
            },
        },
        food: { id: 'stock-meals', work: () => stockFood(ctx, foodTarget) },
        space: {
            id: 'bank-clutter', work: async () => {
                const protectedItems = ctx.sdk.getInventory().filter(protectedItem);
                const protect = new RegExp([...protectedItems.map(item => itemNamed(item.name).source), food.source].join('|'), 'i');
                await prepareQuestStep(ctx, { bank, beforeBank, slots: 4, keep: protect, bankIfNeeded: travelSurplus });
            },
        },
    };
    while (!checks['entry-kit']()) {
        throwIfExecutionAborted();
        const step = nextRequirement<Need, EntrySource>('entry-kit', { key: goal => goal, met: goal => checks[goal](), sources: goal => [sources[goal]] });
        if (!step) throw new Error('Could not resolve the Underground Pass entry kit.');
        auditEvent('decision', 'upass-entry-requirement', { path: step.path });
        await step.source.work();
        requireEffect(checks[step.goal](), `Underground Pass still needs ${step.goal} before entering.`);
    }
    await recoverHealth(ctx, Math.min(30, position(ctx).maxHp));
}

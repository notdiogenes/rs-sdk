import { auditEvent } from '../../../sdk/audit-trace';
import { resolveSkillDialogProduct } from '../../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { meleeWeaponScore } from '../../melee-equipment';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { createSupplyResolver } from '../supply-requirements';
import { questFood, questSkill } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { changeFloor, continueDialog, makeQuestBankSpace, openNearestQuestBank, prepareQuestStep, questLoc, questPhase, travel, walk,
    type QuestContext, type QuestStepSupplies } from './shared';
import { collectWool } from './wool';

export type Tile = readonly [number, number];
export const ikovItems = {
    lucienPendant: 86, armadylPendant: 87, boots: 88, wornBoots: 89, iceArrows: 78, shinyKey: 85,
    staff: 84, roots: 225, lights: [33, 594, 32],
    bows: [{ id: 857, ranged: 40 }, { id: 855, ranged: 40 }, { id: 861, ranged: 50 }, { id: 859, ranged: 50 }],
    throwingKnives: [863, 871, 864, 870],
};

export function ikovBowIds(ctx: QuestContext) {
    return ikovItems.bows.filter(bow => bow.ranged <= questSkill(ctx, 'Ranged')).map(bow => bow.id);
}

export function throwingKnivesHeld(ctx: QuestContext) {
    return [...ctx.sdk.getInventory(), ...ctx.sdk.getEquipment()]
        .filter(item => ikovItems.throwingKnives.includes(item.id))
        .reduce((total, item) => total + item.count, 0);
}

const bank: Tile = [2615, 3331];
const seersBank: Tile = [2725, 3493];
const westVarrockBank: Tile = [3185, 3436];
const westVarrockAnvilApproach: Tile = [3188, 3423];
const axeIds = [6739, 1359, 1357, 1355, 1361, 1353, 1349, 1351];
const rootSites = [[2908, 3291], [2822, 3288]] as const;
const hobgoblins = [122, 123];
const foodIds = [385, 373, 379, 329, 333, 361, 1891, 1893, 1895, 1901, 2309, 2142, 2140];
const keepTemple = /^(?:(?:lit )?(?:candle|torch)|knife|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|lever|(?:yew|magic) (?:shortbow|longbow)|limpwurt root|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const keepGathering = /^(?:coins|(?:lit |unlit )?(?:candle|torch)|tinderbox|.*pendant.*|boots of lightness|ice arrows|shiny key|staff of armadyl|limpwurt root|(?:yew|magic) (?:shortbow|longbow)|knife|bow string|unstrung yew shortbow|yew shortbow \(u\)|yew logs|.* axe|lever|lobster|swordfish|shark|salmon|trout|tuna|bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked meat|cooked chicken)$/i;
const coinSpots = [[2614, 3318], [2621, 3293], [2567, 3384], [2647, 3357]] as const;
const baker = { tile: [2654, 3311] as Tile, npc: /^baker$/i };
const adventurer = { tile: [2613, 3295] as Tile, npc: /^(?:aemad|kortan)$/i };
const arhein = { tile: [2803, 3430] as Tile, npc: /^arhein$/i };
const candleMaker = { tile: [2800, 3439] as Tile, npc: /^candle maker$/i };
const rawLights = [{ id: 36, lit: 33 }, { id: 596, lit: 594 }, { id: 38, lit: 32 }];
const knifeStock = 200;
const hammer = 2347;
const bronzeBar = 2349;
const ironBar = 2351;
const varrockGeneral = { tile: [3218, 3415] as Tile, npc: /^shop ?keeper$/i };
const keepKnives = /^(?:bronze|iron) (?:knife|knives)(?:\(p\))?$/i;
const keepQuestGear = new RegExp(keepTemple.source + '|' + keepKnives.source, 'i');
const keepPreparation = new RegExp(keepGathering.source + '|' + keepKnives.source, 'i');
const keepSmithing = new RegExp(keepPreparation.source.replace('limpwurt root|', '') +
    '|^(?:hammer|(?:copper|tin) ore|(?:bronze|iron) bar|(?:bronze|iron|steel|mithril|adamant|rune) pickaxe)$', 'i');
const rangedGear = [...ikovItems.bows.map(bow => bow.id), ...ikovItems.throwingKnives];

export function count({ sdk }: QuestContext, id: number) {
    return sdk.getInventory().filter(item => item.id === id).reduce((total, item) => total + item.count, 0);
}

export function has(ctx: QuestContext, id: number) {
    return count(ctx, id) > 0 || ctx.sdk.getEquipment().some(item => item.id === id && item.count > 0);
}

export function foodItem(item: { id: number; name: string }) {
    return foodIds.includes(item.id) || questFood.test(item.name) || /^chocolate slice$/i.test(item.name);
}

export async function equip(ctx: QuestContext, ids: readonly number[], equippedIds = ids) {
    if (ctx.sdk.getEquipment().some(item => equippedIds.includes(item.id) && item.count > 0)) return;
    const inventory = ctx.sdk.getInventory();
    const item = ids.flatMap(id => inventory.filter(entry => entry.id === id))[0];
    if (!item) throw new Error(`Missing Temple of Ikov equipment ${ids.join('/')}.`);
    const result = await ctx.bot.equipItem(item);
    if (!result.success || !ctx.sdk.getEquipment().some(entry => equippedIds.includes(entry.id) && entry.count > 0)) {
        throw new Error(`Could not equip ${item.name}: ${result.message}`);
    }
}

const food = (ctx: QuestContext) => ctx.sdk.getInventory().filter(foodItem).length;
const free = (ctx: QuestContext) => 28 - ctx.sdk.getInventory().length;
const phase = (name: string, label: string) => questPhase('temple-of-ikov-' + name, label);

async function coins(ctx: QuestContext, target: number) {
    await ensureQuestCoins(ctx, target, { bank: 'nearest', keep: keepPreparation }, coinSpots);
}

async function buy(ctx: QuestContext, shop: { tile: Tile; npc: RegExp }, id: number, target: number, budget: number, polls = 8) {
    if (count(ctx, id) >= target) return;
    await coins(ctx, budget * (target - count(ctx, id)));
    await travel(ctx, ...shop.tile, 3);
    const opened = await ctx.bot.openShop(shop.npc);
    if (!opened.success) throw new Error(opened.message);
    try {
        for (let poll = 0; poll < polls && count(ctx, id) < target; poll++) {
            const stock = ctx.sdk.getState()?.shop.shopItems.find(item => item.id === id);
            if (!stock || stock.buyPrice > budget) break;
            if (stock.count <= 0) {
                phase('shop-restock', `Wait for item ${id} to restock`);
                await ctx.sdk.waitForTicks(20);
                continue;
            }
            const before = count(ctx, id);
            const result = await ctx.bot.buyFromShop(stock, Math.min(stock.count, target - before, 10));
            const after = count(ctx, id);
            auditEvent('check', 'ikov-shop-supply', { id, before, after, target, result });
            if (after <= before) break;
        }
    } finally {
        await ctx.bot.closeShop();
    }
}

async function getLight(ctx: QuestContext) {
    if (ikovItems.lights.some(id => count(ctx, id))) return;
    phase('light', 'Get and light a candle for the cellar');
    const lightBudget = Number(!rawLights.some(item => count(ctx, item.id))) * 8 + Number(!count(ctx, 590)) * 8;
    if (lightBudget) await coins(ctx, lightBudget);
    if (!rawLights.some(item => count(ctx, item.id))) await buy(ctx, candleMaker, 36, 1, 8);
    if (!count(ctx, 590)) await buy(ctx, arhein, 590, 1, 8);
    const light = rawLights.find(item => count(ctx, item.id));
    const unlit = ctx.sdk.getInventory().find(item => item.id === light?.id);
    const tinderbox = ctx.sdk.getInventory().find(item => item.id === 590);
    if (!light || !unlit || !tinderbox) throw new Error('Could not obtain a light source and tinderbox.');
    const action = await ctx.sdk.sendUseItemOnItem(tinderbox.slot, unlit.slot);
    await ctx.sdk.waitForCondition(() => count(ctx, light.lit) > 0, 5_000);
    auditEvent('check', 'ikov-light-lit', { itemId: light.lit, action });
}

async function gatherFood(ctx: QuestContext, target: number) {
    if (food(ctx) >= target) return;
    phase('food', 'Collect food for the temple');
    try {
        await buy(ctx, baker, 2309, count(ctx, 2309) + target - food(ctx), 24, 16);
    } catch (error) {
        throwIfExecutionAborted();
        if (ctx.sdk.getState()?.player?.isDead !== false) throw error;
        auditEvent('setback', 'ikov-bakery-unavailable', { reason: String(error), food: food(ctx), target });
    }
    if (food(ctx) < target) {
        await travel(ctx, 2669, 3310, 2);
        for (let poll = 0; poll < 24 && food(ctx) < target; poll++) {
            const stall = (await ctx.sdk.scanNearbyLocs(10)).find(loc => loc.id === 2561 && loc.reachable !== false);
            const steal = stall?.optionsWithIndex.find(option => /steal/i.test(option.text));
            if (stall && steal) {
                const before = food(ctx);
                const action = await ctx.bot.interactLoc(stall, steal.opIndex);
                auditEvent('check', 'ikov-food-stall', { tile: [stall.x, stall.z], gained: food(ctx) - before, target, action });
                if (food(ctx) === before && ctx.sdk.getState()?.player?.combat.inCombat) break;
            }
            if (food(ctx) < target) await ctx.sdk.waitForTicks(4);
        }
    }
    if (food(ctx) < target) await buy(ctx, adventurer, 2142, count(ctx, 2142) + target - food(ctx), 8, target * 5 + 4);
    if (food(ctx) < target) throw new Error(`Temple of Ikov needs ${target} food items and has ${food(ctx)}.`);
}

async function healTo(ctx: QuestContext, minimum: (max: number) => number, fill: () => Promise<void>) {
    let failures = 0;
    while (true) {
        const p = ctx.sdk.getState()?.player;
        if (!p || p.isDead) throw new Error('Lost the character while resupplying for Temple of Ikov.');
        if (p.hp >= minimum(p.maxHp)) return;
        if (!food(ctx)) await fill();
        const meal = ctx.sdk.getInventory().find(foodItem);
        if (!meal) throw new Error('No food is available to recover Hitpoints.');
        const result = await ctx.bot.eatFood(meal);
        if (result.success) failures = 0;
        else {
            throwIfExecutionAborted();
            auditEvent('setback', 'ikov-eat-retry', { id: meal.id, hp: p.hp, result });
            if (++failures >= 3) throw new Error(result.message);
        }
        await ctx.sdk.waitForTicks(3);
    }
}

async function withdrawIkovSupply(ctx: QuestContext, ids: readonly number[], desired: number, held: () => number,
    reserve = 0, stackable = false) {
    const { bot, sdk } = ctx;
    for (const stock of sdk.getBankItems().filter(item => ids.includes(item.id))) {
        const room = free(ctx) - reserve;
        const capacity = stackable && (room > 0 || count(ctx, stock.id)) ? stock.count : room;
        const amount = Math.min(stock.count, desired - held(), capacity);
        if (desired <= held()) break;
        if (amount <= 0) continue;
        const before = count(ctx, stock.id);
        const result = await bot.withdrawItem(stock, amount, { asNote: false });
        auditEvent('check', 'ikov-bank-supply', { id: stock.id, before, after: count(ctx, stock.id), amount, result });
    }
}

export async function withdrawIkovTrainingKnives(ctx: QuestContext, target: number) {
    const { sdk } = ctx;
    const held = () => throwingKnivesHeld(ctx);
    const bankHasKnives = () => sdk.getBankItems().some(item => ikovItems.throwingKnives.includes(item.id) && item.count > 0);
    await openNearestQuestBank(ctx);
    try {
        if (!bankHasKnives()) return false;
        const before = held();
        const { keep, bankIfNeeded } = smithingBank(ctx);
        await makeQuestBankSpace(ctx, 1, keep, undefined, bankIfNeeded);
        await withdrawIkovSupply(ctx, ikovItems.throwingKnives, target, held, 0, true);
        return held() > before && bankHasKnives();
    } finally {
        await ctx.bot.closeBank();
    }
}

export async function stockWarriorFood(ctx: QuestContext, extra: boolean, useBank = false) {
    phase('warrior-food', 'Heal and restock before facing the Fire Warrior');
    const target = extra ? 20 : 6;
    const slots = (extra ? target : 4) + 1 - food(ctx);
    if (free(ctx) < slots || (useBank && food(ctx) < target && free(ctx) > 1)) {
        await openNearestQuestBank(ctx);
        try {
            const bootsReady = has(ctx, ikovItems.boots) || has(ctx, ikovItems.wornBoots);
            const cellarTool = (item: { id: number }) => bootsReady &&
                (item.id === 946 || rawLights.some(light => item.id === light.id || item.id === light.lit));
            await makeQuestBankSpace(ctx, slots, keepQuestGear, foodItem, item =>
                cellarTool(item) || (item.id === ikovItems.roots && !ctx.sdk.getInventory().some(cellarTool)));
            if (useBank) await withdrawIkovSupply(ctx, foodIds, target, () => food(ctx), 1);
        } finally {
            await ctx.bot.closeBank();
        }
    }
    const meals = Math.min(target, food(ctx) + free(ctx) - 1);
    if (meals < 4) throw new Error('Need space for four meals and shop coins before facing the Fire Warrior.');
    async function fill() {
        if (food(ctx) >= meals) return;
        const cakes = Math.min(3, count(ctx, 1891) + meals - food(ctx));
        try {
            await buy(ctx, baker, 1891, cakes, 100, 1);
        } catch (error) {
            throwIfExecutionAborted();
            if (ctx.sdk.getState()?.player?.isDead !== false) throw error;
            auditEvent('setback', 'ikov-warrior-cakes-unavailable', { reason: String(error) });
        }
        await gatherFood(ctx, meals);
    }
    const before = ctx.sdk.getState()?.player?.hp;
    await healTo(ctx, max => Math.ceil(max * 0.9), fill);
    await fill();
    auditEvent('check', 'ikov-warrior-food-ready', { before, after: ctx.sdk.getState()?.player?.hp, meals: food(ctx) });
}

function betterRootWeapon<T extends { name: string }>(ctx: QuestContext, items: readonly T[]) {
    const worn = ctx.sdk.getEquipment().find(item => item.slot === 3);
    const attack = questSkill(ctx, 'Attack');
    const current = worn && !rangedGear.includes(worn.id)
        ? meleeWeaponScore(worn.name, attack) ?? (axeIds.includes(worn.id) ? 0 : Infinity) : 0;
    return items.flatMap(item => {
        const score = meleeWeaponScore(item.name, attack);
        return score !== undefined && score > current ? [{ item, score }] : [];
    }).sort((a, b) => b.score - a.score)[0]?.item;
}

async function equipRootWeapon(ctx: QuestContext) {
    const upgrade = betterRootWeapon(ctx, ctx.sdk.getInventory());
    if (upgrade) {
        const previous = ctx.sdk.getEquipment().find(item => item.slot === 3)?.name;
        const result = await ctx.bot.equipItem(upgrade);
        const equipped = ctx.sdk.getEquipment().some(item => item.slot === 3 && item.id === upgrade.id);
        auditEvent(equipped ? 'check' : 'setback', 'ikov-root-weapon', { item: upgrade.name, previous, equipped, result });
    }
}

export async function putAwayWarriorWeapon(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const ranged = sdk.getEquipment().find(item => rangedGear.includes(item.id));
    if (ranged) {
        const removed = await bot.unequipItem(ranged);
        if (!removed.success) throw new Error(`Could not put away ${ranged.name}: ${removed.message}`);
    }
}

async function gatherRoots(ctx: QuestContext, target: number, meals: number) {
    if (count(ctx, ikovItems.roots) >= target) return;
    const { bot, sdk } = ctx;
    await putAwayWarriorWeapon(ctx);
    await equipRootWeapon(ctx);
    if (!sdk.getEquipment().some(item => item.slot === 3) && axeIds.some(id => count(ctx, id))) await equip(ctx, axeIds);
    const resupply = async () => {
        await healTo(ctx, max => Math.ceil(max * 0.5), () => gatherFood(ctx, meals));
        await gatherFood(ctx, meals);
    };
    const waitForCombatUpdate = async () => {
        const tick = sdk.getState()!.tick;
        await sdk.waitForCondition(next => next.tick >= tick + 3);
    };
    for (const site of rootSites) {
        phase('limpwurt-roots', 'Collect limpwurt root drops from hobgoblins');
        try {
            await travel(ctx, site[0], site[1], 3);
        } catch (error) {
            throwIfExecutionAborted();
            if (sdk.getState()?.player?.isDead !== false) throw error;
            auditEvent('setback', 'ikov-root-source-unreachable', { site, reason: String(error) });
            continue;
        }
        const life = sdk.getState()?.player?.lifeId;
        let idle = 0;
        let engagements = 0;
        while (count(ctx, ikovItems.roots) < target && idle < 18 && engagements < 145) {
            const p = sdk.getState()?.player;
            if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost the character while collecting limpwurt roots.');
            if (p.hp < Math.ceil(p.maxHp * 0.6)) {
                const meal = sdk.getInventory().find(foodItem);
                if (meal) await bot.eatFood(meal);
                else if (p.hp <= Math.max(12, Math.ceil(p.maxHp * 0.2))) {
                    auditEvent('setback', 'ikov-root-retreat', { site, hp: p.hp, roots: count(ctx, ikovItems.roots) });
                    await resupply();
                    await travel(ctx, site[0], site[1], 3);
                    idle = 0;
                    continue;
                }
            }
            const state = sdk.getState();
            const combat = state?.player?.combat;
            const engaged = combat?.inCombat && combat.targetType === 'npc' &&
                state?.nearbyNpcs.some(npc => hobgoblins.includes(npc.id) && npc.index === combat.targetIndex && npc.hp !== 0);
            if (engaged) {
                await waitForCombatUpdate();
                continue;
            }
            const drops = (await sdk.scanGroundItems(12)).filter(item => item.reachable !== false);
            const drop = drops.find(item => item.id === ikovItems.roots);
            if (drop) {
                const before = count(ctx, ikovItems.roots);
                const pickup = await bot.pickupItem(drop);
                const after = count(ctx, ikovItems.roots);
                auditEvent('check', 'ikov-limpwurt-drop', { itemId: drop.id, tile: [drop.x, drop.z], before, after, target, pickup });
                if (after > before) {
                    idle = 0;
                    continue;
                }
            }
            const weapon = free(ctx) > target - count(ctx, ikovItems.roots) ? betterRootWeapon(ctx, drops) : undefined;
            if (weapon) {
                const pickup = await bot.pickupItem(weapon);
                if (pickup.success) await equipRootWeapon(ctx);
            }
            const cash = drops.find(item => item.id === 995);
            if (cash && (count(ctx, 995) || free(ctx) > target - count(ctx, ikovItems.roots))) await bot.pickupItem(cash);
            const nearby = sdk.getNearbyNpcs();
            const targetNpc = nearby.filter(npc => hobgoblins.includes(npc.id) && npc.reachable !== false && !npc.inCombat && npc.hp !== 0)
                .sort((a, b) => a.id - b.id || a.distance - b.distance)[0];
            if (targetNpc) {
                engagements++;
                const action = await bot.attack(targetNpc, 3_000);
                auditEvent(action.success ? 'check' : 'setback', 'ikov-root-attack', {
                    site, index: targetNpc.index, weapon: sdk.getEquipment().find(item => item.slot === 3)?.name,
                    roots: count(ctx, ikovItems.roots), target, action,
                });
                idle = action.success ? 0 : idle + 1;
            } else idle++;
            await waitForCombatUpdate();
        }
        if (count(ctx, ikovItems.roots) >= target) return;
        await gatherFood(ctx, meals);
    }
    throw new Error(`Temple of Ikov obtained ${count(ctx, ikovItems.roots)} of ${target} limpwurt roots.`);
}

const trees = [
    { tile: [2629, 3347] as Tile, ids: [1276, 1277, 1278, 1279, 1280], log: 1511, woodcutting: 1, short: 5, long: 10, name: 'Tree' },
    { tile: [2631, 3346] as Tile, ids: [1281], log: 1521, woodcutting: 15, short: 20, long: 25, name: 'Oak' },
    { tile: [2597, 3324] as Tile, ids: [1308], log: 1519, woodcutting: 30, short: 35, long: 40, name: 'Willow' },
    { tile: [2727, 3501] as Tile, ids: [1307], log: 1517, woodcutting: 45, short: 50, long: 55, name: 'Maple tree' },
] as const;
const yew = { tile: [2714, 3459] as Tile, ids: [1309], log: 1515 };

async function fletchLog(ctx: QuestContext, id: number, product: string) {
    const { sdk, bot } = ctx;
    await bot.dismissBlockingUI();
    const log = sdk.getInventory().find(item => item.id === id);
    const knife = sdk.getInventory().find(item => item.id === 946);
    if (!log || !knife) throw new Error('The log or knife is missing for Fletching.');
    const before = count(ctx, id);
    const action = await sdk.sendUseItemOnItem(knife.slot, log.slot);
    if (!action.success) return false;
    const option = () => resolveSkillDialogProduct(sdk.getDialog()?.options ?? [], product);
    await sdk.waitForCondition(() => !!option(), 4_000, { expectedTimeout: true }).catch(() => null);
    const chosen = option();
    if (!chosen) return false;
    await sdk.sendClickDialog(chosen.index);
    await sdk.waitForCondition(() => count(ctx, id) < before, 6_000, { expectedTimeout: true }).catch(() => null);
    return count(ctx, id) < before;
}

async function cutLogs(ctx: QuestContext, tree: { tile: Tile; ids: readonly number[]; log: number }, desired: number) {
    const { sdk, bot } = ctx;
    await travel(ctx, ...tree.tile, 4);
    let misses = 0;
    while (count(ctx, tree.log) < desired) {
        const target = (await sdk.scanNearbyLocs(12)).filter(loc => tree.ids.includes(loc.id) && loc.reachable !== false)
            .sort((a, b) => a.distance - b.distance)[0];
        const before = count(ctx, tree.log);
        const cut = target && await bot.chopTree(target);
        if (count(ctx, tree.log) > before) misses = 0;
        else {
            throwIfExecutionAborted();
            if (++misses >= 10) throw new Error(`Could not cut logs ${tree.log} near ${tree.tile.join(', ')}: ${cut?.message ?? 'no reachable tree'}`);
            await sdk.waitForTicks(5);
        }
    }
}

async function trainBowSkills(ctx: QuestContext) {
    let previousTier = -1;
    while (questSkill(ctx, 'Woodcutting') < 60 || questSkill(ctx, 'Fletching') < 65) {
        const woodcutting = questSkill(ctx, 'Woodcutting');
        const fletching = questSkill(ctx, 'Fletching');
        const tree = trees.findLast(tier => woodcutting >= tier.woodcutting && fletching >= tier.short) ?? trees[0];
        const storage = tree.log === 1517 ? seersBank : bank;
        if (free(ctx) < 10) await prepareQuestStep(ctx, { bank: storage, keep: keepGathering, slots: 20 });
        if (tree.log !== previousTier) {
            questPhase('temple-of-ikov-train-bow-skills', { woodcutting, fletching, tree: tree.name }, 'Train Woodcutting and Fletching for a yew bow');
            previousTier = tree.log;
        }
        const trainingLog = () => ctx.sdk.getInventory().find(item => trees.some(tier => tier.log === item.id));
        const logs = trainingLog();
        if (!logs) {
            await cutLogs(ctx, tree, Math.min(20, free(ctx) - 1));
        }
        let misses = 0;
        while (questSkill(ctx, 'Fletching') < 65) {
            const log = trainingLog();
            if (!log) break;
            const tier = trees.find(entry => entry.log === log.id);
            if (!tier) break;
            const level = questSkill(ctx, 'Fletching');
            const product = level >= tier.long ? 'longbow' : level >= tier.short ? 'shortbow' : 'arrow shaft';
            if (await fletchLog(ctx, log.id, product)) misses = 0;
            else if (++misses >= 3) throw new Error(`Could not confirm Fletching progress with ${log.name}.`);
            else await ctx.sdk.waitForTicks(3);
        }
        if (questSkill(ctx, 'Fletching') >= 65 && questSkill(ctx, 'Woodcutting') < 60) {
            await prepareQuestStep(ctx, { bank: storage, keep: keepGathering, slots: 24 });
        }
    }
}

async function trainCraftingForFlax(ctx: QuestContext) {
    if (questSkill(ctx, 'Crafting') >= 10) return;
    const { bot, sdk } = ctx;
    phase('train-crafting', 'Shear sheep and spin wool until flax can be spun');
    if (!has(ctx, 1735)) {
        await buy(ctx, { tile: [3211, 3246], npc: /^shop (?:keeper|assistant)$/i }, 1735, 1, 10);
        if (!has(ctx, 1735)) throw new Error('Could not obtain shears for Crafting training.');
    }
    const keep = new RegExp(keepGathering.source.replace('coins|', 'coins|shears|wool|'), 'i');
    while (questSkill(ctx, 'Crafting') < 10) {
        const batch = 16;
        await prepareQuestStep(ctx, { bank: [3092, 3243], keep, slots: Math.max(0, batch - count(ctx, 1737)) });
        await travel(ctx, 3198, 3265, 6);
        await collectWool(ctx, batch + count(ctx, 1759));
        await travel(ctx, 3209, 3213, 0, 1);
        const wheel = await questLoc(ctx, /^spinning wheel$/i);
        while (questSkill(ctx, 'Crafting') < 10) {
            const wool = sdk.getInventory().find(item => item.id === 1737);
            if (!wool) break;
            const before = count(ctx, 1737);
            const action = await bot.useItemOnLoc(wool, wheel);
            if (count(ctx, 1737) === before) await sdk.waitForCondition(() => count(ctx, 1737) < before, 6_000);
            auditEvent('check', 'ikov-spun-wool', { level: questSkill(ctx, 'Crafting'), action });
            await sdk.waitForTicks(3);
        }
    }
}

async function getBowString(ctx: QuestContext) {
    if (has(ctx, 1777)) return;
    const { sdk, bot } = ctx;
    await trainCraftingForFlax(ctx);
    await prepareQuestStep(ctx, { bank: seersBank, keep: keepGathering, slots: 3 });
    phase('bow-flax', 'Pick flax and spin it into a bow string');
    if (!count(ctx, 1779)) {
        await travel(ctx, 2742, 3444, 3);
        for (let poll = 0; poll < 16 && !count(ctx, 1779); poll++) {
            const plant = (await sdk.scanNearbyLocs(10)).find(loc => loc.id === 2646 && loc.reachable !== false);
            const pick = plant?.optionsWithIndex.find(option => /^pick$/i.test(option.text));
            if (plant && pick) {
                await sdk.sendInteractLoc(plant.x, plant.z, plant.id, pick.opIndex);
                await sdk.waitForCondition(() => count(ctx, 1779) > 0, 4_000, { expectedTimeout: true }).catch(() => null);
            }
            if (!count(ctx, 1779)) await sdk.waitForTicks(3);
        }
    }
    const flax = sdk.getInventory().find(item => item.id === 1779);
    if (!flax) throw new Error('Could not pick flax near Seers’ Village.');
    await travel(ctx, 2712, 3471, 1, 1);
    const wheel = await questLoc(ctx, /^spinning wheel$/i);
    const spun = await bot.useItemOnLoc(flax, wheel);
    if (!count(ctx, 1777)) await sdk.waitForCondition(() => count(ctx, 1777) > 0, 6_500);
    auditEvent('check', 'ikov-bow-string-spun', { spun, count: count(ctx, 1777) });
    await sdk.waitForTicks(3);
    await changeFloor(ctx, 'down', 2715, 3470, 3);
}

async function craftBow(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    phase('bow', 'Make a yew shortbow for the ice arrows');
    if (!has(ctx, 68)) {
        if (!has(ctx, 1515) || questSkill(ctx, 'Fletching') < 65) {
            if (!axeIds.some(id => has(ctx, id))) {
                await buy(ctx, adventurer, 1349, 1, 85);
                if (!axeIds.some(id => has(ctx, id))) throw new Error('No axe available to source a yew bow.');
            }
            if (!sdk.getEquipment().some(item => item.slot === 3)) await equip(ctx, axeIds);
            await trainBowSkills(ctx);
            if (!count(ctx, 1515)) {
                await prepareQuestStep(ctx, { bank: seersBank, keep: keepGathering, slots: 4 });
                await cutLogs(ctx, yew, 1);
            }
        }
        if (!await fletchLog(ctx, 1515, 'shortbow')) throw new Error('Could not fletch an unstrung yew shortbow.');
        await sdk.waitForCondition(() => count(ctx, 68) > 0, 6_000);
    }
    await getBowString(ctx);
    const string = sdk.getInventory().find(item => item.id === 1777);
    const bow = sdk.getInventory().find(item => item.id === 68);
    if (!string || !bow) throw new Error('The unstrung bow or bowstring is missing.');
    const action = await sdk.sendUseItemOnItem(string.slot, bow.slot);
    await sdk.waitForCondition(() => count(ctx, 857) > 0, 6_000);
    auditEvent('milestone', 'ikov-bow-crafted', { id: 857, count: count(ctx, 857), action });
}

type KnifeRequirement = 'knives' | 'smithing-7' | 'hammer' | 'bronze-bars' | 'iron-bars';
type KnifeSource = RequirementSource<KnifeRequirement, () => Promise<void>>;

function smithingBank(ctx: QuestContext): QuestStepSupplies {
    return { bank: westVarrockBank, keep: keepSmithing, bankIfNeeded: item => foodItem(item) && food(ctx) > 4 };
}

export async function ensureIkovKnives(ctx: QuestContext, target = knifeStock) {
    const remaining = () => Math.max(0, target - throwingKnivesHeld(ctx));
    if (!remaining()) return;

    const bank = smithingBank(ctx);
    const { ensureBronzeBar, observeBank } = createSupplyResolver(ctx, {
        withdraw: (supplies, slots, withdrawAny, visit) => prepareQuestStep(ctx, {
            ...bank, slots, withdraw: supplies, withdrawAny, ...visit,
        }),
    });
    await prepareQuestStep(ctx, { ...bank, slots: 8, observeBank, withdraw: [
        { id: hammer, name: 'Hammer', count: 1 },
    ] });
    const barBatch = () => Math.min(8, Math.ceil(remaining() / 5));
    let ironBankExhausted = false;
    const met = (goal: KnifeRequirement) => {
        switch (goal) {
            case 'knives': return remaining() === 0;
            case 'smithing-7': return questSkill(ctx, 'Smithing') >= 7;
            case 'hammer': return count(ctx, hammer) > 0;
            case 'bronze-bars': return count(ctx, bronzeBar) > 0;
            case 'iron-bars': return count(ctx, ironBar) > 0;
        }
    };

    async function smith(product: string, bar: number, produced: number, done: () => boolean) {
        await travel(ctx, ...westVarrockAnvilApproach, 0);
        let missed = 0;
        while (!done() && count(ctx, bar) > 0) {
            await ctx.sdk.waitForTicks(2);
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            const before = count(ctx, produced);
            const action = await ctx.bot.smithAtAnvil(product);
            const after = count(ctx, produced);
            auditEvent('check', 'ikov-smithing', { product, before, after, smithing: questSkill(ctx, 'Smithing'), action });
            if (after > before) missed = 0;
            else if (++missed >= 3) throw new Error(`Could not smith ${product}: ${action.message}`);
        }
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }

    function sources(goal: KnifeRequirement): KnifeSource[] {
        switch (goal) {
            case 'knives':
                return [
                    ...(questSkill(ctx, 'Smithing') >= 22 && (!ironBankExhausted || count(ctx, ironBar)) ? [{
                        id: 'smith-iron-knives', requires: ['hammer', 'iron-bars'] as const,
                        work: () => smith('iron throwing knives', ironBar, 863, () => !remaining()),
                    }] : []),
                    { id: 'smith-bronze-knives', requires: ['hammer', 'smithing-7', 'bronze-bars'],
                        work: () => smith('bronze throwing knives', bronzeBar, 864, () => !remaining()) },
                ];
            case 'smithing-7':
                return [{ id: 'smith-bronze-daggers', requires: ['hammer', 'bronze-bars'],
                    work: () => smith('bronze dagger', bronzeBar, 1205, () => met('smithing-7')) }];
            case 'hammer':
                return [{ id: 'buy-hammer', work: async () => {
                    await ensureQuestCoins(ctx, 15, bank, [], { revisitSources: true });
                    await buy(ctx, varrockGeneral, hammer, 1, 15);
                } }];
            case 'bronze-bars':
                return [{ id: 'source-bronze-bars', work: async () => {
                    const batch = barBatch();
                    const slots = [436, 438].reduce((total, id) => total + Math.max(0, batch - count(ctx, id)), 0);
                    await prepareQuestStep(ctx, { ...bank, slots, observeBank });
                    await ensureBronzeBar(batch);
                } }];
            case 'iron-bars':
                return [{ id: 'withdraw-iron-bars', work: async () => {
                    const batch = barBatch();
                    await prepareQuestStep(ctx, { ...bank, slots: batch,
                        withdraw: [{ id: ironBar, name: 'Iron bar', count: batch }], observeBank });
                    ironBankExhausted = count(ctx, ironBar) < batch;
                } }];
        }
    }

    const progress = () => [remaining(), questSkill(ctx, 'Smithing'), count(ctx, bronzeBar),
        count(ctx, ironBar), count(ctx, hammer), ironBankExhausted].join(':');
    while (remaining()) {
        throwIfExecutionAborted();
        const step = nextRequirement<KnifeRequirement, KnifeSource>('knives', { key: goal => goal, met, sources });
        if (!step) throw new Error(`No source for the remaining ${remaining()} Temple of Ikov throwing knives.`);
        const before = progress();
        phase('throwing-knives', `Prepare throwing knives (${target - remaining()}/${target})`);
        auditEvent('decision', 'ikov-knife-source', { path: step.path, remaining: remaining() });
        await step.source.work();
        if (before === progress()) throw new Error(`No progress preparing Temple of Ikov knives at ${step.source.id}.`);
    }
    auditEvent('milestone', 'ikov-knives-ready', { knives: throwingKnivesHeld(ctx) });
}

export async function lightenForBridge(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const required = [86, 87, 88, 89, 78, 225, 85, 84, 83, ...rangedGear];
    phase('lighten-pack', 'Bank extra weight before crossing the bridge');
    await openNearestQuestBank(ctx);
    async function deposit(item: ReturnType<typeof sdk.getInventory>[number]) {
        const before = count(ctx, item.id);
        const result = await bot.depositItem(item, item.count);
        if (!result.success || count(ctx, item.id) >= before) throw new Error(`Could not bank ${item.name} before the bridge.`);
    }
    try {
        for (const item of sdk.getInventory().filter(entry => !required.includes(entry.id) && !foodItem(entry))) await deposit(item);
        for (const worn of sdk.getEquipment().filter(item => !required.includes(item.id))) {
            await bot.closeBank();
            const removed = await bot.unequipItem(worn);
            if (!removed.success) throw new Error(removed.message);
            const opened = await bot.openBank();
            if (!opened.success) throw new Error(opened.message);
            const item = sdk.getInventory().find(entry => entry.id === worn.id);
            if (item) await deposit(item);
        }
        while ((sdk.getState()?.player?.runWeight ?? 0) >= 0 && food(ctx) > 3) {
            const item = sdk.getInventory().find(foodItem);
            if (!item) break;
            await deposit(item);
            await sdk.waitForTicks(2);
        }
    } finally {
        if (sdk.isBankOpen()) await bot.closeBank();
    }
    await sdk.waitForTicks(2);
    const weight = sdk.getState()?.player?.runWeight;
    auditEvent('check', 'ikov-bridge-loadout', { weight, food: food(ctx) });
    if (weight === undefined || weight >= 0) throw new Error('Could not assemble a negative-weight bridge loadout.');
}

export async function ensureIkovSupplies(ctx: QuestContext, { beforeWarrior, needsRoots, leaveTemple, useKnives = false }: {
    beforeWarrior: boolean; needsRoots: boolean; leaveTemple: () => Promise<void>; useKnives?: boolean;
}) {
    const { sdk, bot } = ctx;
    const bows = useKnives ? [] : ikovBowIds(ctx);
    const needsWeapon = () => beforeWarrior && !bows.some(id => has(ctx, id)) && throwingKnivesHeld(ctx) < knifeStock;
    const needsBow = () => needsWeapon() && bows.length > 0 && !throwingKnivesHeld(ctx);
    const needsBoots = () => beforeWarrior && ![ikovItems.boots, ikovItems.wornBoots].some(id => has(ctx, id));
    const needsLight = () => needsBoots() && !ikovItems.lights.some(id => count(ctx, id));
    const needsKnife = () => (needsBoots() || needsBow()) && !count(ctx, 946);
    const roots = needsRoots ? 20 : 0;
    const meals = count(ctx, 385) >= 3 ? 3 : 4;
    const slots = beforeWarrior ? 1 : needsRoots ? 0 : 2;
    const ready = !needsWeapon() && !needsLight() && !needsKnife() && count(ctx, ikovItems.roots) >= roots && food(ctx) >= meals;
    if (ready && free(ctx) >= slots) return;
    const p = sdk.getState()?.player;
    const [campX, campZ] = rootSites[0];
    const missingRoots = roots - count(ctx, ikovItems.roots);
    if (!beforeWarrior && missingRoots > 0 && food(ctx) >= meals && free(ctx) > missingRoots &&
        p?.level === 0 && Math.max(Math.abs(p.worldX - campX), Math.abs(p.worldZ - campZ)) <= 12) {
        await gatherRoots(ctx, roots, meals);
        await gatherFood(ctx, meals);
        return;
    }
    await leaveTemple();
    phase('supplies', 'Check banked supplies and make backpack space');
    if (ready) {
        await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots });
        return;
    }
    const preparationSlots = () => 1 + Number(needsWeapon()) + 2 * Number(needsLight()) + Number(needsKnife());
    let bankedRootsRemain = false;
    await openNearestQuestBank(ctx);
    try {
        await makeQuestBankSpace(ctx, preparationSlots(), keepPreparation);
        if (needsWeapon() && bows.length) await withdrawIkovSupply(ctx, bows, 1, () => Number(bows.some(id => has(ctx, id))));
        if (needsWeapon()) await withdrawIkovSupply(ctx, ikovItems.throwingKnives, knifeStock, () => throwingKnivesHeld(ctx), 1, true);
        if (needsLight()) await withdrawIkovSupply(ctx, ikovItems.lights, 1, () => Number(!needsLight()));
        if (needsLight()) {
            await withdrawIkovSupply(ctx, rawLights.map(light => light.id), 1, () => Number(rawLights.some(light => count(ctx, light.id))));
            await withdrawIkovSupply(ctx, [590], 1, () => count(ctx, 590));
        }
        if (needsKnife()) await withdrawIkovSupply(ctx, [946], 1, () => count(ctx, 946));
        if (needsBow()) {
            for (const id of [68, 1515, 1777]) await withdrawIkovSupply(ctx, [id], 1, () => count(ctx, id));
        }
        if (needsBow() || roots > count(ctx, ikovItems.roots)) {
            await withdrawIkovSupply(ctx, axeIds, 1, () => Number(axeIds.some(id => has(ctx, id))));
        }
        if (missingRoots > 0) {
            for (const item of sdk.getInventory().filter(foodItem)) {
                if (food(ctx) <= meals || free(ctx) >= missingRoots + 1) break;
                const stored = await bot.depositItem(item, item.count);
                if (!stored.success) throw new Error(`Could not store excess food before collecting roots: ${stored.message}`);
            }
        }
        const reserve = needsWeapon() || needsLight() || needsKnife() ? preparationSlots() : 0;
        if (!needsWeapon() || needsBow()) {
            await withdrawIkovSupply(ctx, [ikovItems.roots], roots, () => count(ctx, ikovItems.roots), reserve);
        }
        await withdrawIkovSupply(ctx, foodIds, meals, () => food(ctx), reserve);
        const outstandingRoots = roots - count(ctx, ikovItems.roots);
        if (outstandingRoots > 0) {
            const stock = sdk.getBankItems().filter(item => item.count > 0);
            bankedRootsRemain = stock.some(item => item.id === ikovItems.roots);
            const weapon = betterRootWeapon(ctx, stock);
            if (weapon && count(ctx, weapon.id) === 0) {
                const spareMeal = free(ctx) === outstandingRoots + 1 && food(ctx) > meals && sdk.getInventory().find(foodItem);
                if (spareMeal) await bot.depositItem(spareMeal, spareMeal.count);
                if (free(ctx) > outstandingRoots + 1) await withdrawIkovSupply(ctx, [weapon.id], 1, () => count(ctx, weapon.id));
            }
        }
    } finally {
        await bot.closeBank();
    }
    if (needsKnife()) {
        phase('knife', 'Pick up the knife near the temple');
        await travel(ctx, 2700, 3407, 2);
        for (let poll = 0; poll < 20 && !count(ctx, 946); poll++) {
            const knife = (await sdk.scanGroundItems(8)).find(item => item.id === 946 && item.x === 2700 && item.z === 3407);
            if (knife) await bot.pickupItem(knife);
            if (!count(ctx, 946)) await sdk.waitForTicks(5);
        }
        if (needsKnife()) throw new Error('The knife spawn near the temple was unavailable.');
    }
    if (needsLight()) await getLight(ctx);
    if (needsBow()) await craftBow(ctx);
    const craftKnives = needsWeapon();
    if (craftKnives) await ensureIkovKnives(ctx);
    const room = Math.max(0, roots - count(ctx, ikovItems.roots)) + Math.max(0, meals - food(ctx)) + 1;
    const rootWithdrawal = (bankedRootsRemain || craftKnives) && count(ctx, ikovItems.roots) < roots
        ? [{ id: ikovItems.roots, name: 'Limpwurt root', count: roots }] : [];
    if (free(ctx) < room || rootWithdrawal.length) {
        await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots: room, withdraw: rootWithdrawal });
    }
    await gatherFood(ctx, meals);
    await gatherRoots(ctx, roots, meals);
    await gatherFood(ctx, meals);
    if (beforeWarrior && !free(ctx)) await prepareQuestStep(ctx, { bank: 'nearest', keep: keepQuestGear, slots: 1 });
    auditEvent('check', 'ikov-loadout', { roots: count(ctx, ikovItems.roots), food: food(ctx), free: free(ctx), beforeWarrior });
}

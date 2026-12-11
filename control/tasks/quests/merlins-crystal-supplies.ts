import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { BotWorldState } from '../../../sdk/types';
import { ensureBread } from '../bread';
import { ensureFood, mealCount, mealWithdrawals } from '../food';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { groundItem, prepareQuestStep, questPhase, travel, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

const bank = [2809, 3441] as const;
const arhein = /^Arhein$/i;
const arheinShop = [2803, 3430] as const;
const catherbyCoinSource = [2803, 3431] as const;
export const merlinsTinderboxId = 590;
const tinderboxItem = { id: merlinsTinderboxId, name: 'Tinderbox' };
const kitItems = /^(?:Coins|Bread|Bucket|Insect repellent|Tinderbox|.* mace|.* longsword|.* platebody|.* platelegs|.* full helm|.* kiteshield|Bat bones|(?:Lit )?Black candle|Excalibur)$/i;
const keep = new RegExp(kitItems.source + '|' + questFood.source, 'i');
const ironMace = { id: 1420, name: 'Iron mace' };
const gear = [
    { id: 1430, name: 'Adamant mace' }, { id: 1424, name: 'Steel mace' }, ironMace,
    { id: 1123, name: 'Adamant platebody' }, { id: 1073, name: 'Adamant platelegs' },
    { id: 1161, name: 'Adamant full helm' }, { id: 1199, name: 'Adamant kiteshield' },
];
const maceIds = new Set(gear.slice(0, 3).map(item => item.id));
const items = [
    { id: 2309, name: 'Bread' }, { id: 1925, name: 'Bucket' },
    { id: 28, name: 'Insect repellent' }, tinderboxItem,
];
const minimumFood = 3;
const coinsId = 995;
const batId = 78;
const batBonesId = 530;
const batApproaches = [[2752, 3410], [2753, 3411]] as const;
const batRetreat = [2752, 3413] as const;
const batFight = { name: 'Giant bat', hitpoints: 32, incomingHit: 4, minimumFood: 1, meleeLevel: 1 };
const batMeals = new RegExp(`(?!bread$)${questFood.source}`, questFood.flags);
const keepForBones = new RegExp(`${keep.source}|^Bucket of wax$`, 'i');
const hive = { id: 68, tile: [2759, 3444] } as const;
const hiveApproaches = [[2757, 3444], [2757, 3445]] as const;
const waxBucket = 30;
const emptyBucket = 1925;
const repellent = 28;
const beeSting = /bees fly out of the hive and sting you/i;

const count = ({ sdk }: QuestContext, id: number) => sdk.getInventory()
    .reduce((total, item) => total + (item.id === id ? item.count : 0), 0);
const foodCount = ({ sdk }: QuestContext) => mealCount(sdk.getInventory());
const weapon = ({ sdk }: QuestContext) => sdk.getEquipment().some(item => item.slot === 3 && maceIds.has(item.id));

function readyExceptBread(ctx: QuestContext) {
    return weapon(ctx) && foodCount(ctx) >= minimumFood && items.every(item => item.id === 2309 || count(ctx, item.id) >= 1);
}

export function merlinsLoadoutReady(ctx: QuestContext) {
    return readyExceptBread(ctx) && count(ctx, 2309) >= 1;
}

async function buySupplies(ctx: QuestContext, npc: RegExp, tile: readonly [number, number],
    supplies: readonly { id: number; name: string; desired: () => number }[]) {
    questPhase('merlins-crystal-buy-supplies', "Buying supplies for Merlin's Crystal");
    await travel(ctx, ...tile, 3);
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    let opened = await bot.openShop(npc);
    if (!opened.success) {
        throwIfExecutionAborted();
        const fresh = await sdk.waitForTicks(1);
        if (!fresh.player || fresh.player.isDead || fresh.player.lifeId !== life) throw new Error(opened.message);
        auditEvent('setback', 'merlins-crystal-supply-shop-retry', {
            shop: npc.source, message: opened.message, state: auditFrame(fresh),
        });
        opened = await bot.openShop(npc);
    }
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
    const entry = auditFrame(sdk.getState());
    let remaining: ReadonlyMap<number, number> | undefined;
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
            result.push(...mealWithdrawals(sdk.getInventory(), stock, minimumFood));
            return result;
        },
        observeBank: stock => {
            remaining = new Map(stock.map(item => [item.id, item.count]));
            const carried = sdk.getInventory();
            const observed = new Set([...startInventory, ...carried].map(item => item.id));
            auditEvent('check', 'merlins-crystal-preparation-bank', {
                freeSlots: 28 - carried.length,
                inventory: [...observed].map(id => ({ id, carried: count(ctx, id),
                    banked: stock.filter(item => item.id === id).reduce((total, item) => total + item.count, 0) })),
            });
        },
    });
    if (remaining && needsFood) {
        const before = mealCount(startInventory), after = foodCount(ctx);
        const acquired = after - before, deficit = Math.max(0, minimumFood - after);
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            goal: 'food', source: 'bank', path: [{ goal: 'food', source: 'bank' }], target: minimumFood,
            before, requested: needsFood, after, acquired, remaining: deficit, state: entry, resultState: auditFrame(sdk.getState()),
            outcome: !deficit ? 'complete' : acquired > 0 ? 'partial' : 'failed',
            reason: deficit ? 'Combined withdrawal did not fill the meal deficit' : undefined, coinsSpent: 0,
        });
    }
    return remaining;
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
    // When bread alone is missing the resolver owns the bank attempt too. An
    // inaccessible bank must leave the other bread routes available.
    if (readyExceptBread(ctx)) {
        await ensureBread(ctx, 1, { keep: keepForBones, bank: 'nearest', coinSpots: [catherbyCoinSource] });
        if (merlinsLoadoutReady(ctx)) return;
    }
    let checked: ReadonlyMap<number, number> | undefined;
    const restock = () => ensureFood(ctx, minimumFood, {
        keep: keepForBones, bank: 'nearest', coinSpots: [catherbyCoinSource], stock: () => checked,
        unavailable: checked ? new Map([['bank', 'Meals checked during preparation withdrawal']]) : undefined,
    });
    if (weapon(ctx) && items.every(item => count(ctx, item.id) > 0)) {
        await restock();
        if (merlinsLoadoutReady(ctx)) return;
    }
    const bankOptions = { bank, keep };
    for (let attempt = 1; ; attempt++) {
        const before = await sdk.waitForTicks(1);
        try {
            checked = await prepareBankLoadout(ctx);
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
    const neededMeals = () => Math.max(0, minimumFood - foodCount(ctx));
    const tinderbox = () => Math.max(0, 1 - count(ctx, merlinsTinderboxId));
    // Allow for price changes as each shop's stock is purchased.
    const budget = 66 * Number(needsMace) + 3 * tinderbox();
    if (budget > 0) {
        const slots = items.filter(item => !count(ctx, item.id)).length + neededMeals() + Number(needsMace) + Number(!count(ctx, coinsId));
        await ensureQuestCoins(ctx, budget, { ...bankOptions, slots }, [catherbyCoinSource], { revisitSources: true, reserveBread: true });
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
        await buySupplies(ctx, arhein, arheinShop, [{ ...tinderboxItem, desired: tinderbox }]);
    }
    if (!count(ctx, 1925)) {
        await travel(ctx, 2766, 3441, 0);
        await groundItem(ctx, /^Bucket$/i, 2766, 3441);
    }

    if (neededMeals()) await restock();
    if (!count(ctx, 2309)) {
        await ensureBread(ctx, 1, { keep: keepForBones, coinSpots: [catherbyCoinSource],
            unavailable: new Map([['bank', 'No loaf after preparation withdrawal']]) });
    }
    // Bread recovery can use a meal. Check the bank again for this new deficit.
    checked = undefined;
    if (neededMeals()) await restock();
    if (!merlinsLoadoutReady(ctx)) throw new Error('Merlin’s Crystal preparation ended with an incomplete loadout.');
}

export async function recoverMerlinsTinderbox(ctx: QuestContext) {
    const bankOptions = { bank, keep: keepForBones };
    await prepareQuestStep(ctx, { ...bankOptions, withdraw: [{ ...tinderboxItem, count: 1 }] });
    const fromBank = count(ctx, merlinsTinderboxId) > 0;
    if (!fromBank) {
        const slots = 1 + Number(!count(ctx, coinsId));
        await ensureQuestCoins(ctx, 3, { ...bankOptions, slots }, [catherbyCoinSource], { revisitSources: true, reserveBread: true });
        await buySupplies(ctx, arhein, arheinShop, [{ ...tinderboxItem, desired: () => 1 }]);
    }
    const state = await ctx.sdk.waitForTicks(1);
    if (!state.inventory.some(item => item.id === merlinsTinderboxId)) throw new Error("The tinderbox is still missing.");
    auditEvent('milestone', 'merlins-crystal-tinderbox-recovered', { source: fromBank ? 'bank' : 'arhein', state: auditFrame(state) });
    return state;
}

function atGroundTile(state: BotWorldState | null | undefined, [x, z]: readonly [number, number], tolerance = 0) {
    const player = state?.player;
    return !!player && !player.isDead && player.level === 0 &&
        Math.max(Math.abs(x - player.worldX), Math.abs(z - player.worldZ)) <= tolerance;
}

export function nearMerlinsBeehives(state: BotWorldState | null | undefined) {
    return atGroundTile(state, hive.tile, 10);
}

function merlinsWaxText(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents?.map(component => component.text) ?? [])]
        .join(' ').replace(/\s+/g, ' ');
}

export function merlinsWaxPage(state: BotWorldState | null | undefined) {
    if (!state?.dialog.isOpen || state.dialog.isWaiting) return;
    const text = merlinsWaxText(state);
    if (/you pour insect repellent on the beehive/i.test(text) &&
        /bees leaving the hive|bees have already left/i.test(text)) return 'repelled';
    if (/you try to get some wax from the beehive/i.test(text)) return 'gather';
    if (/you get some wax from the hive|bees fly back to the hive/i.test(text)) return 'collected';
}

const countIn = (state: BotWorldState | null | undefined, id: number) =>
    state?.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0) ?? 0;

async function reachMerlinsBeehive(ctx: QuestContext) {
    const { sdk } = ctx;
    for (const approach of hiveApproaches) {
        const before = await sdk.waitForTicks(1);
        if (hiveApproaches.some(tile => atGroundTile(before, tile))) return;
        try {
            if (atGroundTile(before, approach, 6)) {
                const movement = await sdk.sendWalk(approach[0], approach[1]);
                if (!movement.success) throw new Error(movement.message);
            } else {
                await travel(ctx, approach[0], approach[1], 0);
            }
            const landed = await sdk.waitForCondition(state => atGroundTile(state, approach), 3_400,
                { expectedTimeout: true });
            auditEvent('check', 'merlins-crystal-wax-approach', { approach, before: auditFrame(before), landed: auditFrame(landed) });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (!fresh.player || fresh.player.isDead || fresh.player.lifeId !== before.player?.lifeId) throw error;
            auditEvent('setback', 'merlins-crystal-wax-approach-retry', {
                approach, reason: String(error), before: auditFrame(before), after: auditFrame(fresh),
            });
        }
    }
    throw new Error("Could not verify an approach to the Merlin's Crystal beehive.");
}

async function prepareWaxTools(ctx: QuestContext) {
    const { sdk } = ctx;
    const missing = items.filter(item => (item.id === emptyBucket || item.id === repellent) && !count(ctx, item.id));
    if (missing.length > 28 - sdk.getInventory().length) {
        await prepareQuestStep(ctx, { bank, keep: keepForBones, slots: missing.length,
            withdraw: missing.map(item => ({ ...item, count: 1 })) });
    }
    if (!count(ctx, repellent)) {
        await travel(ctx, 2806, 3451, 0);
        await groundItem(ctx, /^Insect repellent$/i, 2807, 3450);
    }
    if (!count(ctx, emptyBucket)) {
        await travel(ctx, 2766, 3441, 0);
        await groundItem(ctx, /^Bucket$/i, 2766, 3441);
    }
}

export async function collectMerlinsWax(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    questPhase('merlins-crystal-collect-wax', 'Collecting wax from the beehive');
    const initial = await sdk.waitForTicks(1);
    if (countIn(initial, waxBucket)) return initial;
    await prepareWaxTools(ctx);
    await reachMerlinsBeehive(ctx);
    const empty = count(ctx, emptyBucket);
    const wax = count(ctx, waxBucket);
    const swapped = (state: BotWorldState | null | undefined) =>
        countIn(state, emptyBucket) === empty - 1 && countIn(state, waxBucket) === wax + 1;
    let primed = false;
    for (let attempt = 1; attempt <= 12; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (!before.player || before.player.isDead || before.player.lifeId !== initial.player?.lifeId) {
            throw new Error('Player life changed while collecting wax.');
        }
        if (swapped(before)) return before;
        try {
            const page = merlinsWaxPage(before);
            if (page === 'repelled' || page === 'gather') {
                if (page === 'repelled') primed = true;
                const chosen = await sdk.clickDialogByText(/^click here to continue$/i);
                auditEvent('check', 'merlins-crystal-wax-page', {
                    page, text: merlinsWaxText(before), success: chosen.success, reason: chosen.reason, state: auditFrame(before),
                });
                const current = sdk.getState();
                if (current && swapped(current)) return current;
                if (!chosen.success && chosen.reason !== 'timeout') throw new Error(chosen.message);
                const observed = await sdk.waitForCondition(state => swapped(state) || !state.dialog.isWaiting &&
                    (!state.dialog.isOpen || state.dialog.pageId !== before.dialog.pageId), 3_000, { expectedTimeout: true });
                if (swapped(observed)) return observed;
                continue;
            }
            if (before.dialog.isWaiting) continue;
            if (before.dialog.isOpen || before.modalInterface !== -1) {
                throw new Error('Wax collection is waiting for the expected beehive dialogue.');
            }
            if (before.player.hp <= 2) {
                const food = sdk.getInventory().find(item => item.id !== 2309 && questFood.test(item.name));
                if (!food) throw new Error('More than two Hitpoints are required before the next beehive action.');
                const healed = await bot.eatFood(food);
                if (!healed.success) throw new Error(healed.message);
                continue;
            }
            const loc = await toolkitLoc(ctx, ...hive.tile, [hive.id]);
            if (loc.reachable === false) throw new Error('The mapped beehive is currently unreachable.');
            const repellentItem = sdk.getInventory().find(item => item.id === repellent);
            if (!repellentItem || count(ctx, emptyBucket) !== empty || count(ctx, waxBucket) !== wax) {
                throw new Error('The wax collection supplies changed before the action could be verified.');
            }
            const intent = primed ? 'take-from' : 'repel';
            const sent = primed ? await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1)
                : await sdk.sendUseItemOnLoc(repellentItem.slot, loc.x, loc.z, loc.id);
            auditEvent('check', 'merlins-crystal-wax-dispatch', {
                intent, hiveId: loc.id, tile: [loc.x, loc.z], success: sent.success, reason: sent.reason, state: auditFrame(before),
            });
            if (!sent.success && sent.reason !== 'timeout') throw new Error(sent.message);
            const stung = (state: BotWorldState) => state.gameMessages.some(message => message.tick >= before.tick &&
                message.type === 0 && !message.sender && beeSting.test(message.text));
            const observed = await sdk.waitForCondition(state => swapped(state) || !!merlinsWaxPage(state) || stung(state),
                3_400, { expectedTimeout: true });
            if (swapped(observed)) return observed;
            if (stung(observed) && !merlinsWaxPage(observed)) {
                primed = false;
                auditEvent('setback', 'merlins-crystal-wax-sting', { state: auditFrame(observed), attempt });
            }
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 12) throw error;
            auditEvent('setback', 'merlins-crystal-wax-retry', { attempt, reason: String(error), state: auditFrame(sdk.getState()) });
        }
    }
    throw new Error('The beehive did not produce a verified bucket of wax.');
}

export function nearMerlinsBatGround(state: BotWorldState | null | undefined) {
    return atGroundTile(state, batApproaches[0], 18);
}

function carriedBones(state: BotWorldState | null | undefined) {
    return state?.inventory.some(item => item.id === batBonesId) === true;
}

function nearbyBones(state: BotWorldState | null | undefined) {
    return state?.groundItems.filter(item => item.id === batBonesId && item.reachable !== false)
        .sort((a, b) => a.distance - b.distance)[0];
}

function engagedBat(state: BotWorldState | null | undefined) {
    if (!state?.player?.combat.inCombat) return;
    for (const hit of state.combatEvents.toReversed()) {
        if (state.tick - hit.tick > 10) break;
        const index = hit.type === 'damage_taken' && hit.sourceType === 'npc' && hit.targetType === 'player' ? hit.sourceIndex
            : hit.type === 'damage_dealt' && hit.sourceType === 'player' && hit.targetType === 'npc' ? hit.targetIndex : undefined;
        if (index === undefined) continue;
        const npc = state.nearbyNpcs.find(target => target.index === index && target.id === batId &&
            target.hp !== 0 && target.reachable !== false);
        if (npc) return { npc, hit };
    }
}

const findBatTarget = (state: BotWorldState) => engagedBat(state)?.npc ?? availableQuestTarget(state, batId);

async function reachBatGround(ctx: QuestContext) {
    const { sdk } = ctx;
    for (const approach of batApproaches) {
        const before = await sdk.waitForTicks(1);
        if (batApproaches.some(tile => atGroundTile(before, tile))) return;
        let landed: BotWorldState;
        try {
            if (atGroundTile(before, approach, 14)) {
                const ordered = await sdk.sendWalk(approach[0], approach[1]);
                if (!ordered.success) throw new Error(ordered.message);
            } else {
                await travel(ctx, approach[0], approach[1], 0);
            }
            // The Keep door can be fourteen tiles away, and combat can delay the walk.
            landed = await sdk.waitForCondition(state => atGroundTile(state, approach), 8_000,
                { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (!fresh.player || fresh.player.isDead || fresh.player.lifeId !== before.player?.lifeId) throw error;
            if (!atGroundTile(fresh, approach)) {
                auditEvent('setback', 'merlins-crystal-bat-approach-retry', {
                    approach, reason: String(error), before: auditFrame(before), after: auditFrame(fresh),
                });
                continue;
            }
            landed = fresh;
        }
        auditEvent('check', 'merlins-crystal-bat-approach', {
            approach, before: auditFrame(before), landed: auditFrame(landed),
        });
        return;
    }
    throw new Error("Could not reach either Giant bat approach near the Keep.");
}

async function finishBatCollection({ bot, sdk }: QuestContext) {
    const before = await sdk.waitForTicks(1);
    const readyToContinue = (state: BotWorldState) => carriedBones(state) &&
        !state.dialog.isOpen && !state.dialog.isWaiting && state.modalInterface === -1;
    if (readyToContinue(before)) return before;

    await bot.dismissBlockingUI();
    const ready = await sdk.waitForCondition(readyToContinue, 5_000);
    auditEvent('milestone', 'merlins-crystal-bat-ui-cleared', {
        text: before.dialog.text, before: auditFrame(before), after: auditFrame(ready),
    });
    return ready;
}

export async function collectMerlinsBatBones(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    questPhase('merlins-crystal-collect-bat-bones', 'Collecting bat bones near the Keep');
    const initial = await sdk.waitForTicks(1);
    if (carriedBones(initial)) return finishBatCollection(ctx);
    if (initial.inventory.length >= 28) {
        await prepareQuestStep(ctx, {
            bank, keep: keepForBones, slots: 1,
            observeBank: stock => {
                const carried = sdk.getInventory();
                const changed = new Set(initial.inventory.filter(item => !keepForBones.test(item.name)).map(item => item.id));
                auditEvent('check', 'merlins-crystal-bat-bank-space', {
                    before: initial.inventory.length, after: carried.length,
                    banked: stock.filter(item => changed.has(item.id)).map(({ id, count }) => ({ id, count })),
                });
            },
        });
    }
    if (!nearbyBones(sdk.getState())) await reachBatGround(ctx);
    for (let attempt = 1; attempt <= 6; attempt++) {
        const ready = await sdk.waitForTicks(1);
        if (!ready.player || ready.player.isDead || ready.player.lifeId !== initial.player?.lifeId) {
            throw new Error('Player life changed while collecting bat bones.');
        }
        if (carriedBones(ready)) return finishBatCollection(ctx);
        const drop = nearbyBones(ready);
        if (drop) {
            const picked = await bot.pickupItem(drop);
            const fresh = await sdk.waitForTicks(1);
            const acquired = carriedBones(fresh);
            auditEvent(acquired ? 'milestone' : 'setback', 'merlins-crystal-bat-pickup', {
                itemId: drop.id, x: drop.x, z: drop.z, attempt, success: picked.success,
                message: picked.message, acquired, state: auditFrame(fresh),
            });
            if (acquired) return finishBatCollection(ctx);
            continue;
        }
        if (!weapon(ctx)) {
            const backup = sdk.getInventory().find(item => maceIds.has(item.id));
            if (backup) {
                const equipped = await bot.equipItem(backup);
                if (!equipped.success || !weapon(ctx)) throw new Error(equipped.message);
                auditEvent('check', 'merlins-crystal-bat-weapon', { itemId: backup.id, state: auditFrame(sdk.getState()) });
            }
        }
        const plan = planQuestFight(ctx, batFight, { meals: batMeals });
        if (!findBatTarget(ready)) {
            auditEvent('check', 'merlins-crystal-bat-wait', { state: auditFrame(ready) });
        }
        const found = await sdk.waitForCondition(state =>
            carriedBones(state) || !!nearbyBones(state) || !!findBatTarget(state), 30_000);
        if (carriedBones(found) || nearbyBones(found)) continue;
        const target = findBatTarget(found);
        if (!target) continue;
        auditEvent('check', 'merlins-crystal-bat-target', {
            id: target.id, index: target.index, x: target.tileX ?? target.x, z: target.tileZ ?? target.z, state: auditFrame(found),
        });
        let redirected = false;
        await fightQuestNpc(ctx, target, batFight, plan, {
            meals: batMeals,
            won: () => {
                const state = sdk.getState();
                if (carriedBones(state) || nearbyBones(state)) return true;
                const engaged = engagedBat(state);
                if (!engaged || engaged.npc.index === target.index) return false;
                redirected = true;
                auditEvent('check', 'merlins-crystal-bat-redirect', {
                    from: target.index, to: engaged.npc.index, hit: engaged.hit, state: auditFrame(state),
                });
                return true;
            },
            retreat: () => travel(ctx, ...batRetreat, 0),
        });
        if (redirected) continue;
        await sdk.waitForCondition(state => carriedBones(state) || !!nearbyBones(state), 6_000,
            { expectedTimeout: true }).catch(error => {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || !/timed out/i.test(error.message)) throw error;
        });
    }
    throw new Error('Could not verify bat bones in the backpack near the Keep.');
}

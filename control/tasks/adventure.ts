import { CombatTargetGuard } from '../../sdk/combat-target-guard';
import { closestNpc } from './closest-npc';
import type { ActivityExplanation } from '../activity-explanation-contract';
import { countItems } from '../../sdk/action-quantity';
import { auditEnabled, auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import type { InventoryItem, NearbyNpc, PickpocketResult } from '../../sdk/types';
import { pickpocketActiveLabels, pickpocketResting } from '../dashboard-pickpocket-activity';
import { reportTaskActivity } from '../dashboard-task-activity';
import { activity } from '../dashboard-task-catalog';
import { taskUpdateMinimumHp } from '../task-update-safety';
import { resolveItemSupply } from './supply-sources';
import { pocketCooldown, type PocketOptions } from './pickpocket-timing';
import { alchDuringStun, isYewCastSupply, stockPocketYews } from './pickpocket-alchemy';
import { pocketMotion } from './pickpocket-motion';
import { pocketFormation } from './pickpocket-position';
import type { TaskCheckpoint } from './update-checkpoint';

const swords = [
    [30, 'Adamant longsword'], [20, 'Mithril longsword'], [5, 'Steel longsword'], [1, 'Iron longsword'],
] as const;
const heal = /^(?:bread|cake|2\/3 cake|slice of cake|chocolate slice|cooked chicken|cooked meat|shrimp|trout|salmon|jug of wine)$/i;
const coins = 995;
const wine = 1993;
const cookedShark = 385;
// Bank items lack inventory options. Use unnoted IDs so raw or noted supplies are never mistaken for food.
const bankFood = new Set([
    315, 319, 325, 329, 333, 339, 347, 351, 355, 361, 365, 373, 379, cookedShark, 391, 397, // Cooked fish.
    1891, 1893, 1895, 1897, 1899, 1901, wine, 2140, 2142, 2309, // Cakes, wine, cooked meat, and bread.
]);
const isEdible = (item: InventoryItem) => item.optionsWithIndex.some(option => /^(eat|drink)$/i.test(option.text));
const isPickpocketFood = (item: InventoryItem) => isEdible(item) && (bankFood.has(item.id) || heal.test(item.name));
const isSharkSupply = (item: InventoryItem) => item.id === cookedShark && isEdible(item);
const isPickpocketSupply = (item: InventoryItem) => item.id === coins || isPickpocketFood(item);
const foodTarget = 8;
const inventoryCapacity = 28;
const bankAt = inventoryCapacity - 2;
export const lootBatch = 500;
const foodRetryMs = 5 * 60_000;
const hitpointsRecoveryTimeoutMs = 120_000;
const attackable = /^attack$/i;
const pocket = /^pickpocket$/i;
const guards = /^guard$/i;
const knights = /^knight of ardougne$/i;
const paladins = /^paladin$/i;
const heroes = /^hero$/i;
function trainingOpponent(name: string | undefined) {
    switch (name?.toLowerCase()) {
        case 'cow': return 'a cow';
        case 'cow calf': return 'a cow calf';
        case 'chicken': return 'a chicken';
    }
}
// Knight of Ardougne spawn tiles in m41_51.
const knightSpots = [[2652, 3318], [2653, 3300], [2669, 3298], [2671, 3313]] as const;
const guardSpots = [[2651, 3307], [2660, 3308], [2635, 3339]] as const;
const paladinSpots = [[2653, 3315], [2657, 3307]] as const;
const heroSpots = [[2630, 3288], [2642, 3297], [2652, 3318]] as const;
const log = (stage: string, fields: object = {}) =>
    console.log('[pickpocket-demo] ' + JSON.stringify({ stage, ...fields }));

const men = /^man$/i;
const manSpots = [[3222, 3218], [3221, 3228], [3231, 3237]] as const;
const isMissingPickpocketTarget = (reason?: string) =>
    reason === 'target_not_found' || reason === 'npc_not_found' || reason === 'no_pickpocket_option';

export type PickpocketTarget = 'men' | 'guards' | 'knights' | 'paladins' | 'heroes' | 'adaptive';

const pickpocketTargets: Record<PickpocketTarget, string> = {
    men: 'men in Lumbridge',
    guards: 'guards in East Ardougne',
    knights: 'Ardougne Knights',
    paladins: 'Paladins in East Ardougne',
    heroes: 'Heroes in East Ardougne',
    adaptive: 'pickpocket targets in East Ardougne',
};

const pickpocketActions = [
    [men, 'Pickpocketing a man in Lumbridge'],
    [guards, 'Pickpocketing a guard'],
    [knights, 'Pickpocketing a Knight of Ardougne'],
    [paladins, 'Pickpocketing a Paladin'],
    [heroes, 'Pickpocketing a Hero'],
] as const;

function npcEvidence(npc: NearbyNpc, action = pocket) {
    const option = npc.optionsWithIndex.find(entry => action.test(entry.text));
    return { id: npc.id, name: npc.name, index: npc.index, x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z,
        distance: npc.distance, reachable: npc.reachable, option: option?.text, optionIndex: option?.opIndex };
}

class PickpocketBankTravelError extends Error {}

export function adventure(context: ScriptContext, checkpoint?: TaskCheckpoint) {
    const { bot, sdk } = context;
    const world = () => sdk.getState();
    const actionResult = (result: { success: boolean; message: string; reason?: string }) =>
        ({ outcome: result.success ? 'confirmed' : 'failed', sdk: { success: result.success, message: result.message, reason: result.reason } });
    const waitTicks = (ticks: number, intent: string, auditing: boolean) => {
        const until = (sdk.getState()?.tick ?? 0) + ticks;
        const wait = () => sdk.waitForTicks(ticks);
        return auditing ? auditOperation('wait-ticks', intent, { ticks, until }, world, wait,
            () => ({ outcome: 'elapsed', tick: sdk.getState()?.tick, hp: sdk.getState()?.player?.hp })) : wait();
    };
    const level = (name: string) => sdk.getSkill(name)?.baseLevel ?? 0;
    const distance = (x: number, z: number) => {
        const p = sdk.getState()?.player;
        return p && p.level === 0 ? Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z)) : Infinity;
    };
    const inPickpocketArea = (lumbridge: boolean) => lumbridge ? distance(3222, 3222) <= 25 : distance(2662, 3305) <= 50;
    const metrics = () => {
        const state = sdk.getState();
        const p = state?.player;
        return {
            tick: state?.tick, x: p?.worldX, z: p?.worldZ, hp: p?.hp, maxHp: p?.maxHp,
            hitpoints: level('Hitpoints'), hitpointsXp: sdk.getSkill('Hitpoints')?.experience,
            attack: level('Attack'), strength: level('Strength'), defence: level('Defence'),
            thieving: level('Thieving'), thievingXp: sdk.getSkill('Thieving')?.experience,
            coins: sdk.countInventoryItems(/^coins$/i),
        };
    };
    const closest = (name: RegExp, option: RegExp, combat = false, eligible?: (npc: NearbyNpc) => boolean) =>
        closestNpc(sdk.getState()?.nearbyNpcs ?? [], name, option, combat, eligible);
    const reach = async (x: number, z: number, tolerance: number, {
        auditing = false, intent = 'Reach the next activity waypoint', level,
    }: { auditing?: boolean; intent?: string; level?: number } = {}) => {
        if (distance(x, z) <= tolerance) {
            if (auditing) auditEvent('decision', 'walk-to', { intent, outcome: 'skipped', reason: 'already-within-tolerance', x, z, tolerance });
            return true;
        }
        const before = auditing ? auditFrame(sdk.getState()) : undefined;
        const began = auditing ? performance.now() : 0;
        const walk = () => level === undefined ? bot.walkTo(x, z, tolerance) : bot.travelTo({ x, z, level }, { tolerance });
        const destination = { x, z, tolerance, level };
        const walked = await (auditing ? auditOperation('walk-to', intent, destination, world, walk, result => ({
            outcome: distance(x, z) <= tolerance ? 'arrived' : 'arrival-unconfirmed',
            distance: distance(x, z), sdk: actionResult(result).sdk,
        })) : walk());
        const arrived = distance(x, z) <= tolerance;
        if (auditing) auditEvent('check', 'activity-travel', {
            outcome: arrived ? 'complete' : 'failed', destination,
            elapsedMs: Math.round(performance.now() - began), before, after: auditFrame(sdk.getState()),
            sdk: { success: walked.success, reason: walked.reason, message: walked.message },
        });
        if (!arrived) log('walk-incomplete', { destination: [x, z], message: walked.message, ...metrics() });
        return arrived;
    };
    let combatActivity = '';
    const reportCombatActivity = (label: string) => {
        if (label === combatActivity) return;
        combatActivity = label;
        reportTaskActivity(label);
    };
    const buySwords = async () => {
        const has = (name: string) => !!(sdk.findInventoryItem(name) || world()?.equipment.some(item => item.name === name));
        if (swords.every(([, name]) => has(name))) return;
        if (distance(3203, 3397) > 3) reportCombatActivity('Walking to the Varrock sword shop');
        if (!await reach(3203, 3397, 3, { level: 0 })) return;
        const keeper = closest(/^shop (?:keeper|assistant)$/i, /trade/i);
        if (!keeper) return;
        reportCombatActivity('Opening the Varrock sword shop');
        if (!(await bot.openShop(keeper)).success) return;
        try {
            const available = (name: string) => world()?.shop.shopItems.some(item => item.name === name && item.count > 0);
            await resolveItemSupply(context, {
                name: 'Hitpoints training swords', target: swords.length,
                count: () => swords.filter(([, name]) => has(name)).length,
                sources: [...swords].reverse().map(([, name]) => ({
                    id: `varrock-${name.toLowerCase().replace(/ /g, '-')}`,
                    unavailable: () => has(name) ? 'Already held or equipped' : !available(name) ? 'Out of stock' : undefined,
                    async acquire() {
                        reportCombatActivity(`Buying the ${name.toLowerCase()}`);
                        const bought = await bot.buyFromShop(name, 1);
                        log('equipment-purchase', { item: name, bought: bought.amountBought ?? 0, ...metrics() });
                    },
                })),
            });
        } finally {
            await bot.closeShop();
        }
    };
    const equipBest = async () => {
        const equipped = sdk.getState()?.equipment.find(item => item.slot === 3);
        for (const [required, name] of swords) {
            if (level('Attack') < required) continue;
            if (equipped?.name === name) return;
            const item = sdk.findInventoryItem(name);
            if (item) {
                reportCombatActivity(`Equipping the ${name.toLowerCase()}`);
                if ((await bot.equipItem(item)).success) {
                    log('equipment-upgrade', { item: name, ...metrics() });
                    return;
                }
            }
        }
        if (!equipped) {
            const starter = sdk.findInventoryItem(/bronze (?:sword|dagger|axe)/i);
            if (starter) {
                reportCombatActivity('Equipping a bronze weapon');
                await bot.equipItem(starter);
            }
        }
    };
    const trainStyle = async () => {
        const goalAttack = level('Attack') < 30;
        const skill = goalAttack && level('Attack') <= level('Strength') + 7 ? 'Attack'
            : level('Defence') < 20 && level('Hitpoints') >= 20 && level('Strength') >= 25 ? 'Defence' : 'Strength';
        const style = sdk.getState()?.combatStyle;
        const next = style?.styles.find(entry => entry.trainsSkills.includes(skill));
        if (style && next && style.currentStyle !== next.index) {
            reportCombatActivity(`Choosing a combat style for ${skill}`);
            const selected = await sdk.sendSetCombatStyle(next.index);
            if (selected.success) {
                await sdk.waitForCondition(s => s.combatStyle?.currentStyle === next.index, 6000).catch(() => {});
            }
        }
    };
    const waitAlive = async (auditing = false) => {
        if (!sdk.getState()?.player?.isDead) return;
        log('death', metrics());
        if (auditing) auditEvent('setback', 'activity-death', { before: auditFrame(sdk.getState()) });
        const wait = () => sdk.waitForCondition(s => s.inGame && !!s.player && !s.player.isDead, 90_000);
        await (auditing ? auditOperation('wait-for-respawn', 'The player is dead. Wait for a living player before resuming the activity.',
            { timeoutMs: 90_000 }, world, wait, () => ({ outcome: 'respawn-observed' })) : wait());
        if (auditing) auditEvent('milestone', 'activity-respawned', { after: auditFrame(sdk.getState()) });
    };
    const eat = async (auditing = false, pickpocketing = false, beforeEat?: () => void, reportMissing = true) => {
        const food = pickpocketing ? sdk.getInventory().find(isPickpocketFood) : sdk.findInventoryItem(heal);
        if (!food) {
            if (auditing && reportMissing) auditEvent('decision', 'eat-food', { intent: 'Restore HP before continuing', outcome: 'skipped', reason: 'no-matching-food' });
            if (auditing && reportMissing) auditEvent('setback', 'out-of-food', { before: auditFrame(sdk.getState()) });
            return false;
        }
        beforeEat?.();
        const before = auditing ? auditFrame(sdk.getState()) : undefined;
        const eatFood = () => bot.eatFood(food);
        const eaten = await (auditing ? auditOperation('eat-food', 'Restore HP before continuing', { item: food.name, id: food.id, slot: food.slot },
            world, eatFood, result => ({ ...actionResult(result), hpGained: result.hpGained })) : eatFood());
        if (auditing) auditEvent(eaten.success ? 'milestone' : 'setback', eaten.success ? 'food-eaten' : 'food-eat-failed', {
            item: { id: food.id, name: food.name, count: food.count }, before, after: auditFrame(sdk.getState()), message: eaten.message,
        });
        return eaten.success;
    };
    const rest = async (minimum: number, resupply?: () => Promise<void>, auditing = false,
        pickpocket?: { eating(): void; waiting(): void; keepRecovering?(): boolean }) => {
        await waitAlive(auditing);
        const player = world()?.player;
        if (!player || player.hp >= minimum) return;
        const started = performance.now();
        let lastProgress = started;
        let bestHp = player.hp;
        let waits = 0;
        let reportedMissingFood = false;
        log('recovering', { minimum, ...metrics() });
        if (auditing) auditEvent('setback', 'low-hp', { minimum, before: auditFrame(world()) });
        for (;;) {
            await waitAlive(auditing);
            if (pickpocket?.keepRecovering?.() === false) return;
            const current = world()?.player;
            if (!current) throw new Error('Player state unavailable during HP recovery');
            if (current.hp >= minimum) break;
            const now = performance.now();
            if (current.hp > bestHp) {
                bestHp = current.hp;
                lastProgress = now;
                if (auditing) auditEvent('decision', 'hp-recovery-progress', { hp: current.hp, minimum, waits,
                    elapsedMs: Math.round(now - started) });
            }
            if (!pickpocket && now - lastProgress >= hitpointsRecoveryTimeoutMs) {
                const foodAvailable = !!sdk.findInventoryItem(heal);
                const reason = foodAvailable ? 'no-hp-progress' : 'out-of-food';
                const evidence = { reason, minimum, hp: current.hp, bestHp, waits, foodAvailable,
                    elapsedMs: Math.round(now - started), state: auditFrame(world()) };
                log('hitpoints-recovery-blocked', evidence);
                if (auditing) auditEvent('setback', 'hitpoints-recovery-blocked', evidence);
                throw new Error(foodAvailable ? 'Hitpoints recovery stalled without gaining HP.'
                    : 'Hitpoints recovery stalled: out of food.');
            }
            if (!await eat(auditing, !!pickpocket, pickpocket?.eating, !reportedMissingFood)) {
                reportedMissingFood = true;
                await resupply?.();
                if (pickpocket?.keepRecovering?.() === false) return;
                pickpocket?.waiting();
                waits++;
                await waitTicks(12, 'Food did not restore HP. Wait for another recovery opportunity before checking HP again.', auditing && waits === 1);
            } else {
                reportedMissingFood = false;
            }
        }
        const recovery = { minimum, waits, elapsedMs: Math.round(performance.now() - started) };
        log('recovered', { ...recovery, ...metrics() });
        if (auditing) auditEvent('milestone', 'hp-recovered', { ...recovery, after: auditFrame(world()) });
    };

    async function trainHitpoints(goal: number, shop = false) {
        const guard = new CombatTargetGuard();
        let current = '';
        const phase = (name: string) => {
            if (!auditEnabled || current === name) return;
            current = name;
            auditEvent('phase', name, { state: auditFrame(sdk.getState()) });
        };
        phase('combat-requirements');
        reportCombatActivity('Preparing to train Hitpoints');
        if (level('Hitpoints') < goal) {
            log('training-hitpoints', { goal: Number.isFinite(goal) ? goal : undefined, ...metrics() });
            if (shop) {
                phase('combat-supplies');
                await buySwords().catch(error => {
                    log('equipment-shop-unavailable', { message: String(error) });
                    auditEvent('setback', 'combat-equipment-shop-error', { message: String(error) });
                });
            }
            let misses = 0;
            let lastLevel = level('Hitpoints');
            let lastXp = sdk.getSkill('Hitpoints')?.experience;
            const reportXp = () => {
                const xp = sdk.getSkill('Hitpoints')?.experience;
                if (xp != null && lastXp != null && xp > lastXp) {
                    auditEvent('milestone', 'combat-round-xp-gained', { xpGained: xp - lastXp, after: auditFrame(sdk.getState()) });
                }
                lastXp = xp;
            };
            while (level('Hitpoints') < goal) {
                if (sdk.getState()?.player?.isDead) {
                    phase('combat-respawn');
                    reportCombatActivity('Waiting to respawn after combat');
                }
                await waitAlive(auditEnabled);
                guard.observe(sdk.getState());
                const stronger = level('Attack') >= 12 && level('Hitpoints') >= 15;
                const spots = stronger ? [[3154, 3325], [3156, 3342]] as const : [[3225, 3300], [3185, 3277]] as const;
                const targetName = stronger ? /^(?:cow|cow calf)$/i : /^chicken$/i;
                const spot = spots[misses % spots.length] ?? spots[0];
                const player = sdk.getState()?.player;
                if (!player) throw new Error('Player state unavailable in Hitpoints phase');
                if (player.combat.inCombat) {
                    phase('combat-fight');
                    const target = player.combat.targetType === 'npc'
                        ? world()?.nearbyNpcs.find(npc => npc.index === player.combat.targetIndex) : undefined;
                    const opponent = trainingOpponent(target?.name);
                    reportCombatActivity(opponent ? `Fighting ${opponent}` : 'Finishing the current fight');
                    if (player.hp <= Math.max(3, Math.floor(player.maxHp / 4)) &&
                        !await eat(auditEnabled, false, () => reportCombatActivity('Eating to recover Hitpoints'))) {
                        phase('combat-retreat');
                        reportCombatActivity('Retreating to recover Hitpoints');
                        // Reassess health and combat promptly after an emergency move.
                        const walked = await bot.walkTo(player.worldX, player.worldZ + 12, 2, { timeout: 10_000 });
                        auditEvent('setback', 'combat-emergency-retreat', { hp: player.hp, success: walked.success, message: walked.message, after: auditFrame(sdk.getState()) });
                    }
                    await sdk.waitForTicks(2);
                    continue;
                }
                reportXp();
                const minimum = Math.max(5, Math.ceil(player.maxHp * 0.45));
                if (player.hp < minimum) {
                    phase('combat-recovery');
                    reportCombatActivity('Recovering Hitpoints before fighting');
                }
                await rest(minimum, undefined, auditEnabled);
                await equipBest();
                await trainStyle();
                await checkpoint?.();
                const state = sdk.getState();
                if (!state?.player || state.player.combat.inCombat) continue;
                const target = closest(targetName, attackable, true,
                    npc => npc.hp !== 0 && !guard.blockedUntil(npc, state.tick));
                if (!target && guard.size && closest(targetName, attackable, true, npc => npc.hp !== 0)) {
                    await sdk.waitForTicks(1);
                    continue;
                }
                if (!target) {
                    phase('combat-search');
                    auditEvent('setback', 'combat-target-unavailable', { npc: targetName.source, waypoint: spot, misses, state: auditFrame(sdk.getState()) });
                    if (distance(spot[0], spot[1]) > 5) {
                        reportCombatActivity(stronger ? 'Walking to the cow pens near Barbarian Village' : 'Walking to a chicken farm');
                        await reach(spot[0], spot[1], 4, { auditing: auditEnabled, level: 0 });
                    }
                    reportCombatActivity(stronger ? 'Looking for cows' : 'Looking for chickens');
                    misses++;
                    if (misses % 12 === 0) log('combat-rescan', { npc: stronger ? 'Cow' : 'Chicken', ...metrics() });
                    await sdk.waitForTicks(3);
                    continue;
                }
                phase('combat-fight');
                const opponent = trainingOpponent(target.name);
                reportCombatActivity(opponent ? `Attacking ${opponent}` : 'Starting a training fight');
                guard.begin(state, target);
                const attack = await bot.attack(target);
                if (!attack.success) {
                    if (attack.reason === 'already_in_combat' || attack.reason === 'npc_not_found') {
                        guard.defer(sdk.getState(), target, attack.reason);
                    } else guard.forget(target.index);
                }
                auditEvent(attack.success ? 'milestone' : 'setback', attack.success ? 'combat-engaged' : 'combat-engage-failed',
                    { target: npcEvidence(target, attackable), reason: attack.reason, message: attack.message, after: auditFrame(sdk.getState()) });
                if (attack.success) misses = 0;
                else if (++misses % 10 === 0) log('combat-retry', { reason: attack.reason, npc: target.name, ...metrics() });
                await sdk.waitForTicks(2);
                if (level('Hitpoints') > lastLevel) {
                    lastLevel = level('Hitpoints');
                    log('hitpoints-level', metrics());
                    auditEvent('milestone', 'hitpoints-level', { level: lastLevel });
                }
            }
            reportXp();
        }
        reportCombatActivity('Finishing Hitpoints training');
        log('hitpoints-goal-reached', { goal, ...metrics() });
        auditEvent('milestone', 'hitpoints-goal-reached', { goal, level: level('Hitpoints') });
    }

    const goToArdougne = async (auditing = false) => {
        if (inPickpocketArea(false)) return;
        log('travelling-to-ardougne', metrics());
        if (!await reach(2662, 3305, 8, { auditing, level: 0, intent: 'Reach the pickpocketing area in East Ardougne' })) {
            throw new Error('Could not verify East Ardougne arrival');
        }
    };
    const buyFood = async (auditing = false) => {
        if (!await reach(2654, 3311, 4, { auditing, intent: 'Reach the baker to buy food for HP recovery' })) return;
        const baker = closest(/^baker$/i, /trade/i);
        const opened = baker && await auditOperation('open-food-shop', 'Inspect the baker’s stock for food within the recovery supplies list',
            { target: npcEvidence(baker, /trade/i) }, world, () => bot.openShop(baker), actionResult);
        if (!opened?.success) {
            if (auditing && !baker) auditEvent('decision', 'open-food-shop', { intent: 'Buy recovery food', outcome: 'skipped', reason: 'no-reachable-baker' });
            if (auditing) auditEvent('setback', 'thieving-food-shop-unavailable', { baker: baker?.index, message: opened?.message, state: auditFrame(sdk.getState()) });
            return;
        }
        try {
            const offers = [['Cake', 3], ['Chocolate slice', 8], ['Bread', 10]] as const;
            const shopStock = (name: string) => world()?.shop.shopItems.find(item => item.name === name && item.count > 0);
            const reportedEmpty = new Set<string>();
            const before = foodSlots();
            const result = await resolveItemSupply(context, {
                name: 'Baker recovery food', target: before + offers.reduce((total, [, limit]) => total + limit, 0),
                count: foodSlots,
                sources: offers.map(([name, limit]) => ({
                    id: `baker-${name.toLowerCase().replace(/ /g, '-')}`,
                    unavailable: () => {
                        if (shopStock(name)) return;
                        if (auditing && !reportedEmpty.has(name)) {
                            reportedEmpty.add(name);
                            auditEvent('decision', 'buy-food', { intent: 'Restock recovery food', outcome: 'skipped', reason: 'out-of-stock', item: name });
                        }
                        return 'Out of stock';
                    },
                    async acquire(missing) {
                        const item = shopStock(name);
                        if (!item) return;
                        const quantity = Math.min(limit, item.count, missing);
                        const bought = await auditOperation('buy-food', 'Buy an available recovery food up to its per-trip limit',
                            { item: name, quantity, stock: item.count, coins: sdk.countInventoryItems(/^coins$/i) }, world,
                            () => bot.buyFromShop(name, quantity), result => ({ ...actionResult(result),
                                outcome: result.partial ? 'partially-bought' : result.success ? 'confirmed' : 'failed',
                                amountBought: result.amountBought }));
                        if (bought.amountBought) log('food-restock', { item: name, bought: bought.amountBought, ...metrics() });
                        if (auditing && !bought.amountBought) auditEvent('setback', 'thieving-food-purchase-failed', {
                            item: name, stock: item.count, message: bought.message, coins: sdk.countInventoryItems(/^coins$/i),
                        });
                    },
                })),
            });
            const boughtCount = Math.max(0, result.count - before);
            if (auditing) auditEvent(boughtCount ? 'milestone' : 'setback', boughtCount ? 'thieving-food-restocked' : 'thieving-food-restock-empty', {
                bought: boughtCount, after: auditFrame(sdk.getState()),
            });
        } finally {
            await auditOperation('close-food-shop', 'Leave the shop and restore access to the inventory', {}, world, () => bot.closeShop(), actionResult);
        }
    };
    const foodSlots = (food = isPickpocketFood) => sdk.getInventory().filter(food).length;
    const inventoryAmount = (id: number) => sdk.getInventory().filter(item => item.id === id).reduce((sum, item) => sum + item.count, 0);
    async function bankPickpocketSupplies(lumbridge: boolean, restockFromBank: boolean, auditing: boolean,
        describe: (label: string) => void, keepFood: boolean, sharkStockLimit?: number, alch = false) {
        if (!world()?.bank.isOpen) {
            const [x, z] = lumbridge ? [3092, 3243] : [2656, 3283];
            if (distance(x, z) > 4) describe(lumbridge ? pickpocketActiveLabels.walkToDraynor : pickpocketActiveLabels.walkToArdougne);
            const bankLevel = inPickpocketArea(lumbridge) ? undefined : 0;
            if (!await reach(x, z, 4, { auditing, intent: 'Reach the bank to clear backpack space', level: bankLevel })) {
                throw new PickpocketBankTravelError('Could not reach the pickpocket supply bank.');
            }
            const opened = await auditOperation('open-bank', 'Open the bank to deposit spare items', {}, world,
                () => bot.openBank(), actionResult);
            if (!world()?.bank.isOpen) throw new Error(`Could not open the pickpocket supply bank: ${opened.message}`);
        }
        try {
            const bank = world()?.bank;
            if (!bank?.isOpen || !Array.isArray(bank.items)) throw new Error('Could not read the pickpocket supply bank.');
            const watched = sharkStockLimit !== undefined;
            const food = watched ? isSharkSupply : isPickpocketFood;
            const retainFood = keepFood || watched;
            const stock = watched ? {
                banked: bank.items.find(item => item.id === cookedShark)?.count ?? 0,
                carried: countItems(sdk.getInventory().filter(isSharkSupply), cookedShark),
            } : undefined;
            describe(restockFromBank ? pickpocketActiveLabels.bank : pickpocketActiveLabels.deposit);
            const itemIds = new Set(sdk.getInventory().map(item => item.id));
            const slotsBefore = sdk.getInventory().length;
            for (const id of itemIds) {
                const item = sdk.getInventory().find(entry => entry.id === id);
                if (!item || (restockFromBank ? retainFood && food(item) :
                    isPickpocketSupply(item) || alch && isYewCastSupply(id))) continue;
                const deposited = await auditOperation('bank-deposit', 'Deposit the full stack of this item',
                    { id, item: item.name, amount: -1 }, world, () => bot.depositItem(item, -1),
                    result => ({ ...actionResult(result), amountDeposited: result.amountDeposited }));
                if (inventoryAmount(id) > 0) {
                    throw new Error(`Could not confirm the ${item.name} deposit: ${deposited.message}`);
                }
            }
            const slotsAfter = sdk.getInventory().length;
            if (auditing && slotsAfter < slotsBefore) {
                auditEvent('milestone', 'thieving-bank-freed-slots', { slotsBefore, slotsAfter, after: auditFrame(world()) });
            }
            if (!restockFromBank) return;
            const before = foodSlots(food);
            if (slotsAfter !== (retainFood ? before : 0)) throw new Error('Unexpected items remained in the backpack after banking.');
            if (stock && sharkStockLimit !== undefined && stock.banked + stock.carried <= sharkStockLimit) return stock;
            const eligible = (world()?.bank.items ?? []).filter(item => (watched ? item.id === cookedShark : bankFood.has(item.id)) && item.count > 0);
            const banked = (id: number) => world()?.bank.items.find(item => item.id === id && item.count > 0);
            await resolveItemSupply(context, {
                name: watched ? 'pickpocket shark reserve' : 'pickpocket food', target: foodTarget,
                ...(watched && { itemId: cookedShark }), count: () => foodSlots(food),
                sources: eligible.map(({ id }) => ({
                    id: `pickpocket-bank-${id}`,
                    unavailable: () => !banked(id) ? 'No banked stock' : sdk.getInventory().length >= bankAt ? 'No spare food slot' : undefined,
                    async acquire(missing) {
                        const item = banked(id);
                        if (!item) return;
                        const amount = Math.min(missing, bankAt - sdk.getInventory().length, item.count);
                        if (amount <= 0) return;
                        describe(pickpocketActiveLabels.restock);
                        await auditOperation('bank-withdraw', 'Withdraw unnoted food for HP recovery', { id, item: item.name, amount }, world,
                            () => bot.withdrawItem(item, amount, { asNote: false }),
                            result => ({ ...actionResult(result), amountWithdrawn: result.amountWithdrawn }));
                    },
                })),
            });
            const withdrawn = foodSlots(food) - before;
            if (alch && foodSlots(food) > 0) await stockPocketYews(context);
            if (auditing) auditEvent(withdrawn ? 'milestone' : 'decision', 'thieving-bank-food', {
                outcome: withdrawn ? 'restocked' : before >= foodTarget ? 'already-stocked' : 'no-food-withdrawn',
                foodSlots: foodSlots(food), withdrawn, after: auditFrame(world()),
            });
        } finally {
            const closed = await auditOperation('close-bank', 'Close the bank to resume pickpocketing', {}, world, () => bot.closeBank(), actionResult);
            if (!closed.success || world()?.bank.isOpen) throw new Error(`Could not close the pickpocket supply bank: ${closed.message}`);
        }
    }

    async function pickpocket(focus: PickpocketTarget, banking = false, goal?: { coins: number; stop(): boolean }, sharkStockLimit?: number,
        targetLevel?: number, options: PocketOptions = {}) {
        const motion = auditEnabled ? pocketMotion(sdk) : undefined;
        const position = options.coordinatePockets ? pocketFormation(context, motion) : undefined;
        const alch = !!options.stunAlchemy && !goal;
        let nextScan = 0;
        let knightWaypoint: number | undefined;
        let knightLegs = 0;
        let rejectedAtTick: number | undefined;
        const rejectedTargets = new Set<string>();
        const targetKey = (npc: NearbyNpc) => `${npc.index}:${npc.id}`;
        const closestPickpocket = (name: RegExp) => closest(name, pocket, false, npc => !rejectedTargets.has(targetKey(npc)));
        let nextFood = 0;
        let nextBank = 0;
        let backpackReady = false;
        let supplyLife = world()?.player?.lifeId;
        const changedLife = () => world()?.player?.isDead || world()?.player?.lifeId !== supplyLife;
        let successes = 0;
        let successesAtBank = 0;
        let lastTarget = '';
        const auditing = auditEnabled;
        let currentPhase = '';
        let currentDescription = '';
        const describe = (label: string, reason?:ActivityExplanation) => {
            const description = JSON.stringify([label,reason]);
            if (description === currentDescription) return;
            currentDescription = description;
            reportTaskActivity(label,reason);
        };
        const phase = (name: string, label: string, reason?:ActivityExplanation) => {
            if (auditing && name !== currentPhase) {
                currentPhase = name;
                auditEvent('phase', name, { strategy: focus === 'adaptive' ? 'adaptive-priority' : 'nearest-reachable', focus, state: auditFrame(sdk.getState()) });
            }
            describe(label,reason);
        };
        const offerCheckpoint = async () => {
            if (!checkpoint) return;
            const state = world();
            const player = state?.player;
            if (checkpoint.isRequested?.() && state?.inGame && player?.isDead === false && player.combat?.inCombat === false &&
                !state.modalOpen && !state.interface.isOpen && !state.dialog.isOpen && !state.bank.isOpen &&
                !state.shop.isOpen && !state.trade?.isOpen && !state.ge?.isOpen) {
                const minimum = taskUpdateMinimumHp(player.maxHp);
                if (player.hp < minimum) {
                    phase('thieving-checkpoint-recovery', pickpocketResting);
                    await rest(minimum, undefined, auditing, {
                        eating: () => phase('thieving-eating', pickpocketActiveLabels.eat),
                        waiting: () => phase('thieving-checkpoint-recovery', pickpocketResting),
                        keepRecovering: checkpoint.isRequested,
                    });
                }
            }
            await checkpoint();
        };
        let lastTargetIndex: number | undefined;
        const reportError = (name: string, error: unknown) => {
            if (auditing) auditEvent('setback', name, { message: error instanceof Error ? error.message : String(error), after: auditFrame(sdk.getState()) });
        };
        const lumbridge = focus === 'men';
        const requirement = activity(focus === 'adaptive' ? 'pickpocket-guards' : `pickpocket-${focus}`).requirements
            ?.find(entry => entry.type === 'level' && entry.skill === 'Thieving');
        const required = requirement?.type === 'level' ? requirement.level : 1;
        phase('thieving-requirements', 'Checking Thieving requirements');
        if (auditing) auditEvent('check', 'thieving-level-requirement', {
            intent: 'Verify the level requirement for the chosen pickpocket target',
            outcome: level('Thieving') >= required ? 'complete' : 'failed', required, actual: level('Thieving'),
        });
        if (level('Thieving') < required) throw new Error(`This activity needs at least ${required} Thieving`);
        const goToArea = async () => {
            if (!lumbridge) {
                if (!inPickpocketArea(false)) phase('thieving-travel', 'Walking to East Ardougne');
                return goToArdougne(auditing);
            }
            if (inPickpocketArea(true)) return;
            phase('thieving-travel', 'Walking to Lumbridge');
            if (!await reach(3222, 3222, 5, { auditing, level: 0, intent: 'Reach Lumbridge to look for Men' })) {
                throw new Error('Could not verify Lumbridge arrival');
            }
        };
        const foodReserve = focus === 'heroes' || focus === 'adaptive' ? 4 : 2;
        const food = sharkStockLimit === undefined ? isPickpocketFood : isSharkSupply;
        let lowStock: { banked: number; carried: number } | undefined;
        let failedBankTrips = 0;
        const visitSupplyBank = async (reason: 'starting-backpack' | 'food-reserve' | 'inventory-space' | 'loot-batch' | 'recovery') => {
            if (Date.now() < nextBank) return false;
            phase('thieving-banking', banking ? pickpocketActiveLabels.bank : pickpocketActiveLabels.deposit);
            let banked = false;
            const began = performance.now();
            const foodBefore = foodSlots(food);
            try {
                lowStock = await bankPickpocketSupplies(lumbridge, banking, auditing, describe, reason !== 'starting-backpack', sharkStockLimit, alch);
                failedBankTrips = 0;
                motion?.banked();
                successesAtBank = successes;
                banked = true;
            } catch (error) {
                throwIfExecutionAborted();
                if (world()?.bank.isOpen) throw error;
                reportError('thieving-banking-error', error);
                failedBankTrips = error instanceof PickpocketBankTravelError && !changedLife() ? failedBankTrips + 1 : 0;
                if (failedBankTrips >= 3) {
                    throw new Error(`Could not reach the pickpocket supply bank after ${failedBankTrips} consecutive trips.`, { cause: error });
                }
                nextBank = Date.now() + 45_000;
            }
            const foodAfter = foodSlots(food);
            if (banking) nextFood = foodAfter <= foodReserve ? Date.now() + foodRetryMs : 0;
            if (auditing && banking && banked && foodAfter <= foodReserve) {
                auditEvent('setback', 'thieving-food-reserve-unfilled', { reason, foodReserve, foodBefore, foodAfter,
                    retryAfterMs: foodRetryMs, after: auditFrame(world()) });
            }
            if (auditing) auditEvent('result', 'thieving-supply-trip', { outcome: banked ? 'banked' : 'retry-scheduled',
                reason, foodReserve, foodBefore, foodAfter, elapsedMs: Math.round(performance.now() - began),
                foodRetryMs: Math.max(0, nextFood - Date.now()), after: auditFrame(world()) });
            if (banked && !lowStock) await offerCheckpoint();
            return banked;
        };
        const hasBankableItems = (items: InventoryItem[]) => banking
            ? items.some(item => !food(item)) || items.length > foodTarget
            : items.some(item => !isPickpocketSupply(item) && !(alch && isYewCastSupply(item.id)));
        while ((targetLevel === undefined || (sdk.getSkill('Thieving')?.baseLevel ?? 0) < targetLevel) &&
            !goal?.stop() && (!goal || countItems(sdk.getInventory(), coins) < goal.coins)) {
            const respawnRequired = !!world()?.player?.isDead;
            if (respawnRequired) phase('thieving-respawn', 'Waiting to respawn');
            await waitAlive(auditing);
            if (respawnRequired || changedLife()) {
                motion?.reset();
                supplyLife = world()?.player?.lifeId;
                backpackReady = false;
                failedBankTrips = 0;
                nextBank = nextFood = 0;
                rejectedTargets.clear();
            }
            await offerCheckpoint();
            // A timed predecessor can stop halfway through an inventory load.
            if (goal && !sdk.getInventory().some(item => item.id === coins) && sdk.getInventory().length >= inventoryCapacity) {
                throw new Error('A free backpack slot is required to collect coins.');
            }
            if (!goal && !backpackReady) {
                if ((sharkStockLimit !== undefined || (alch && banking) || world()?.bank.isOpen || hasBankableItems(sdk.getInventory())) &&
                    !await visitSupplyBank('starting-backpack')) {
                    phase('thieving-bank-retry', 'Waiting to retry banking');
                    await waitTicks(12, 'Wait to retry banking the starting backpack', auditing);
                    continue;
                }
                if (changedLife()) continue;
                if (lowStock) return lowStock;
                backpackReady = true;
            }
            const inventory = sdk.getInventory();
            const slots = inventory.length;
            const availableFood = foodSlots(food);
            const bankForFood = banking && availableFood <= foodReserve && (Date.now() >= nextFood ||
                sharkStockLimit !== undefined && availableFood <= sharkStockLimit);
            const hasItemsToBank = hasBankableItems(inventory);
            const bankForSpace = slots >= bankAt && hasItemsToBank && (banking || !lumbridge);
            const bankForBatch = banking && hasItemsToBank && successes - successesAtBank >= lootBatch;
            if (auditing) {
                auditEvent('decision', 'thieving-readiness', {
                    intent: 'Check whether the bot needs to respawn, travel, or bank before selecting a target',
                    outcome: 'evaluated', respawnRequired, slots, bankAt: banking || !lumbridge ? bankAt : null,
                    bankThresholdMet: bankForSpace, bankForFood, bankForBatch, foodSlots: availableFood, foodReserve, area: lumbridge ? 'Lumbridge' : 'East Ardougne',
                    travelRequired: !inPickpocketArea(lumbridge),
                });
            }
            if (!banking) await goToArea();
            if (bankForSpace || bankForFood || bankForBatch) {
                const banked = await visitSupplyBank(bankForFood ? 'food-reserve' : bankForSpace ? 'inventory-space' : 'loot-batch');
                if (changedLife()) continue;
                if (lowStock) return lowStock;
                if (sharkStockLimit !== undefined && bankForFood && !banked) {
                    await waitTicks(12, 'Wait to verify shark stock at the bank', auditing);
                    continue;
                }
            }
            const p = sdk.getState()?.player;
            if (!p) throw new Error('Player state unavailable in pickpocket phase');
            const low = lumbridge ? 3 : Math.max(8, Math.floor(p.maxHp / 3));
            if (auditing) auditEvent('decision', 'thieving-hp-check', { intent: 'Check if HP is safe for another attempt',
                outcome: p.hp <= low ? 'recover-first' : 'continue', hp: p.hp, maxHp: p.maxHp, lowThreshold: low });
            if (p.hp <= low) {
                const resumeAt = Math.min(p.maxHp, lumbridge ? 6 : Math.max(low + 4, Math.ceil(p.maxHp / 2)));
                phase('thieving-recovery', pickpocketResting,
                    {decision:`Hitpoints are down to ${p.hp}. Pickpocketing will resume after recovery to ${resumeAt} HP.`});
                await rest(resumeAt, banking ? async () => {
                    if (Date.now() >= nextFood) await visitSupplyBank('recovery');
                } : lumbridge ? undefined : async () => {
                    if (Date.now() < nextFood) {
                        if (auditing) auditEvent('decision', 'food-resupply', { intent: 'Avoid repeating the shop trip before the resupply cooldown ends',
                            outcome: 'skipped', retryAfterMs: Math.max(0, nextFood - Date.now()) });
                        return;
                    }
                    nextFood = Date.now() + 45_000;
                    phase('thieving-resupply', pickpocketActiveLabels.shop);
                    await buyFood(auditing).catch(error => reportError('thieving-resupply-error', error));
                }, auditing, {
                    eating: () => phase('thieving-eating', pickpocketActiveLabels.eat),
                    waiting: () => phase('thieving-recovery-wait', pickpocketResting),
                    keepRecovering: () => !lowStock,
                });
                if (lowStock) return lowStock;
            }
            if (banking) {
                if (sdk.getInventory().length >= inventoryCapacity) {
                    if (Date.now() >= nextBank) throw new Error('The backpack is still full after banking. Clear a slot to continue.');
                    phase('thieving-bank-retry', 'Waiting to retry banking');
                    await waitTicks(3, 'Wait for the bank retry before pickpocketing with a full backpack', auditing);
                    continue;
                }
                await goToArea();
            }

            if (changedLife()) continue;
            await offerCheckpoint();
            if (sdk.getState()?.tick !== rejectedAtTick) rejectedTargets.clear();
            const thieving = level('Thieving');
            const adaptive = focus === 'adaptive';
            const hero = adaptive && thieving >= 80 ? closestPickpocket(heroes) : undefined;
            const knight = adaptive && thieving >= 55 ? closestPickpocket(knights) : undefined;
            const fixedTarget = { men, guards, knights, paladins, heroes, adaptive: guards }[focus];
            const target = adaptive ? hero ?? knight ?? (thieving < 55 ? closestPickpocket(guards) : undefined) : closestPickpocket(fixedTarget);
            if (auditing) {
                const targetNames = adaptive ? /^(?:guard|knight of ardougne|hero)$/i : fixedTarget;
                const candidates = (sdk.getState()?.nearbyNpcs ?? []).filter(npc => targetNames.test(npc.name));
                auditEvent('decision', 'select-pickpocket-target', {
                    intent: adaptive ? 'Pick the highest eligible target tier and prefer the nearest reachable NPC within it'
                        : 'Choose the nearest matching NPC with a Pickpocket option and no known reachability block',
                    outcome: target ? 'selected' : 'no-eligible-target', focus, thieving, candidatesSeen: candidates.length,
                    target: target && npcEvidence(target),
                    candidates: (!target || target.index !== lastTargetIndex) ? candidates.slice(0, 8).map(npc => npcEvidence(npc)) : undefined,
                    state: auditFrame(sdk.getState()),
                });
            }
            if (!target || (adaptive && thieving >= 80 && !hero && nextScan % 12 === 0)) {
                const searchKnights = focus === 'knights' || (adaptive && thieving >= 55 && thieving < 80);
                if (searchKnights && knightWaypoint === undefined) {
                    knightWaypoint = knightSpots.reduce((nearest, [x, z], index) => {
                        const [nearestX, nearestZ] = knightSpots[nearest] ?? knightSpots[0];
                        return distance(x, z) < distance(nearestX, nearestZ) ? index : nearest;
                    }, 0);
                }
                const locations = lumbridge ? manSpots : focus === 'paladins' ? paladinSpots
                    : focus === 'guards' || (adaptive && thieving < 55) ? guardSpots
                    : searchKnights ? knightSpots : heroSpots;
                const spot = locations[(searchKnights ? (knightWaypoint ?? 0) : nextScan) % locations.length] ?? locations[0];
                nextScan++;
                if (!target) phase('thieving-search', `Looking for ${pickpocketTargets[focus]}`);
                if (auditing && !target) {
                    lastTargetIndex = undefined;
                    const candidates = (sdk.getState()?.nearbyNpcs ?? []).filter(npc => (adaptive ? /^(?:guard|knight of ardougne|hero)$/i : fixedTarget).test(npc.name));
                    auditEvent('setback', 'thieving-target-unavailable', {
                        waypoint: { x: spot[0], z: spot[1] }, candidatesSeen: candidates.length,
                        candidates: candidates.slice(0, 8).map(npc => npcEvidence(npc)), state: auditFrame(sdk.getState()),
                    });
                }
                if (adaptive && thieving >= 80 && knight && !hero && distance(2630, 3288) > 8) {
                    phase('thieving-search', 'Looking for Heroes in East Ardougne');
                    await reach(2630, 3288, 6, { auditing, intent: 'Look for a Hero while an eligible lower-tier target is available' });
                } else if (searchKnights) {
                    const [x, z] = spot;
                    const tolerance = 3;
                    // Give the NPC scan another turn before committing to the whole waypoint.
                    const timeout = 2_500;
                    const before = distance(x, z);
                    let progressed = false;
                    if (before > tolerance) {
                        const startX = world()?.player?.worldX;
                        const startZ = world()?.player?.worldZ;
                        const travelLeg = () => bot.walkTo(x, z, tolerance, { timeout });
                        const moved = () => {
                            const player = world()?.player;
                            return !!player && startX !== undefined && startZ !== undefined &&
                                (player.worldX !== startX || player.worldZ !== startZ);
                        };
                        await auditOperation('walk-to', 'Walk toward the knight waypoint and scan again after this leg',
                            { x, z, tolerance, timeout }, world, travelLeg, result => ({
                                outcome: distance(x, z) <= tolerance ? 'arrived' : moved() ? 'partial-progress' : 'arrival-unconfirmed',
                                distance: distance(x, z), sdk: actionResult(result).sdk,
                            }));
                        progressed = moved();
                        knightLegs++;
                    }
                    if (distance(x, z) <= tolerance || !progressed || knightLegs >= 12) {
                        knightWaypoint = ((knightWaypoint ?? 0) + 1) % knightSpots.length;
                        knightLegs = 0;
                    }
                    if (!progressed) await waitTicks(3, 'Refresh nearby NPCs before continuing the knight search', auditing);
                    continue;
                } else if (!target) {
                    await reach(spot[0], spot[1], 3, { auditing, intent: 'Check the next search waypoint for a reachable pickpocket target' });
                }
                if (!target || (knight && !hero && distance(knight.x, knight.z) > 12)) {
                    await waitTicks(3, 'Give nearby NPC positions time to refresh before searching again', auditing);
                    continue;
                }
            } else {
                nextScan++;
            }
            knightWaypoint = undefined;
            knightLegs = 0;
            const pickpocketAction = pickpocketActions.find(([pattern]) => pattern.test(target.name))?.[1];
            phase('thieving-pickpocket', pickpocketAction ?? 'Picking pockets', {
                decision:`Thieving ${thieving} · ${focus} selection · ${target.name} at ${target.tileX ?? target.x}, ${target.tileZ ?? target.z}`,
            });
            if (position && await position(target)) continue;
            if (auditing && target.index !== lastTargetIndex) {
                lastTargetIndex = target.index;
                auditEvent('milestone', 'thieving-target-acquired', { target: npcEvidence(target) });
            }
            if (target.name !== lastTarget) {
                lastTarget = target.name;
                log('pickpocket-target', { npc: target.name, ...metrics() });
            }
            const { success, action, after } = await auditOperation('pickpocket-npc',
                'Use Pickpocket on the selected target to gain Thieving XP and loot. Match the fresh system result to this attempt.',
                { target: npcEvidence(target), focus }, world, async () => {
                    const before = metrics();
                    const revision = sdk.getState()?.revision;
                    const beforeFrame = auditing ? auditFrame(sdk.getState()) : undefined;
                    const began = auditing ? performance.now() : 0;
                    const observation = motion?.observe(target);
                    let action: PickpocketResult;
                    try {
                        action = await bot.pickpocketNpc(target);
                    } finally {
                        observation?.unsubscribe();
                    }
                    const missingTarget = isMissingPickpocketTarget(action.reason);
                    if (missingTarget) {
                        const tick = sdk.getState()?.tick;
                        if (tick !== rejectedAtTick) rejectedTargets.clear();
                        rejectedAtTick = tick;
                        rejectedTargets.add(targetKey(target));
                    } else if (!action.success && action.reason !== 'stunned') {
                        await waitTicks(5, 'The SDK did not confirm the attempt. Wait for late state or game feedback before classifying it.', auditing);
                    }
                    const after = metrics();
                    const xpGained = (after.thievingXp ?? 0) - (before.thievingXp ?? 0);
                    const messages = sdk.getState()?.gameMessages ?? [];
                    const newSystemMessage = (message: (typeof messages)[number]) => message.type === 0 &&
                        (message.observationId != null && revision != null ? message.observationId > revision : message.tick > (before.tick ?? -1));
                    const successMessage = messages.some(message => !message.sender && /^You pick the .*pocket/i.test(message.text) && newSystemMessage(message));
                    const failure = messages.find(message => !message.sender && /^You fail to pick the /i.test(message.text) && newSystemMessage(message));
                    if (failure && !action.success) {
                        action = { success: false, reason: 'stunned', message: failure.text, failureTick: failure.tick };
                    }
                    // XP and coins can settle on the following attempt.
                    const success = action.success || (action.reason !== 'stunned' && successMessage);
                    const outcome = success ? 'succeeded' : action.reason?.replaceAll('_', '-') ?? 'unconfirmed';
                    const observedXp = before.thievingXp != null && after.thievingXp != null ? xpGained : action.xpGained ?? 0;
                    const seen = auditing ? world()?.nearbyNpcs.find(npc => npc.index === target.index && npc.id === target.id) : undefined;
                    if (success || action.reason === 'stunned') motion?.contact(seen ?? target);
                    const evidence = {
                        targetAtResult: auditing ? { visible: !!seen, pickpocketVisible: !!seen?.optionsWithIndex.some(option => pocket.test(option.text)) } : undefined,
                        xpGained: Math.max(0, observedXp), coinsGained: Math.max(0, after.coins - before.coins),
                        hpLost: Math.max(0, (before.hp ?? 0) - (after.hp ?? 0)),
                        confirmation: successMessage ? 'game-message' : action.success ? 'sdk-observation' : undefined,
                        sdk: actionResult(action).sdk,
                        feedback: auditing ? messages.filter(message => !message.sender && newSystemMessage(message) &&
                            /attempt to pick|pick the .*pocket|fail to pick|stun|caught|can.t reach|cannot reach/i.test(message.text))
                            .slice(-6).map(({ tick, text }) => ({ tick, text })) : undefined,
                    };
                    if (auditing) auditEvent(success ? 'milestone' : 'setback', `pickpocket-attempt-${outcome}`, {
                        outcome, target: npcEvidence(target), before: beforeFrame, after: auditFrame(sdk.getState()),
                        pocketTiming: observation?.timing,
                        elapsedMs: Math.round(performance.now() - began), ...evidence,
                    });
                    return { success, action, after, outcome, evidence };
                }, result => ({ outcome: result.outcome, ...result.evidence }));
            if (success) successes++;
            log('pickpocket', { npc: target.name, success, reason: action.reason, successes, ...after });
            if (isMissingPickpocketTarget(action.reason)) continue;
            if (action.reason === 'stunned') {
                const tick = world()!.tick;
                const retryAt = tick + pocketCooldown(action, target.name, tick);
                phase('thieving-stun', 'Waiting for the stun to wear off',
                    { decision: `Resume after the ${target.name} stun at tick ${retryAt}.` });
                if (alch && action.failureTick !== undefined) {
                    await alchDuringStun(context, action.failureTick, retryAt, low, checkpoint);
                }
                const left = retryAt - (world()?.tick ?? retryAt);
                if (left > 0) await waitTicks(left, 'Let the stun cooldown elapse before trying again', auditing);
            } else if (!success) {
                await waitTicks(3, 'Pause after an unconfirmed attempt before retrying', auditing);
            } else if (goal || targetLevel !== undefined) {
                await waitTicks(1, 'Verify the coin or level goal after the reward arrives', auditing);
            }
        }
    }

    return { trainHitpoints, pickpocket };
}

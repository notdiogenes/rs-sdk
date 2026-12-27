import { auditEvent, auditOperation } from '../../../sdk/audit-trace';
import { Spells } from '../../../sdk/spells';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState, type NearbyNpc, type PrayerName } from '../../../sdk/types';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { eligibleFleetBanks } from '../../bank-locations';
import { itemNamed, questPhase, travel, type QuestContext } from './shared';
import { meleeWeaponScore } from '../../melee-equipment';

// Moving to an eligible bank is a retreat, not permission to open it.
// Preserve the same life across every attempt and verify combat actually ended.
export function createCombatRetreat(ctx: QuestContext, phase: string, activity: string) {
    const { sdk, bot } = ctx;
    let life: number | undefined;
    function readPlayer() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        const player = state?.player;
        const age = sdk.getStateAge();
        if (state?.inGame === false || !player || player.isDead !== false || !Number.isInteger(player.lifeId) ||
            (life !== undefined && player.lifeId !== life) ||
            !Number.isFinite(age) || age > 10_000 || typeof player.combat?.inCombat !== 'boolean')
            throw new Error(`${activity} requires fresh state from the same living player.`);
        life = player.lifeId;
        return player;
    }
    const inCombat = () => readPlayer().combat.inCombat;

    async function retreat() {
        const start = readPlayer();
        if (!start.combat.inCombat) return;
        const distance = ({ x, z }: { x: number; z: number }) =>
            Math.max(Math.abs(x - start.worldX), Math.abs(z - start.worldZ));
        const nearby = eligibleFleetBanks(sdk.getState()).sort((a, b) => distance(a) - distance(b));
        for (const bank of nearby.slice(0, 2)) {
            if (!inCombat()) break;
            questPhase(`${phase}-retreat`, { bank: bank.name, explanation: {
                decision: `In combat at tick ${sdk.getState()?.tick}. Retreat destination is ${bank.name}.`,
            } }, `Leave combat near ${bank.name} before resuming ${activity}`);
            await bot.dismissBlockingUI();
            if (!inCombat()) break;
            try {
                await travel(ctx, bank.x, bank.z, 3);
            } catch (error) {
                throwIfExecutionAborted();
                auditEvent('setback', `${phase}-retreat-failed`, { bank: bank.name, message: String(error) });
                continue;
            }
            if (inCombat()) {
                try {
                    await sdk.waitForCondition(state => state.player?.combat?.inCombat !== true ||
                        state.player.isDead || state.player.lifeId !== life, 8_000, { expectedTimeout: true });
                } catch (error) {
                    throwIfExecutionAborted();
                    if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
                    auditEvent('setback', `${phase}-retreat-timeout`, { bank: bank.name, tick: sdk.getState()?.tick });
                }
            }
            if (!inCombat()) break;
        }
        if (inCombat()) throw new Error(`Still in combat after attempting both ${activity} retreats.`);
        auditEvent('milestone', `${phase}-combat-cleared`, { tick: sdk.getState()?.tick });
    }

    return { player: readPlayer, retreat };
}

export const questFood = /^(?:lobster|swordfish|shark|salmon|trout|cooked meat|cooked chicken|cake|2\/3 cake|slice of cake|tuna|bread)$/i;
export const questFoodSupplies = ['Lobster', 'Swordfish', 'Shark', 'Salmon', 'Trout', 'Cake', 'Tuna', 'Cooked meat'].map(name => ({ name, count: 3 }));

const combatSpells = [
    { name: 'Fire Blast', component: Spells.FIRE_BLAST, magic: 59, maxHit: 16, runes: { 'Death rune': 1, 'Fire rune': 5, 'Air rune': 4 } },
    { name: 'Fire Bolt', component: Spells.FIRE_BOLT, magic: 35, maxHit: 12, runes: { 'Chaos rune': 1, 'Fire rune': 4, 'Air rune': 3 } },
    { name: 'Fire Strike', component: Spells.FIRE_STRIKE, magic: 13, maxHit: 8, runes: { 'Mind rune': 1, 'Fire rune': 3, 'Air rune': 2 } },
] as const;

type Spell = typeof combatSpells[number];
type FightPlan = { style: 'melee' } | { style: 'magic'; spell: Spell };
type Fight = {
    name: string; hitpoints: number; incomingHit: number;
    meleeLevel: number; minimumFood: number;
};

export function questSkill({ sdk }: QuestContext, name: string) {
    return sdk.getSkill(name)?.baseLevel ?? 0;
}

/** Choose actual eligible melee weapons using the existing shared item ratings. */
export function bestQuestMeleeWeapon<T extends { name: string; count: number }>(ctx: QuestContext, items: readonly T[]): T | undefined {
    const attack = questSkill(ctx, 'Attack');
    return items.flatMap(item => {
        const score = meleeWeaponScore(item.name, attack);
        return item.count > 0 && score !== undefined ? [{ item, score }] : [];
    }).sort((a, b) => b.score - a.score)[0]?.item;
}

export async function equipQuestMeleeWeapon(ctx: QuestContext): Promise<boolean> {
    const { sdk, bot } = ctx;
    const worn = () => bestQuestMeleeWeapon(ctx, sdk.getEquipment().filter(item => item.slot === 3));
    const equippedWeapon = worn();
    const equippedScore = equippedWeapon ? meleeWeaponScore(equippedWeapon.name, questSkill(ctx, 'Attack')) ?? 0 : 0;
    const candidates = sdk.getInventory().filter(item => item.optionsWithIndex?.some(option => /^(?:wear|wield|equip)$/i.test(option.text)))
        .filter(item => (meleeWeaponScore(item.name, questSkill(ctx, 'Attack')) ?? 0) > equippedScore);
    for (let weapon = bestQuestMeleeWeapon(ctx, candidates); weapon; weapon = bestQuestMeleeWeapon(ctx, candidates)) {
        candidates.splice(candidates.indexOf(weapon), 1);
        const result = await bot.equipItem(weapon);
        const equipped = sdk.getEquipment().some(item => item.slot === 3 && item.id === weapon!.id);
        auditEvent('check', 'quest-combat-weapon', { outcome: equipped ? 'complete' : 'unconfirmed', item: weapon.name, result });
        if (equipped) return true;
    }
    if (equippedWeapon) return true;
    auditEvent('check', 'quest-combat-weapon', { outcome: 'unavailable' });
    return false;
}

export function canMeleeQuest(ctx: QuestContext, fight: Fight) {
    return questSkill(ctx, 'Attack') >= fight.meleeLevel && questSkill(ctx, 'Strength') >= fight.meleeLevel;
}

function availableCasts({ sdk }: QuestContext, spell: Spell, reservedRunes: Readonly<Record<string, number>> = {}) {
    return Math.min(...Object.entries(spell.runes).map(([name, count]) =>
        Math.max(0, Math.floor((sdk.countInventoryItems(itemNamed(name)) - (reservedRunes[name] ?? 0)) / count))));
}

function minimumCasts(hitpoints: number, spell: Spell) {
    // Budget for misses and variable damage, including several casts held in reserve.
    return Math.ceil(hitpoints * 4 / spell.maxHit) + 5;
}

export function questSpellLoadouts(ctx: QuestContext, hitpoints: number) {
    return combatSpells.filter(spell => spell.magic <= questSkill(ctx, 'Magic')).map(spell =>
        Object.entries(spell.runes).map(([name, each]) => ({ name, count: each * minimumCasts(hitpoints, spell) })));
}

export function questSpellSupplies(ctx: QuestContext, hitpoints: number) {
    const counts = new Map<string, number>();
    for (const loadout of questSpellLoadouts(ctx, hitpoints)) {
        for (const { name, count } of loadout) counts.set(name, Math.max(counts.get(name) ?? 0, count));
    }
    return [...counts].map(([name, count]) => ({ name, count }));
}

export function planQuestFight(ctx: QuestContext, fight: Fight, options: {
    magicOnly?: boolean; reservedRunes?: Readonly<Record<string, number>>; meals?: RegExp;
} = {}): FightPlan {
    const { sdk } = ctx;
    const player = sdk.getState()?.player;
    const magic = questSkill(ctx, 'Magic');
    const defence = questSkill(ctx, 'Defence');
    const food = sdk.countInventoryItems(options.meals ?? questFood);
    const minimumFood = fight.minimumFood + (fight.incomingHit === 0 ? 0 : defence < 35 ? 4 : defence < 60 ? 2 : 0);
    const reserve = fight.incomingHit * 2 + 2;
    const spells = combatSpells.filter(entry => entry.magic <= magic).map(spell => ({
        spell, available: availableCasts(ctx, spell, options.reservedRunes), required: minimumCasts(fight.hitpoints, spell),
    }));
    const viable = spells.find(entry => entry.available >= entry.required)?.spell;
    const plan: FightPlan | undefined = !options.magicOnly && canMeleeQuest(ctx, fight)
        ? { style: 'melee' }
        : viable && { style: 'magic', spell: viable };
    const needs: string[] = [];
    if (!plan) needs.push(options.magicOnly ? 'enough runes for an available combat spell'
        : `Attack and Strength ${fight.meleeLevel}, or enough runes for an available combat spell`);
    if (!player || player.isDead || player.maxHp <= reserve) needs.push(`more than ${reserve} maximum Hitpoints`);
    if (food < minimumFood) needs.push(`${minimumFood} food items (carrying ${food})`);
    auditEvent('check', 'quest-combat-loadout', {
        outcome: needs.length ? 'blocked' : 'ready', boss: fight.name, plan,
        attack: questSkill(ctx, 'Attack'), strength: questSkill(ctx, 'Strength'), defence, magic,
        health: player?.hp, maximumHealth: player?.maxHp, reserve, food, minimumFood, needs,
        spells: spells.map(entry => ({ spell: entry.spell.name, available: entry.available, required: entry.required })),
    });
    if (needs.length || !plan) throw new Error(`${fight.name} loadout needs ${needs.join('; ')}`);
    return plan;
}

const overheads = ['protect_from_melee', 'protect_from_magic', 'protect_from_missiles'] as const;
type Overhead = typeof overheads[number];

export async function withQuestProtection(ctx: QuestContext, choices: readonly Overhead[], fight: () => Promise<void>) {
    const { bot, sdk } = ctx;
    const prayer = sdk.getPrayerState();
    const previous = overheads.find(name => prayer?.activePrayers[PRAYER_INDICES[name]]);
    const preferred: PrayerName | undefined = prayer && prayer.prayerPoints > 0
        ? choices.find(name => prayer.prayerLevel >= (PRAYER_LEVELS[PRAYER_INDICES[name]] ?? Infinity))
        : undefined;
    let changed = false;
    try {
        if (preferred && preferred !== previous) {
            const result = await bot.activatePrayer(preferred);
            changed = sdk.getPrayerState()?.activePrayers[PRAYER_INDICES[preferred]] === true;
            auditEvent('check', 'quest-combat-overhead', {
                outcome: changed ? 'complete' : 'unavailable', prayer: preferred, previous,
                prayerPoints: sdk.getPrayerState()?.prayerPoints, message: result.message,
            });
        } else {
            auditEvent('check', 'quest-combat-overhead', {
                outcome: preferred ? 'already-active' : 'unavailable', prayer: preferred, previous,
                prayerPoints: prayer?.prayerPoints,
            });
        }
        await fight();
    } finally {
        if (changed && preferred && sdk.getPrayerState()?.activePrayers[PRAYER_INDICES[preferred]]) {
            await bot.deactivatePrayer(preferred);
        }
        if (changed && previous && (sdk.getPrayerState()?.prayerPoints ?? 0) > 0) {
            await bot.activatePrayer(previous);
        }
    }
}

export function availableQuestTarget(state: BotWorldState, npcType: number) {
    return state.nearbyNpcs.filter(npc => npc.id === npcType && npc.hp !== 0 && npc.reachable !== false)
        .filter(npc => !npc.inCombat ||
            state.player?.combat.targetType === 'npc' && state.player.combat.targetIndex === npc.index ||
            state.combatEvents.some(event => event.type === 'damage_taken' && event.sourceType === 'npc' &&
                event.sourceIndex === npc.index && event.targetType === 'player' && state.tick - event.tick <= 12))
        .sort((a, b) => a.distance - b.distance)[0];
}

/** A verified retreat is recoverable at a quest-owned supply checkpoint. */
export class QuestFightRetreated extends Error {}

export async function fightQuestNpc(ctx: QuestContext, target: NearbyNpc, fight: Fight, plan: FightPlan, {
    retreat, won = () => false, protectedFromDamage = () => true, reposition, meals = questFood,
    maxAttempts = 175, maxNoDamageChecks = 6, urgentFood = false, extendOnDamage = false, reengageDistance, targetFormIds,
}: {
    retreat: () => Promise<void>; won?: () => boolean; protectedFromDamage?: () => boolean | Promise<boolean>;
    reposition?: (target: NearbyNpc, retry: number) => Promise<void>;
    meals?: RegExp; maxAttempts?: number; maxNoDamageChecks?: number; urgentFood?: boolean;
    /** Allow another short window on verified damage, capped at twice the normal budget. */
    extendOnDamage?: boolean;
    /** A knockback can interrupt auto-attacking while the combat flag remains set. */
    reengageDistance?: number;
    /** A scripted transformation can change the ID while keeping the same NPC index and name. */
    targetFormIds?: readonly number[];
}) {
    const { sdk, bot } = ctx;
    const reserve = fight.incomingHit * 2 + 2;
    const initialLife = sdk.getState()?.player?.lifeId;
    let failures = 0;
    let attacked = false;
    let lastAttack = -100;
    let lastReposition = -100;
    let lastDamage = sdk.getState()?.tick ?? 0;
    let stalled = 0;
    let lastTargetHealth = target.hp;
    let activePlan = plan;
    const tryFallbackSpell = (remainingHp: number) => combatSpells.find(spell => spell.magic <= questSkill(ctx, 'Magic') &&
        availableCasts(ctx, spell) >= Math.ceil(remainingHp * 2 / spell.maxHit));
    const stop = async (reason: string) => {
        await auditOperation('quest-combat-retreat', 'Leave the fight while the character still has a health reserve',
            { target: target.name, reason }, () => sdk.getState(), retreat, () => ({ outcome: 'complete' }));
        throw new QuestFightRetreated(`${target.name}: ${reason}`);
    };
    let limit = maxAttempts;
    for (let attempt = 0; attempt < limit; attempt++) {
        if (won()) return;
        const beforeProtection = sdk.getState()?.player;
        if (!beforeProtection || beforeProtection.isDead || beforeProtection.lifeId !== initialLife) throw new Error(`${target.name}: player died or changed sessions`);
        if (!await protectedFromDamage()) await stop('required damage protection was lost');
        if (won()) return;
        const state = sdk.getState();
        const player = state?.player;
        if (!player || player.isDead || player.lifeId !== initialLife) throw new Error(`${target.name}: player died or changed sessions`);
        const npc = state.nearbyNpcs.find(entry => entry.index === target.index &&
            (entry.id === target.id || (entry.name === target.name && targetFormIds?.includes(target.id) &&
                targetFormIds.includes(entry.id))));
        if (npc?.hp === 0 || !npc && attacked) return;
        if (!npc) throw new Error(`${target.name} left the scene before an attack was verified`);
        const freshHit = state.combatEvents.findLast(event => event.type === 'damage_dealt' && event.damage > 0
            && event.targetType === 'npc' && event.targetIndex === target.index && event.tick > lastDamage);
        if (freshHit || (lastTargetHealth !== null && npc.hp !== null && npc.hp < lastTargetHealth)) {
            if (extendOnDamage) {
                const next = Math.min(2 * maxAttempts, attempt + 1 + Math.min(45, maxAttempts));
                if (next > limit) {
                    auditEvent('check', 'quest-combat-progress-extension', {
                        target: npc.name, tick: state.tick, previous: limit, next, hp: npc.hp,
                    });
                    limit = next;
                }
            }
            lastDamage = freshHit?.tick ?? state.tick;
            stalled = 0;
            auditEvent('check', 'quest-combat-damage', { outcome: 'verified', target: npc.name, index: npc.index,
                damage: freshHit?.damage, previousTargetHp: lastTargetHealth, targetHp: npc.hp, tick: lastDamage });
        }
        lastTargetHealth = npc.hp;
        // In an exposed, high-threat encounter the reserve is an exit
        // threshold, not permission to start another blocking food action.
        if (urgentFood && player.combat.inCombat && player.hp <= reserve) {
            await stop(`Hitpoints reached retreat reserve (${player.hp}/${reserve})`);
        }
        const healAt = Math.min(player.maxHp - 3, Math.max(reserve + fight.incomingHit, Math.ceil(player.maxHp * 0.55)));
        if (player.hp <= healAt) {
            const food = sdk.findInventoryItem(meals);
            if (food) {
                const eaten = await auditOperation('quest-combat-eat', 'Restore Hitpoints before the next incoming hit',
                    { target: target.name, health: player.hp, reserve, food: food.name }, () => sdk.getState(),
                    () => bot.eatFood(food, { urgent: urgentFood }),
                    result => ({ outcome: result.success ? 'complete' : 'failed', message: result.message }));
                const current = sdk.getState()?.player;
                if (!current || current.isDead || current.lifeId !== initialLife) {
                    throw new Error(`${target.name}: player died or changed sessions while eating`);
                }
                if (!await protectedFromDamage()) await stop('required protection expired while eating');
                if (current.hp <= reserve && (!eaten.success || (urgentFood && current.combat.inCombat))) {
                    await stop(`Hitpoints reached ${current.hp} after food attempt (reserve ${reserve})`);
                }
                // An unconfirmed receipt may be a cooldown. Acknowledge a
                // fresh tick before retrying, never attack on pre-eat HP.
                if (!eaten.success) await sdk.waitForTicks(1);
                continue;
            }
            if (player.hp <= reserve) await stop(`Hitpoints reached ${player.hp} with no usable food`);
        }
        // The loadout planner is also used at banks. Check live HP at the
        // actual point of engagement even if the earlier plan was viable.
        if (player.hp <= reserve) await stop(`Hitpoints below safe engagement reserve (${player.hp}/${reserve})`);
        if (activePlan.style === 'magic' && availableCasts(ctx, activePlan.spell) < 1) await stop('ran out of combat runes');
        const noDamage = attacked && state.tick - Math.max(lastReposition, lastDamage) >= 10;
        if (noDamage) {
            auditEvent('check', 'quest-combat-damage', { outcome: 'unconfirmed', target: npc.name, index: npc.index,
                tick: state.tick, lastAttack, lastDamage, targetHp: npc.hp, rejected: state.opFeedback?.opRejectedCount,
                feedback: state.gameMessages.filter(message => message.type === 0 && !message.sender && message.tick >= lastAttack)
                    .slice(-5).map(message => message.text) });
            lastReposition = state.tick;
            if (++stalled >= maxNoDamageChecks) await stop('attacks did not produce verified damage');
            if (stalled >= 3 && activePlan.style === 'melee') {
                const spell = tryFallbackSpell(npc.hp ?? fight.hitpoints);
                if (spell) {
                    activePlan = { style: 'magic', spell };
                    auditEvent('check', 'quest-combat-switch-style', { outcome: 'selected', boss: npc.name,
                        style: 'magic', spell: spell.name, casts: availableCasts(ctx, spell), reason: 'melee damage unverified' });
                }
            }
            await reposition?.(npc, stalled);
            if (won()) return;
        }
        const displaced = reengageDistance !== undefined && npc.distance > reengageDistance &&
            state.tick - lastAttack >= 4 && npc.reachable !== false;
        if (activePlan.style === 'magic' || !attacked || !player.combat.inCombat || noDamage || displaced) {
            lastAttack = state.tick;
            if (!attacked) lastReposition = state.tick;
            const attackPlan = activePlan;
            const action = await auditOperation<{ success: boolean; message: string }>('quest-combat-attack', 'Damage the quest target with the prepared combat style',
                { npc: npc.name, index: npc.index, hp: npc.hp, style: attackPlan.style, spell: attackPlan.style === 'magic' ? attackPlan.spell.name : undefined },
                () => sdk.getState(), () => attackPlan.style === 'magic'
                    ? bot.castSpell(npc, attackPlan.spell.component, 3000)
                    : bot.attack(npc, 2500),
                result => ({ outcome: result.success ? 'engaged' : 'failed', message: result.message }));
            if (action.success) { attacked = true; failures = 0; }
            else if (++failures >= 5) await stop(action.message);
        }
        await sdk.waitForTicks(1);
    }
    await stop('the fight exceeded its action budget');
}


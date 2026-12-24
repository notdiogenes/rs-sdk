import { meleeFood } from '../melee-food';
import { auditEnabled, auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { closestNpc } from './closest-npc';
import { executionContext, withExecutionDeadline } from '../../sdk/execution-context';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { readFileSync } from 'node:fs';
import { reportTaskActivity } from '../dashboard-task-activity';
import { meleeGoalMet, meleeSkills as melee, meleeStylePreference, meleeTargetSkills, meleeTrainingStyle, parseMeleeGoal, type MeleeGoal } from '../melee-training';
import type { BotWorldState, GroundItem, NearbyNpc } from '../../sdk/types';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const cow = /^(cow|cow calf)$/i;
const swords = ['Adamant longsword', 'Mithril longsword', 'Steel longsword'];
const swordRequirements = [30, 20, 5] as const;
const edible = /^(shark|swordfish|tuna|lobster|trout|salmon|kebab|bread|cooked meat|shrimp|cake)$/i;
const stackable = new Map<string, boolean>();
const lootRadius = 4;
const lootAttemptLimit = 3;
const lootBudgetMs = 6_000;
const pickupConfirmationMs = 1_800;
const targetRetryTicks = 8;
const fightObservationMs = 6_000;

/** The client's combat flag can retain an NPC target after it dies/despawns.
 * Only a still-present, living NPC constitutes active NPC combat here.
 * Preserve the combat flag for other target types (including players). */
export function cowCombatActive(state: BotWorldState | null | undefined): boolean {
    const player = state?.player;
    if (!state || !player || player.isDead || !player.combat.inCombat) return false;
    if (player.combat.targetType !== 'npc') return true;
    return state.nearbyNpcs.some(npc => npc.index === player.combat.targetIndex && npc.hp !== 0);
}

/** Observation expiry isn't a script failure: return fresh state for recovery. */
export async function observeCowRound(sdk: ScriptContext['sdk'], life: number | undefined) {
    const finished = (state: BotWorldState) => !state.inGame || !state.player || state.player.isDead ||
        (life !== undefined && state.player.lifeId !== life) || !cowCombatActive(state);
    try {
        return { state: await sdk.waitForCondition(finished, fightObservationMs, { expectedTimeout: true }), timedOut: false };
    } catch (error) {
        if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        return { state: sdk.getState(), timedOut: true };
    }
}

function isStackable(name: string, count: number) {
    if (count > 1 || /^coins$/i.test(name)) return true;
    if (!stackable.has(name)) {
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        let yes = false;
        try {
            yes = /\*\*Stackable\*\*\s*\|\s*Yes/i.test(
                readFileSync(new URL(`../../wiki/items/${slug}.md`, import.meta.url), 'utf8'),
            );
        } catch {}
        stackable.set(name, yes);
    }
    return stackable.get(name);
}

export async function trainCows(ctx: ScriptContext, checkpoint?: TaskCheckpoint, goal?: MeleeGoal, prayerLevel?: number) {
    const scope = executionContext.getStore();
    const claims = scope?.fleet?.npcClaims;
    const signal = scope?.signal;
    const env = scope?.fleet?.env ?? process.env;
    const key = (npc: NearbyNpc) => JSON.stringify([env.SERVER, ctx.sdk.getState()?.player?.level, npc.index, npc.id]);
    let held: string | undefined;
    function release() {
        if (held && claims?.get(held) === signal) claims?.delete(held);
        held = undefined;
    }
    function free(npc: NearbyNpc) {
        const owner = claims?.get(key(npc));
        return !owner || owner === signal || owner.aborted;
    }
    function reserve(npc: NearbyNpc) {
        signal?.throwIfAborted();
        if (!claims || !signal) return;
        release();
        held = key(npc);
        claims.set(held, signal);
    }
    signal?.addEventListener('abort', release, { once: true });
    try {
        await trainWithTargets(ctx, { free, reserve, release }, checkpoint, goal, prayerLevel);
    } finally {
        signal?.removeEventListener('abort', release);
        release();
    }
}

async function trainWithTargets({ sdk, bot }: ScriptContext, targets: {
    free(npc: NearbyNpc): boolean; reserve(npc: NearbyNpc): void; release(): void;
}, checkpoint?: TaskCheckpoint, goal?: MeleeGoal, prayerLevel?: number) {
    const env = executionContext.getStore()?.fleet?.env ?? process.env;
    const planned = env.RS_PLANNED === '1';
    const focus = melee.find(skill => skill === env.RS_ACTIVITY_SKILL);
    if (!goal && env.RS_ACTIVITY_MELEE_GOAL) goal = parseMeleeGoal(JSON.parse(env.RS_ACTIVITY_MELEE_GOAL));
    const preference = meleeStylePreference(env.RS_ACTIVITY_MELEE_STYLE);
    const trainingGoal: MeleeGoal | undefined = goal ?? (preference ? { type: 'melee-levels', style: preference,
        levels: focus ? { [focus]: 99 } : {} } : undefined);
    let current = '';
    const phase = (name: string) => {
        if (!auditEnabled || current === name) return;
        current = name;
        auditEvent('phase', name, { focus, goal, state: auditFrame(sdk.getState()) });
    };
    phase('combat-requirements');
    reportTaskActivity('Preparing to train melee on cows');
    await sdk.waitForReady();
    const player = sdk.getState()?.player;
    if (player && (player.level !== 0 || player.worldZ >= 4000)) {
        const arrived = await bot.travelTo({ x: 3254, z: 3258, level: 0 }, { tolerance: 2 });
        if (!arrived.success) throw new Error(arrived.message);
    }
    const trackedSkills = goal?.levels.Hitpoints !== undefined ? meleeTargetSkills : melee;
    const stats = () => trackedSkills.map(name => {
        const skill = sdk.getSkill(name);
        if (!skill) throw new Error(`Missing ${name} in game state`);
        return skill;
    });

    async function equipBest() {
        const equipped = sdk.getState()?.equipment.find(item => item.slot === 3);
        for (const [i, name] of swords.entries()) {
            if ((sdk.getSkill('Attack')?.baseLevel ?? 0) < (swordRequirements[i] ?? Infinity)) continue;
            if (equipped?.name === name) return;
            const item = sdk.getInventory().find(item => item.name === name);
            if (item) {
                reportTaskActivity(`Equipping the ${name.toLowerCase()}`);
                const result = await bot.equipItem(item);
                auditEvent(result.success ? 'milestone' : 'setback', result.success ? 'combat-equipped' : 'combat-equip-failed',
                    { item: item.name, message: result.message });
                if (result.success) return;
            }
        }
    }

    async function buryBones() {
        const bones = sdk.getInventory().filter(item => /bones$/i.test(item.name));
        if (bones.length) reportTaskActivity('Burying bones');
        for (const bone of bones) {
            if (prayerLevel !== undefined && goalReached()) return;
            await bot.dismissBlockingUI();
            const live = sdk.getInventory().find(item => item.slot === bone.slot && item.id === bone.id);
            if (!live) continue;
            const bury = live.optionsWithIndex?.find(option => /^bury$/i.test(option.text));
            const sent = await sdk.sendUseItem(live.slot, bury?.opIndex ?? 1);
            const observed = sent.success && await sdk.waitForCondition(s => !s.inventory.some(item => item.slot === bone.slot && item.id === bone.id), 4000).catch(() => null);
            auditEvent(observed ? 'milestone' : 'setback', observed ? 'combat-bones-buried' : 'combat-bury-unconfirmed',
                { item: bone.name, slot: bone.slot, sent: sent.success, message: sent.message });
        }
    }

    async function bankIfFull(restock = false) {
        if (!restock && sdk.getInventory().length < 27) return;
        phase('combat-banking');
        const slotsBefore = sdk.getInventory().length;
        const coinsBefore = sdk.findInventoryItem(/^coins$/i)?.count ?? 0;
        reportTaskActivity('Walking to Al Kharid Bank');
        const walked = await bot.travelTo({ x: 3269, z: 3167, level: 0 }, { tolerance: 3 });
        if (!walked.success) throw new Error(walked.message);
        reportTaskActivity('Opening Al Kharid Bank');
        const bank = await bot.openBank();
        if (!bank.success) throw new Error(bank.message);
        reportTaskActivity('Depositing loot at Al Kharid Bank');
        for (const name of new Set(sdk.getInventory().map(item => item.name))) {
            if (swords.includes(name) || edible.test(name)) continue;
            const coinsToDeposit = (sdk.findInventoryItem(/^coins$/i)?.count ?? 0) - 20;
            if (name === 'Coins' && coinsToDeposit <= 0) continue;
            const deposit = await bot.depositItem(name, name === 'Coins' ? coinsToDeposit : -1);
            if (!deposit.success) throw new Error(deposit.message);
        }
        try {
            if (restock) await meleeFood({ sdk, bot }, checkpoint).withdraw();
        } finally { await bot.closeBank(); }
        console.log('Banked at Al Kharid');
        const slotsAfter = sdk.getInventory().length;
        auditEvent('check', 'combat-bank-space', { outcome: slotsAfter < 27 ? 'complete' : 'failed',
            slotsBefore, slotsAfter, coinsBefore, coinsAfter: sdk.findInventoryItem(/^coins$/i)?.count ?? 0 });
        if (slotsAfter >= 27) throw new Error('Al Kharid bank trip did not free inventory space');
        auditEvent('milestone', 'combat-banked-loot', { slotsFreed: slotsBefore - slotsAfter });
    }

    console.log('Starting cow training', stats().map(skill => [skill.name, skill.baseLevel, skill.experience]));
    function goalReached() {
        if (prayerLevel !== undefined) return (sdk.getSkill('Prayer')?.baseLevel ?? 0) >= prayerLevel;
        if (!goal) return false;
        const state = sdk.getState();
        if (!state?.inGame || sdk.getStateAge() > 10_000) throw new Error('Waiting for fresh melee level data.');
        if (!meleeGoalMet(goal, state.skills)) return false;
        reportTaskActivity('Finishing melee training');
        auditEvent('milestone', 'combat-goal-reached', { goal });
        return true;
    }

    const samePile = (a: GroundItem, b: GroundItem) => a.id === b.id && a.x === b.x && a.z === b.z;
    async function collectLoot() {
        phase('combat-loot');
        reportTaskActivity('Looking for nearby cow drops');
        const started = performance.now();
        await sdk.waitForTicks(1);
        const candidates = sdk.getGroundItems().filter(item => item.distance <= lootRadius && item.reachable !== false
            && (/bones$/i.test(item.name) || (prayerLevel === undefined && isStackable(item.name, item.count))))
            .sort((a, b) => Number(/bones$/i.test(b.name)) - Number(/bones$/i.test(a.name)) || a.distance - b.distance);
        let attempted = 0;
        let picked = 0;
        let stalePiles = 0;
        let skippedForSpace = 0;
        let stopped: string | undefined;
        for (const item of candidates) {
            if (attempted >= lootAttemptLimit || performance.now() - started >= lootBudgetMs) {
                stopped = 'loot-budget';
                break;
            }
            const state = sdk.getState();
            if (!state?.player || state.player.isDead || cowCombatActive(state) || state.dialog?.isOpen
                || state.bank?.isOpen || state.shop?.isOpen || (state.modalInterface ?? -1) >= 0) {
                stopped = 'player-busy';
                break;
            }
            if (!sdk.getGroundItems().some(pile => samePile(pile, item) && pile.reachable !== false && pile.distance <= lootRadius)) {
                stalePiles++;
                continue;
            }
            const inventory = sdk.getInventory();
            if (inventory.length >= 28 && !inventory.some(slot => slot.id === item.id && isStackable(slot.name, slot.count))) {
                skippedForSpace++;
                continue;
            }
            const count = (items: typeof inventory) => items.reduce((sum, slot) => sum + (slot.id === item.id ? slot.count : 0), 0);
            const before = count(inventory);
            attempted++;
            reportTaskActivity(/bones$/i.test(item.name) ? 'Picking up bones' : 'Collecting nearby loot');
            const evidence = { id: item.id, item: item.name, count: item.count, x: item.x, z: item.z };
            const budgetLeft = Math.max(1, Math.floor(lootBudgetMs - (performance.now() - started)));
            const outcome = await auditOperation('cow-pickup', 'Pick up a nearby pile and verify the inventory gain', evidence,
                () => sdk.getState(), () => withExecutionDeadline<{ outcome: string; message?: string; gained?: number }>(
                    budgetLeft, async () => {
                        const sent = await sdk.sendPickup(item.x, item.z, item.id);
                        if (!sent.success) return { outcome: 'dispatch-failed', message: sent.message };
                        const remaining = Math.max(1, Math.min(pickupConfirmationMs, Math.floor(lootBudgetMs - (performance.now() - started))));
                        const observed = await sdk.waitForCondition(next => count(next.inventory) > before
                            || !next.groundItems.some(pile => samePile(pile, item)), remaining, { expectedTimeout: true })
                            .catch(error => {
                                if (error instanceof Error && error.message === 'waitForCondition timed out') return sdk.getState();
                                throw error;
                            });
                        const gained = observed ? count(observed.inventory) - before : 0;
                        if (gained > 0) return { outcome: 'picked', gained };
                        return { outcome: observed?.groundItems.some(pile => samePile(pile, item)) ? 'unconfirmed' : 'pile-disappeared' };
                    }, () => ({ outcome: 'loot-budget-expired' })), result => result);
            if (outcome.outcome === 'picked') picked++;
            auditEvent(outcome.outcome === 'picked' ? 'milestone' : 'setback',
                outcome.outcome === 'picked' ? 'combat-loot-picked' : 'combat-loot-failed', { ...evidence, ...outcome });
        }
        if (candidates.length) auditEvent('result', 'combat-loot-pass', { outcome: stopped ?? 'finished',
            candidateCount: candidates.length, attempted, picked, stalePiles, skippedForSpace, elapsedMs: Math.round(performance.now() - started) });
    }

    const blockedTargets = new Map<number, { id: number; until: number }>();
    function availableCow() {
        const state = sdk.getState();
        if (!state) return;
        for (const [index, blocked] of blockedTargets) {
            if (blocked.until <= state.tick) blockedTargets.delete(index);
        }
        return closestNpc(state.nearbyNpcs, cow, /^attack$/i, true,
            npc => npc.hp !== 0 && blockedTargets.get(npc.index)?.id !== npc.id && targets.free(npc));
    }

    let busyWaits = 0;
    let fights = 0;
    let misses = 0;
    for (;;) {
        const entry = sdk.getState()?.player;
        if (entry?.isDead) {
            targets.release();
            phase('combat-respawn');
            reportTaskActivity('Waiting to respawn after combat');
            auditEvent('setback', 'activity-death', { before: auditFrame(sdk.getState()) });
            await sdk.waitForCondition(state => state.inGame && !!state.player && !state.player.isDead &&
                state.player.lifeId !== entry.lifeId, Infinity);
            auditEvent('milestone', 'activity-respawned', { after: auditFrame(sdk.getState()) });
            continue;
        }
        if (goalReached()) return;
        // A resumed run may already have a defeated cow's bones nearby.
        // Collect them before attacking again even if the combat flag is stale.
        if (prayerLevel !== undefined && !cowCombatActive(sdk.getState()) &&
            sdk.getGroundItems().some(item => /bones$/i.test(item.name) && item.distance <= lootRadius && item.reachable !== false)) {
            await bot.dismissBlockingUI();
            await collectLoot();
        }
        await equipBest();
        await buryBones();
        if (prayerLevel !== undefined && goalReached()) return;
        const before = stats();
        if (prayerLevel === undefined && !goal && !planned && before.every(skill => skill.baseLevel >= 99)) {
            reportTaskActivity('Finishing melee training');
            console.log('Confirmed 99/99/99', before);
            auditEvent('milestone', 'combat-goal-reached');
            return;
        }
        await bankIfFull();
        const player = sdk.getState()?.player;
        if (player && player.hp < Math.max(8, player.maxHp / 3)) {
            phase('combat-recovery');
            const food = sdk.getInventory().find(item => edible.test(item.name));
            if (food) {
                reportTaskActivity('Eating to recover Hitpoints', {decision:`At ${player.hp} HP, the script pauses combat to eat ${food.name}.`});
                const result = await bot.eatFood(food);
                auditEvent(result.success ? 'milestone' : 'setback', result.success ? 'food-eaten' : 'food-eat-failed',
                    { item: food.name, hpBefore: player.hp, hpGained: result.hpGained, message: result.message });
            } else if (player.hp <= 6) {
                auditEvent('check', 'combat-food-available', { outcome: 'failed', hp: player.hp });
                await bankIfFull(true);
                if (!sdk.getInventory().some(item => edible.test(item.name))) throw new Error('Low HP and out of food');
                continue;
            }
        }

        if (goalReached()) return;
        const state = sdk.getState();
        const combat = state?.combatStyle;
        const legacySkill = trainingGoal ? undefined : before.find(s => s.name === focus) ??
            before.filter(s => s.baseLevel < 99).sort((a, b) => a.experience - b.experience)[0] ?? before[0];
        const style = trainingGoal ? meleeTrainingStyle(trainingGoal, state?.skills ?? [], combat)
            : combat?.styles.find(s => legacySkill && s.trainsSkills.includes(legacySkill.name));
        if (!style) throw new Error('No combat style for ' + legacySkill?.name);
        const training = trainingGoal ? style.trainsSkills.join('/') : legacySkill?.name;
        if (combat?.currentStyle !== style.index) {
            phase('combat-style');
            reportTaskActivity(/^(accurate|aggressive|controlled|defensive)$/i.test(style.type)
                ? `Selecting the ${style.type.toLowerCase()} melee style` : 'Changing melee combat style', training ? {purpose:`This style trains ${training}.`} : undefined);
            const change = await sdk.sendSetCombatStyle(style.index);
            if (!change.success) throw new Error(change.message);
            await sdk.waitForCondition(s => s.combatStyle?.currentStyle === style.index, 6000);
            auditEvent('milestone', 'combat-style-confirmed', { skill: training, index: style.index });
        }
        await checkpoint?.();
        let roundStarted = performance.now();
        let roundTarget: NearbyNpc | undefined;
        const roundLife = sdk.getState()?.player?.lifeId;
        const roundTick = sdk.getState()?.tick ?? 0;
        if (!cowCombatActive(sdk.getState())) {
            targets.release();
            let target = availableCow();
            if (!target) {
                phase('combat-search');
                // A crowded pen needs a short wait, not an immediate walk to another waypoint.
                if (busyWaits < 3 && closestNpc(sdk.getState()?.nearbyNpcs ?? [], cow, /^attack$/i, false, npc => npc.hp !== 0)) {
                    busyWaits++;
                    reportTaskActivity('Waiting for a free cow');
                    await sdk.waitForTicks(3);
                    continue;
                }
                busyWaits = 0;
                reportTaskActivity('Looking for cows in the Lumbridge pen');
                const penSpots = [[3254, 3258], [3265, 3262], [3248, 3284], [3258, 3292]] as const;
                const [x, z] = penSpots[misses % penSpots.length] ?? penSpots[0];
                const walk = await bot.walkTo(x, z, 2);
                console.log('Cow pen rescan', { x, z, success: walk.success, message: walk.message });
                await sdk.waitForTicks(3);
                target = availableCow();
                if (!target) auditEvent('setback', 'combat-target-unavailable', { waypoint: { x, z },
                    misses: misses + 1, blockedTargets: blockedTargets.size, walk: { success: walk.success, message: walk.message }, after: auditFrame(sdk.getState()) });
                if (!target && ++misses >= 20) throw new Error('No reachable cow after rescanning the Lumbridge pen');
                if (!target) continue;
            }
            if (goalReached()) return;
            busyWaits = 0;
            targets.reserve(target);
            phase('combat-fight');
            roundStarted = performance.now();
            const animal = /^cow calf$/i.test(target.name) ? 'cow calf' : 'cow';
            reportTaskActivity(`Attacking a ${animal}`);
            roundTarget = target;
            const attack = await auditOperation('cow-attack', 'Engage the selected reachable cow',
                { id: target.id, index: target.index, x: target.x, z: target.z }, () => sdk.getState(),
                () => bot.attack(target), result => ({ outcome: result.success ? 'engaged' : 'unconfirmed',
                    reason: result.reason, message: result.message }));
            auditEvent(attack.success ? 'milestone' : 'setback', attack.success ? 'combat-engaged' : 'combat-engage-failed',
                { target: { id: target.id, index: target.index, x: target.x, z: target.z }, skill: training,
                    reason: attack.reason, message: attack.message, after: auditFrame(sdk.getState()) });
            if (!attack.success) {
                targets.release();
                if (attack.reason === 'npc_not_found' || attack.reason === 'already_in_combat') {
                    blockedTargets.set(target.index, { id: target.id, until: (sdk.getState()?.tick ?? 0) + targetRetryTicks });
                }
                reportTaskActivity('Waiting to try another cow');
                await sdk.waitForTicks(3);
                if (++misses >= 12) throw new Error(`Could not engage a cow: ${attack.message}`);
                continue;
            }
            console.log('Attacking', target.name, target.x, target.z, 'for', training);
            reportTaskActivity(`Fighting a ${animal}`);
        } else {
            const current = sdk.getState();
            const combat = current?.player?.combat;
            roundTarget = combat?.targetType === 'npc' ? current?.nearbyNpcs.find(npc => npc.index === combat.targetIndex) : undefined;
            reportTaskActivity('Finishing the current fight');
        }
        phase('combat-fight');
        misses = 0;
        const observation = await observeCowRound(sdk, roundLife);
        const observed = observation.state;
        const lifeChanged = roundLife !== undefined && observed?.player?.lifeId !== roundLife;
        if (observation.timedOut && observed?.inGame && observed.player && !observed.player.isDead && !lifeChanged &&
            cowCombatActive(observed)) {
            auditEvent('check', 'combat-round-observation', { outcome: 'still-fighting',
                target: roundTarget && { id: roundTarget.id, index: roundTarget.index }, after: auditFrame(observed) });
            // If a living cow is still selected but no hit was observed in
            // this window, refresh that same target instead of waiting on a
            // stale selection forever (including on resume after its respawn).
            const target = observed.nearbyNpcs.find(npc => npc.index === observed.player!.combat.targetIndex &&
                observed.player!.combat.targetType === 'npc' && cow.test(npc.name) && npc.hp !== 0 && npc.reachable !== false);
            const recentHit = target && ((target.lastCombatTick ?? -1) >= roundTick ||
                observed.combatEvents.some(event => event.tick >= roundTick &&
                    ((event.type === 'damage_dealt' && event.targetType === 'npc' && event.targetIndex === target.index) ||
                    (event.type === 'damage_taken' && event.sourceType === 'npc' && event.sourceIndex === target.index))));
            if (target && !recentHit && targets.free(target)) {
                const refreshed = await bot.attack(target);
                auditEvent('check', 'combat-target-refreshed', { index: target.index, outcome: refreshed.success ? 'dispatched' : 'unconfirmed',
                    message: refreshed.message, after: auditFrame(sdk.getState()) });
            }
            // Recheck health, gear and the live target on the next pass.
            continue;
        }
        targets.release();
        if (observed?.player?.combat.inCombat && !cowCombatActive(observed)) {
            auditEvent('check', 'combat-target-cleared', { outcome: 'target-defeated-or-absent',
                index: observed.player.combat.targetIndex, after: auditFrame(observed) });
        }
        const experience = before.map(s => ({ skill: s.name,
            gained: Math.max(0, (sdk.getSkill(s.name)?.experience ?? s.experience) - s.experience) }));
        const xpGained = experience.reduce((sum, s) => sum + s.gained, 0);
        // The SDK can acknowledge an already-selected cow before combat actually starts.
        // An ended round with no XP and the same live NPC needs the regular contention backoff.
        let retryAfterTick: number | undefined;
        if (!xpGained && roundTarget && observed?.inGame && observed.player && !observed.player.isDead &&
            !lifeChanged && !cowCombatActive(observed) && observed.nearbyNpcs.some(npc =>
                npc.index === roundTarget.index && npc.id === roundTarget.id && npc.hp !== 0)) {
            retryAfterTick = observed.tick + targetRetryTicks;
            blockedTargets.set(roundTarget.index, { id: roundTarget.id, until: retryAfterTick });
        }
        auditEvent(xpGained ? 'milestone' : 'setback', xpGained ? 'combat-round-xp-gained' : 'combat-round-no-xp',
            { xpGained, experience, retryAfterTick, target: roundTarget && { id: roundTarget.id, index: roundTarget.index, x: roundTarget.x, z: roundTarget.z },
                elapsedMs: Math.round(performance.now() - roundStarted), after: auditFrame(sdk.getState()) });
        if (sdk.getState()?.player?.isDead || lifeChanged) {
            phase('combat-respawn');
            reportTaskActivity('Waiting to respawn after combat');
            auditEvent('setback', 'activity-death', { before: auditFrame(sdk.getState()) });
            console.log('Waiting for respawn');
            await sdk.waitForCondition(s => s.inGame && !!s.player && !s.player.isDead &&
                (roundLife === undefined || s.player.lifeId !== roundLife), Infinity);
            auditEvent('milestone', 'activity-respawned', { after: auditFrame(sdk.getState()) });
        }
        if (!lifeChanged && !sdk.getState()?.player?.isDead && !cowCombatActive(sdk.getState()) &&
            (xpGained > 0 || (prayerLevel !== undefined && roundTarget !== undefined))) await collectLoot();
        const after = stats();
        if (after.some(now => before.some(previous => previous.name === now.name && now.experience > previous.experience))) fights++;
        console.log(JSON.stringify({ fightsWithXp: fights, tick: sdk.getState()?.tick, skills: after.map(s => [s.name, s.baseLevel, s.experience]) }));
    }
}

export function runCowTraining(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to train melee on cows');
    return runScript(withTaskUpdateCheckpoints(trainCows), { printState: false, connection });
}

if (import.meta.main) {
    const result = await runCowTraining();
    if (!result.success) process.exitCode = 1;
}

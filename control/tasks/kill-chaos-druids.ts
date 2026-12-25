import { taskEnv } from '../fleet-task';
import { CombatTargetGuard } from '../../sdk/combat-target-guard';
import { depositLoadoutSurplus } from './loadout';
import { countItems } from '../../sdk/action-quantity';
import { auditEnabled, auditEvent, auditFeedback, auditFrame } from '../../sdk/audit-trace';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { ActionResult, BotWorldState, GroundItem, NearbyNpc } from '../../sdk/types';
import { bankLocations } from '../bank-locations';
import { reportTaskActivity } from '../dashboard-task-activity';
import { equipBankedMeleeGear, meleeEquipmentUpgrades } from '../melee-equipment';
import { meleeFood } from '../melee-food';
import { meleeSkills, meleeStylePreference, meleeTrainingStyle, parseMeleeGoal, type MeleeGoal } from '../melee-training';
import { planDruidSpawn, trackChaosDruidRespawns, type DruidPrediction } from './chaos-druid-respawns';
import { tileDistance, towerFloor, towerRoute, type TowerTile } from './chaos-druid-tower';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const bank = { ...bankLocations.ardougne, level: 0 };
const door = { id: 2554, x: 2565, z: 3356, level: 0 };
const insideDoor = { x: door.x - 1, z: door.z, level: door.level };
const druid = 181;
const maxStateAgeMs = 10_000;
const coin = 995;
const vialOfWater = 227;
const snapeGrass = 231;
const rune = /\brune$/i;
const herb = /^(?:unidentified )?herb$/i;

class FreshPlayerStateError extends Error {
    constructor() {
        super('Waiting for fresh game state');
    }
}

const isStackableLoot = (item: GroundItem) => item.id === coin || rune.test(item.name);
const isLoot = (item: GroundItem) => isStackableLoot(item) || item.id === vialOfWater || item.id === snapeGrass || herb.test(item.name);

function configuredMeleeGoal() {
    const goal = taskEnv().RS_ACTIVITY_MELEE_GOAL;
    return goal ? parseMeleeGoal(JSON.parse(goal)) : undefined;
}

export async function killChaosDruids(context: ScriptContext, checkpoint?: TaskCheckpoint,
    goal = configuredMeleeGoal()) {
    const { sdk, bot } = context;
    await sdk.waitForReady();
    const preference = meleeStylePreference(taskEnv().RS_ACTIVITY_MELEE_STYLE);
    const skill = meleeSkills.find(name => name === taskEnv().RS_ACTIVITY_SKILL);
    const training: MeleeGoal | undefined = goal ?? (preference || skill
        ? { type: 'melee-levels', style: preference ?? 'Balanced', levels: skill ? { [skill]: 99 } : {} } : undefined);
    const equipment = meleeEquipmentUpgrades(context);
    const food = meleeFood(context, checkpoint);
    const lifeId = sdk.getState()?.player?.lifeId;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    let lastPhase = '';
    const guard = new CombatTargetGuard();
    const routeRetryAt = new Map<number, number>();
    const armedRespawns = new Map<number, number>();
    let staging: DruidPrediction | undefined;
    let supportsClientAttackWindow = true;
    const lootRetryAt = new Map<string, number>();
    const respawns = trackChaosDruidRespawns(observation => {
        guard.forget(observation.index);
        routeRetryAt.delete(observation.index);
        const state = sdk.getState();
        const player = state?.player;
        const adjacent = !!player && tileDistance({ x: player.worldX, z: player.worldZ }, observation) === 1;
        const position = adjacent ? 'adjacent' : player?.combat.inCombat ? 'in_combat' :
            staging?.index === observation.index ? 'still_staging' : staging ? 'staging_another_spawn' : 'no_staging_plan';
        auditEvent('milestone', 'chaos-druid-respawn-observed', {
            ...observation, state: auditFrame(state), plannedIndex: staging?.index, position,
        });
    });
    const npcTile = (npc: NearbyNpc) => ({ x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z });
    let lastRoster: string | undefined;
    let rosterTick = -1;
    let stocked = false;

    function insideTower(state: BotWorldState) {
        const p = state.player;
        return !!(state.inGame && p && !p.isDead && p.lifeId === lifeId &&
            p.level === door.level && towerFloor(p.worldX, p.worldZ));
    }

    function observeRespawns(state: BotWorldState) {
        const inside = insideTower(state);
        const nearby = state.nearbyNpcs.filter(npc => npc.id === druid);
        respawns.observe(state.tick, inside ? nearby.flatMap(npc => {
            const tile = npcTile(npc);
            return towerFloor(tile.x, tile.z) ? [{ index: npc.index, ...tile }] : [];
        }) : undefined);
        if (!auditEnabled) return;
        if (!inside) {
            if (lastRoster !== undefined) auditEvent('state', 'chaos-druid-visibility-ended', { state: auditFrame(state) });
            lastRoster = undefined;
            return;
        }
        for (const appearance of state.adjacentNpcAppearances ?? []) {
            if (appearance.id === druid && appearance.level === door.level && towerFloor(appearance.x, appearance.z)) {
                auditEvent('milestone', 'chaos-druid-adjacent-appearance', { ...appearance });
            }
        }
        const druids = nearby.map(npc => ({
            index: npc.index, tile: npcTile(npc), rendered: { x: npc.x, z: npc.z },
            hp: npc.hp, inCombat: npc.inCombat, targetIndex: npc.targetIndex, reachable: npc.reachable,
        })).sort((a, b) => a.index - b.index);
        const roster = JSON.stringify(druids.map(({ rendered, ...current }) => current));
        if (lastRoster === roster && state.tick < rosterTick + 25) return;
        lastRoster = roster;
        rosterTick = state.tick;
        auditEvent('state', 'chaos-druid-positions', { state: auditFrame(state), druids });
    }

    function selectTarget(state: BotWorldState) {
        if (!insideTower(state) || state.player!.combat.inCombat) return;
        const from = { x: state.player!.worldX, z: state.player!.worldZ };
        return state.nearbyNpcs.flatMap(npc => {
            if (npc.id !== druid || npc.hp === 0 || npc.inCombat ||
                guard.blockedUntil(npc, state.tick) || (routeRetryAt.get(npc.index) ?? 0) > state.tick) return [];
            const attack = npc.optionsWithIndex.find(option => /^attack$/i.test(option.text));
            const tile = npcTile(npc);
            const route = attack && towerRoute(from, tile, 1);
            if (!attack || !route || (!route.length && npc.reachable === false)) return [];
            return [{ npc, tile, route, opIndex: attack.opIndex, fresh: respawns.justRespawned(npc.index, state.tick) }];
        }).sort((a, b) => a.route.length - b.route.length || Number(b.fresh) - Number(a.fresh))[0];
    }

    async function waitForTargetUpdate(before: BotWorldState) {
        await sdk.waitForCondition(state => !insideTower(state) || state.tick !== before.tick || !!selectTarget(state), 6000);
    }

    async function towerStep(step: TowerTile, purpose: 'attack' | 'spawn' | 'loot' | 'exit', index?: number) {
        const before = sdk.getState()!;
        const { worldX: x, worldZ: z } = player();
        const from = { x, z };
        if (!insideTower(before) || tileDistance(from, step) !== 1 || towerRoute(from, step)?.length !== 1) {
            auditEvent('setback', 'chaos-druid-step-blocked', { purpose, index, step, state: auditFrame(before) });
            return false;
        }
        const sent = await sdk.sendWalk(step.x, step.z, false);
        const after = sent.success ? await sdk.waitForCondition(state => !insideTower(state) ||
            (state.player!.worldX === step.x && state.player!.worldZ === step.z) ||
            state.tick >= before.tick + 2, 6000) : sdk.getState()!;
        const arrived = insideTower(after) && after.player!.worldX === step.x && after.player!.worldZ === step.z;
        auditEvent(arrived ? 'result' : 'setback', 'chaos-druid-tower-step', {
            purpose, index, step, outcome: arrived ? 'arrived' : 'unconfirmed', message: sent.message,
            before: auditFrame(before), after: auditFrame(after),
        });
        if (!sent.success && after.tick === before.tick) await sdk.waitForTicks(1);
        return arrived;
    }

    function hasFreshPlayer(state: BotWorldState | null): state is BotWorldState & { player: NonNullable<BotWorldState['player']> } {
        return !!(state?.inGame && state.player && sdk.getStateAge() <= maxStateAgeMs);
    }

    function player() {
        const state = sdk.getState();
        if (!hasFreshPlayer(state)) throw new FreshPlayerStateError();
        if (state.player.isDead || state.player.lifeId !== lifeId) throw new Error('Died while killing Chaos druids');
        return state.player;
    }

    function inTower() {
        const { level, worldX, worldZ } = player();
        return level === door.level && towerFloor(worldX, worldZ);
    }

    function phase(name: string, label: string) {
        if (lastPhase === name) return;
        lastPhase = name;
        reportTaskActivity(label);
        auditEvent('phase', name, { state: auditFrame(sdk.getState()) });
    }

    function requireSuccess(result: { success: boolean; message: string }) {
        if (!result.success) throw new Error(result.message);
    }

    async function recoverHealth() {
        const current = player();
        if (!food.needsHealing(current)) return true;
        const meal = food.next();
        if (!meal) return false;
        phase('chaos-druid-food', 'Eating to recover Hitpoints');
        const result = await bot.eatFood(meal);
        auditEvent(result.success ? 'milestone' : 'setback', 'chaos-druid-eat', {
            item: meal.name, hpBefore: current.hp, ...result,
        });
        requireSuccess(result);
        return true;
    }

    async function crossDoor(entering: boolean) {
        if (inTower() === entering) return true;
        const approach = entering ? door : insideDoor;
        const atApproach = () => {
            const { level, worldX, worldZ } = player();
            return level === approach.level && worldX === approach.x && worldZ === approach.z;
        };
        const isTowerDoor = (loc: typeof door) =>
            loc.id === door.id && loc.x === door.x && loc.z === door.z && loc.level === door.level;
        let failure = 'The door did not move the player across';
        const maxAttempts = entering ? 40 : 6;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            if (inTower() === entering) return true;
            if (entering && !await recoverHealth()) return false;
            phase('chaos-druid-door', entering ? 'Picking the Chaos Druid Tower lock' : 'Leaving Chaos Druid Tower');
            if (!atApproach()) {
                if (entering) {
                    const walked = await bot.travelTo(approach, { tolerance: 0 });
                    if (!walked.success) failure = walked.message;
                } else {
                    const { worldX: x, worldZ: z } = player();
                    const from = { x, z };
                    const route = towerRoute(from, approach);
                    if (!route?.length) throw new Error('No interior route to the Chaos Druid Tower exit');
                    for (const step of route) {
                        if (!await towerStep(step, 'exit')) break;
                    }
                }
                if (inTower() === entering) return true;
            }
            if (atApproach()) {
                const closed = sdk.getState()?.nearbyLocs.some(isTowerDoor) || (await sdk.scanNearbyLocs(4)).some(isTowerDoor);
                if (closed) {
                    await bot.dismissBlockingUI();
                    const result = await sdk.sendInteractLoc(door.x, door.z, door.id, entering ? 2 : 1);
                    failure = result.success ? 'The door did not move the player across' : result.message;
                } else {
                    failure = 'The closed tower door was not observed';
                }
            }
            await sdk.waitForTicks(3);
            if (inTower() === entering) {
                auditEvent('milestone', entering ? 'chaos-druid-tower-entered' : 'chaos-druid-tower-exited',
                    { attempt, after: auditFrame(sdk.getState()) });
                return true;
            }
        }
        throw new Error(`Could not ${entering ? 'enter' : 'exit'} Chaos Druid Tower after ${maxAttempts} attempts: ${failure}`);
    }

    async function equipBest() {
        if (player().combat.inCombat || !equipment.bestCarried()) return;
        phase('chaos-druid-kit', 'Equipping better melee gear');
        await equipment.equipAvailable(result =>
            auditEvent(result.equipped ? 'milestone' : 'setback', 'chaos-druid-equipment', result));
    }

    async function depositBackpack() {
        const meals = new Set(food.carried().map(item => item.id));
        await depositLoadoutSurplus(context, id => meals.has(id) ? Infinity : 0);
        const retained = food.retainedForTrip();
        await depositLoadoutSurplus(context, id => retained.get(id) ?? 0);
    }

    async function bankTrip() {
        staging = undefined;
        await crossDoor(false);
        phase('chaos-druid-bank', `Banking loot and restocking at ${bank.name}`);
        requireSuccess(await bot.travelTo(bank, { tolerance: 2 }));
        await equipBest();
        requireSuccess(await bot.openBank());
        try {
            await depositBackpack();
            await equipBankedMeleeGear(context, {
                equipment, equipBest, depositBackpack,
                beforeReturn: () => phase('chaos-druid-bank', `Banking replaced gear at ${bank.name}`),
                onWithdrawalFailure: (item, message) => auditEvent('setback', 'chaos-druid-gear-withdrawal', { item: item.name, message }),
            });
            await food.withdraw();
        } finally {
            requireSuccess(await bot.closeBank());
        }
        const meals = food.carried();
        if (!meals.length) throw new Error(`${bank.name} has no usable food for Chaos druids`);
        auditEvent('milestone', 'chaos-druid-bank-trip', { bank: bank.name, food: meals.map(item => item.name) });
        stocked = true;
        await checkpoint?.();
    }

    async function collectLoot(before: BotWorldState) {
        const { worldX: x, worldZ: z } = player();
        const from = { x, z };
        const loot = sdk.getGroundItems().flatMap(item => {
            const key = `${item.id}:${item.x}:${item.z}`;
            if (!isLoot(item) || item.reachable === false || (lootRetryAt.get(key) ?? 0) > before.tick) return [];
            const route = towerRoute(from, item);
            return route ? [{ item, route, key }] : [];
        }).sort((a, b) => a.route.length - b.route.length)[0];
        if (!loot) return false;
        phase('chaos-druid-loot', 'Collecting Chaos druid drops');
        const { item, route, key } = loot;
        const step = route[0];
        if (step) {
            if (!await towerStep(step, 'loot')) lootRetryAt.set(key, sdk.getState()!.tick + 8);
            return true;
        }

        const countBefore = count(item.id);
        const sent = await sdk.sendPickup(item.x, item.z, item.id);
        const after = sent.success ? await sdk.waitForCondition(state => !insideTower(state) ||
            countItems(state.inventory, item.id) > countBefore || !!selectTarget(state) || state.tick >= before.tick + 2, 6000)
            : sdk.getState()!;
        const gained = countItems(after.inventory, item.id) - countBefore;
        if (gained <= 0) lootRetryAt.set(key, after.tick + 3);
        auditEvent(gained > 0 ? 'milestone' : 'result', 'chaos-druid-pickup', {
            item: item.name, id: item.id, gained, message: sent.message, after: auditFrame(after),
        });
        if (!sent.success && after.tick === before.tick) await sdk.waitForTicks(1);
        return true;
    }

    async function attackFromInside(initial: NonNullable<ReturnType<typeof selectTarget>>) {
        phase('chaos-druid-fight', 'Fighting a Chaos druid');
        const step = initial.route[0];
        if (step) {
            const arrived = await towerStep(step, 'attack', initial.npc.index);
            if (!arrived) routeRetryAt.set(initial.npc.index, (sdk.getState()?.tick ?? 0) + 2);
            return;
        }

        await bot.dismissBlockingUI();
        const before = sdk.getState()!;
        const target = selectTarget(before);
        if (!target || target.route.length) return;
        const index = target.npc.index;
        auditEvent('intent', target.fresh ? 'chaos-druid-attack-on-respawn' : 'chaos-druid-attack', {
            index, tile: target.tile, before: auditFrame(before),
        });
        guard.begin(before, target.npc);
        const sent = await sdk.sendInteractNpc(index, target.opIndex);
        await observeAttack(before, index, sent);
    }

    async function observeAttack(before: BotWorldState, index: number, sent: ActionResult) {
        const dispatchedTick = typeof sent.data?.tick === 'number' ? sent.data.tick : before.tick;
        const ownEvents = (state: BotWorldState) => state.combatEvents.filter(event => event.targetType === 'npc' &&
            event.targetIndex === index && (event.observationId !== undefined
                ? event.observationId > (before.revision ?? before.tick) : event.tick > before.tick));
        const fighting = (state: BotWorldState) => state.player?.combat.inCombat &&
            state.player.combat.targetType === 'npc' && state.player.combat.targetIndex === index;
        const after = sent.success ? await sdk.waitForCondition(state => !insideTower(state) || fighting(state) ||
            ownEvents(state).some(event => event.type === 'kill' || event.type === 'damage_dealt') ||
            state.tick >= dispatchedTick + 3, 6000) : sdk.getState()!;
        const events = ownEvents(after);
        if (events.some(event => event.type === 'kill' || (event.type === 'damage_dealt' && event.damage > 0))) {
            guard.forget(index);
        }
        if (events.some(event => event.type === 'kill')) {
            auditEvent('milestone', 'chaos-druid-killed', { index, after: auditFrame(after) });
        } else if (!fighting(after) && !events.some(event => event.type === 'damage_dealt')) {
            guard.defer(after, { id: druid, index });
            auditEvent('setback', 'chaos-druid-engage', {
                index, message: sent.success ? 'No combat engagement observed' : sent.message,
                feedback: auditFeedback(after, before.tick), after: auditFrame(after),
            });
            if (after.tick === before.tick) await sdk.waitForTicks(1);
        }
    }

    async function hunt() {
        for (;;) {
            const healthy = await recoverHealth();
            if (!healthy || sdk.getInventory().length >= 27 || (!stocked && !inTower())) await bankTrip();
            if (!inTower()) {
                staging = undefined;
                if (!await crossDoor(true)) await bankTrip();
                continue;
            }
            stocked = true;
            guard.observe(sdk.getState());

            if (player().combat.inCombat) {
                await sdk.waitForTicks(1);
                continue;
            }
            await checkpoint?.();
            if (training) {
                const state = sdk.getState()!;
                const style = meleeTrainingStyle(training, state.skills, state.combatStyle);
                if (style && state.combatStyle?.currentStyle !== style.index) {
                    const changed = await sdk.sendSetCombatStyle(style.index);
                    if (!changed.success) throw new Error(changed.message);
                    await sdk.waitForCondition(next => next.combatStyle?.currentStyle === style.index, 6_000);
                }
            }
            const before = sdk.getState()!;
            const from = { x: before.player!.worldX, z: before.player!.worldZ };
            const predictions = respawns.upcoming(before.tick);
            const upcoming = planDruidSpawn(from, before.tick, predictions, staging);
            const target = selectTarget(before);
            if (target && (!upcoming || !target.route.length)) {
                if (upcoming) auditEvent('result', 'chaos-druid-spawn-plan', {
                    index: upcoming.index, reason: 'adjacent_target', targetIndex: target.npc.index, state: auditFrame(before),
                });
                staging = undefined;
                await attackFromInside(target);
                continue;
            }

            if (staging && staging.index !== upcoming?.index) auditEvent('result', 'chaos-druid-spawn-plan', {
                index: staging.index, reason: predictions.some(prediction => prediction.index === staging?.index) ?
                    'arrival_too_late' : 'prediction_ended', state: auditFrame(before),
            });
            staging = upcoming;
            if (upcoming) {
                const { index, expectedAt, earliestAt, latestAt, spawn, route, arrivesAt } = upcoming;
                phase('chaos-druid-respawn', 'Waiting beside the next Chaos druid spawn');
                const step = route[0];
                if (!step && supportsClientAttackWindow && before.tick >= earliestAt - 1 &&
                    armedRespawns.get(index) !== expectedAt && typeof sdk.sendAttackNpcOnAppearance === 'function') {
                    armedRespawns.set(index, expectedAt);
                    const result = await sdk.sendAttackNpcOnAppearance(index, druid,
                        { x: spawn.x, z: spawn.z, level: door.level }, expectedAt, { startTick: earliestAt - 1, throughTick: latestAt });
                    auditEvent('result', 'chaos-druid-client-attack-window', {
                        index, spawn, expectedAt, earliestAt, latestAt, success: result.success, reason: result.reason,
                        checks: result.data?.checks, dispatchTick: result.success ? result.data?.tick : undefined,
                        trigger: result.data?.trigger, visibilityToDispatchMs: result.data?.visibilityToDispatchMs,
                        socketToDispatchMs: result.data?.socketToDispatchMs,
                        before: auditFrame(before), after: auditFrame(sdk.getState()),
                    });
                    if (result.success) {
                        // The client can attack a respawn before it appears in our local snapshot.
                        const live = sdk.getState();
                        const spawned = live?.nearbyNpcs.find(n => n.index === index && n.id === druid);
                        if (live && spawned) guard.begin(live, spawned);
                        await observeAttack(before, index, result);
                    } else if (/unknown action|unsupported/i.test(result.message)) {
                        supportsClientAttackWindow = false;
                    }
                    continue;
                }
                if (step) {
                    auditEvent('intent', 'chaos-druid-stage', {
                        index, expectedAt, earliestAt, latestAt, arrivesAt, spawn, step, steps: route.length, before: auditFrame(before),
                        predictions: predictions.map(({ index, expectedAt, earliestAt, latestAt }) => ({ index, expectedAt, earliestAt, latestAt })),
                    });
                    if (!await towerStep(step, 'spawn', index)) staging = undefined;
                    continue;
                }
            } else if (await collectLoot(before)) {
                continue;
            } else {
                phase('chaos-druid-search', 'Waiting for an available Chaos druid in the tower');
            }
            await waitForTargetUpdate(before);
        }
    }

    player();
    if ((sdk.getSkill('Thieving')?.baseLevel ?? 0) < 46) {
        throw new Error('Chaos Druid Tower requires level 46 Thieving to pick the entrance lock');
    }
    observeRespawns(sdk.getState()!);
    const stopObserving = sdk.onStateUpdate(observeRespawns);
    try {
        for (;;) {
            try {
                await hunt();
                return;
            } catch (error) {
                if (!(error instanceof FreshPlayerStateError)) throw error;
                const last = sdk.getState();
                auditEvent('setback', 'chaos-druid-player-state-gap', {
                    ageMs: sdk.getStateAge(), inGame: last?.inGame ?? false, hasPlayer: !!last?.player,
                    state: auditFrame(last),
                });
                await sdk.waitForCondition(hasFreshPlayer, maxStateAgeMs);
                player();
                staging = undefined;
                auditEvent('result', 'chaos-druid-player-state-recovered', { state: auditFrame(sdk.getState()) });
            }
        }
    } finally {
        stopObserving();
    }
}

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to kill Chaos druids in Ardougne');
    return runScript(withTaskUpdateCheckpoints(killChaosDruids), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();

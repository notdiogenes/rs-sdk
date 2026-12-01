import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { withExecutionDeadline } from '../../sdk/execution-context';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { GroundItem } from '../../sdk/types';
import { bankLocations } from '../bank-locations';
import { reportTaskActivity } from '../dashboard-task-activity';
import { meleeEquipmentUpgrades } from '../melee-equipment';
import { meleeFood } from '../melee-food';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const bank = { ...bankLocations.ardougne, level: 0 };
const door = { id: 2554, x: 2565, z: 3356, level: 0 };
const insideDoor = { x: door.x - 1, z: door.z, level: door.level };
const druid = 181;
const coin = 995;
const vialOfWater = 227;
const snapeGrass = 231;
const rune = /\brune$/i;

// The ground-floor spawns and the western side of the entrance share this room.
const towerFloor = (x: number, z: number) => x >= 2560 && x <= 2564 && z >= 3354 && z <= 3358;
const isStackableLoot = (item: GroundItem) => item.id === coin || rune.test(item.name);
const isLoot = (item: GroundItem) => isStackableLoot(item) || item.id === vialOfWater || item.id === snapeGrass;

export async function killChaosDruids(context: ScriptContext, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = context;
    await sdk.waitForReady();
    const equipment = meleeEquipmentUpgrades(context);
    const food = meleeFood(context);
    const lifeId = sdk.getState()?.player?.lifeId;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    let lastPhase = '';

    function player() {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || sdk.getStateAge() > 10_000) throw new Error('Waiting for fresh game state');
        if (state.player.isDead || state.player.lifeId !== lifeId) throw new Error('Died while killing Chaos druids');
        return state.player;
    }

    function inTower() {
        const { level, worldX, worldZ } = player();
        return level === door.level && towerFloor(worldX, worldZ);
    }

    function phase(name: string, label: string) {
        reportTaskActivity(label);
        if (lastPhase === name) return;
        lastPhase = name;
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
                const walked = entering ? await bot.travelTo(approach, { tolerance: 0 })
                    : await bot.walkTo(approach.x, approach.z, 0);
                if (!walked.success) failure = walked.message;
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
        for (const id of new Set(sdk.getInventory().map(item => item.id))) {
            const item = sdk.getInventory().find(entry => entry.id === id);
            if (item) requireSuccess(await bot.depositItem(item, -1));
        }
    }

    async function bankTrip() {
        await crossDoor(false);
        phase('chaos-druid-bank', `Banking loot and restocking at ${bank.name}`);
        requireSuccess(await bot.travelTo(bank, { tolerance: 2 }));
        await equipBest();
        requireSuccess(await bot.openBank());
        try {
            await depositBackpack();
            const attempted = new Set<number>();
            for (;;) {
                const upgrades = equipment.bestBanked(sdk.getBankItems().filter(item => !attempted.has(item.id)));
                if (!upgrades.length) break;
                let withdrewGear = false;
                for (const item of upgrades) {
                    attempted.add(item.id);
                    const before = count(item.id);
                    const result = await bot.withdrawItem(item, 1, { asNote: false });
                    withdrewGear ||= count(item.id) > before;
                    if (!result.success) auditEvent('setback', 'chaos-druid-gear-withdrawal', { item: item.name, message: result.message });
                }
                if (!withdrewGear) continue;
                requireSuccess(await bot.closeBank());
                await equipBest();
                phase('chaos-druid-bank', `Banking replaced gear at ${bank.name}`);
                requireSuccess(await bot.openBank());
                await depositBackpack();
            }
            await food.withdraw();
        } finally {
            requireSuccess(await bot.closeBank());
        }
        const meals = food.carried();
        if (!meals.length) throw new Error(`${bank.name} has no usable food for Chaos druids`);
        auditEvent('milestone', 'chaos-druid-bank-trip', { bank: bank.name, food: meals.map(item => item.name) });
        await checkpoint?.();
    }

    async function collectLoot() {
        const piles = sdk.getGroundItems().filter(item => towerFloor(item.x, item.z) &&
            item.reachable !== false && isLoot(item)).sort((a, b) => a.distance - b.distance);
        for (const pile of piles) {
            if (player().combat.inCombat || !await recoverHealth()) return;
            if (sdk.getInventory().length >= 28 && !(isStackableLoot(pile) && count(pile.id))) continue;
            const item = sdk.getGroundItems().find(entry =>
                entry.id === pile.id && entry.x === pile.x && entry.z === pile.z && entry.reachable !== false);
            if (!item) continue;
            phase('chaos-druid-loot', 'Collecting Chaos druid drops');
            const result = await withExecutionDeadline(5000, () => bot.pickupItem(item),
                () => ({ success: false, message: 'Pickup timed out' }));
            auditEvent(result.success ? 'milestone' : 'setback', 'chaos-druid-pickup', { item: item.name, ...result });
        }
    }

    player();
    if ((sdk.getSkill('Thieving')?.baseLevel ?? 0) < 46) {
        throw new Error('Chaos Druid Tower requires level 46 Thieving to pick the entrance lock');
    }

    const retryAt = new Map<number, number>();
    for (;;) {
        const healthy = await recoverHealth();
        if (!inTower() || !healthy || sdk.getInventory().length >= 27) {
            await bankTrip();
            if (!await crossDoor(true)) continue;
        }

        if (player().combat.inCombat) {
            await sdk.waitForTicks(1);
            continue;
        }
        await collectLoot();
        if (sdk.getInventory().length >= 27 || !await recoverHealth()) continue;
        await checkpoint?.();

        const before = sdk.getState()!;
        const target = before.nearbyNpcs.filter(npc => npc.id === druid && npc.hp !== 0 &&
            !npc.inCombat && npc.reachable !== false && towerFloor(npc.tileX ?? npc.x, npc.tileZ ?? npc.z) &&
            (retryAt.get(npc.index) ?? 0) <= before.tick).sort((a, b) => a.distance - b.distance)[0];
        if (!target) {
            phase('chaos-druid-search', 'Waiting for an available Chaos druid in the tower');
            await sdk.waitForTicks(1);
            continue;
        }

        phase('chaos-druid-fight', 'Fighting a Chaos druid');
        const result = await bot.attack(target);
        if (!result.success) {
            retryAt.set(target.index, (sdk.getState()?.tick ?? before.tick) + 8);
            auditEvent('setback', 'chaos-druid-engage', { target: target.index, message: result.message });
            await sdk.waitForTicks(1);
            continue;
        }

        for (;;) {
            const { combat } = player();
            if (!combat.inCombat || combat.targetType !== 'npc' || combat.targetIndex !== target.index || !await recoverHealth()) break;
            const state = await sdk.waitForTicks(1);
            if (!state.nearbyNpcs.some(npc => npc.id === druid && npc.index === target.index && npc.hp !== 0)) break;
        }
        const after = await sdk.waitForTicks(1);
        if (after.combatEvents.some(event => event.type === 'kill' && event.targetType === 'npc' &&
            event.targetIndex === target.index && (event.observationId ?? event.tick) > (before.revision ?? before.tick))) {
            auditEvent('milestone', 'chaos-druid-killed', { index: target.index, after: auditFrame(after) });
        }
    }
}

if (import.meta.main) {
    reportTaskActivity('Connecting to kill Chaos druids in Ardougne');
    const result = await runScript(withTaskUpdateCheckpoints(killChaosDruids), { printState: false });
    if (!result.success) process.exitCode = 1;
}

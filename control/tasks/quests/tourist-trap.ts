import { fletchPrototypeDart, forgePrototypeDartTip } from './tourist-trap-dart';
import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood, questSkill, withQuestProtection } from './quest-combat';
import { changeFloor, continueDialog, questLog, questPhase, readQuest, travel, type QuestContext } from './shared';
import { defineRecoverableToolkitQuest, toolkitJournal } from './toolkit-quest';
import { travelToTouristTrapCamp } from './tourist-trap-camp-route';
import { campDialogueSafe, captainDefeatedSince, captainDuelActive, mercenaryCaptainId } from './tourist-trap-captain';
import { crossTouristTrapMineDoor, approachTouristTrapCave } from './tourist-trap-mine-door';
import { touristTrapStage } from './tourist-trap-progress';
import { captainFight, desertClothes, slaveClothes, touristSupplies } from './tourist-trap-supplies';

const journal = 7379;
const passTile = [3302, 3116] as const;
const irenaTile = [3303, 3113] as const;
const campGate = [3273, 3029] as const;
const captainTile = [3270, 3029] as const;
const captainRetreat = [3256, 3029] as const;
const captainChallenge = [/^Wow! A real captain/i, /love to work for a tough guy/i,
    /do something for a strong Captain/i, /Sorry Sir, I don't think I can do that/i, /can't fight his own battles/i];
const shabim = [3171, 3025] as const;
const southSlave = [3287, 3016] as const;
const metal = { id: 1839, name: 'Metal key' };
const key = { id: 1852, name: 'Bedabin key' };
const plans = { id: 1850, name: 'Technical plans' };
const dartTip = { id: 1853, name: 'Prototype dart tip' };
const dart = { id: 1849, name: 'Prototype dart' };
const pineapple = { id: 1851, name: 'Tenti pineapple' };
const barrel = { id: 1842, name: 'Ana in a barrel' };
const feathers = 314;
const emptyBarrel = 1841;

// The guard checks the player's tile inside the platform, not proximity
// to the winch. Route to the clear north side with a single client walk.
export async function deliverTouristTrapBarrel(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const held = () => sdk.getInventory().some(item => item.id === barrel.id);
    const onPlatform = () => {
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Player changed at the mining lift.');
        return p.level === 0 && p.worldX >= 3290 && p.worldX <= 3293 && p.worldZ >= 9422 && p.worldZ <= 9424;
    };
    if (!held()) throw new Error('Ana is missing from the loading room.');
    if (!onPlatform()) {
        const walk = await sdk.sendWalk(3291, 9424, true);
        if (!walk.success) throw new Error(walk.message);
        await sdk.waitForCondition(onPlatform, 12_000);
    }
    const guard = sdk.getNearbyNpcs().find(n => n.id === 829 && n.x >= 3290 && n.x <= 3293 &&
        n.z >= 9422 && n.z <= 9424 && n.reachable !== false);
    if (!guard || !onPlatform()) throw new Error('Could not reach the guard on the lift platform.');
    const result = await bot.talkTo(guard);
    if (!result.success && !sdk.getDialog()?.isOpen) throw new Error(result.message);
    await continueDialog(ctx, [/^Yes please/i, /very gregarious/i], 40);
    await sdk.waitForCondition(() => onPlatform() && !held(), 8000);
}

async function touristTrap(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const player = () => sdk.getState()?.player;
    const x = () => player()?.worldX ?? 0;
    const z = () => player()?.worldZ ?? 0;
    const level = () => player()?.level ?? 0;
    const underground = () => z() >= 9408 && z() < 9472 && x() >= 3264 && x() < 3328;
    const inside = () => x() > 3273 && x() <= 3305 && z() >= 3011 && z() <= 3042;
    const surfaceJail = () => x() >= 3284 && x() <= 3287 && z() >= 3032 && z() <= 3035 && level() === 0;
    const jailLedge = () => level() === 0 && x() >= 3274 && x() <= 3283 && z() >= 3032 && z() <= 3040
        && (x() === 3283 || z() >= 3037);
    const lowerJail = () => underground() && x() >= 3284 && x() < 3292 && z() >= 9430 && z() <= 9447;
    const desert = () => x() >= 3130 && x() < 3392 && z() >= 2920 && z() <= 3116;
    const near = (tx: number, tz: number, radius: number) => Math.max(Math.abs(tx - x()), Math.abs(tz - z())) <= radius;
    const phase = (id: string, label: string) => questPhase('tourist-trap-' + id, label);
    const life = player()?.lifeId;
    const requireLife = () => {
        const state = player();
        if (!state || state.isDead || state.lifeId !== life) throw new Error('Player died or changed sessions during Tourist Trap. Resume from the current journal.');
    };
    const wait = async (predicate: () => boolean, timeout = 8000) => {
        if (predicate()) return true;
        try {
            await sdk.waitForCondition(() => { requireLife(); return predicate(); }, timeout);
        } catch {
            throwIfExecutionAborted();
            requireLife();
        }
        return predicate();
    };
    const supplies = touristSupplies(ctx, leaveDesert);
    const { count, holding, inventory, worn } = supplies;

    async function local(tx: number, tz: number, tolerance = 2) {
        if (near(tx, tz, tolerance)) return;
        const walk = await bot.walkTo(tx, tz, tolerance);
        if (!walk.success && !near(tx, tz, tolerance)) throw new Error(walk.message);
    }

    async function loc(tx: number, tz: number, ids: number[], radius = 2) {
        await local(tx, tz, Math.max(radius, 1));
        const find = async () => (await sdk.scanNearbyLocs(10)).filter(entry => ids.includes(entry.id) && entry.level === level()
            && Math.max(Math.abs(tx - entry.x), Math.abs(tz - entry.z)) <= radius)
            .sort((a, b) => Number(b.reachable !== false) - Number(a.reachable !== false) || a.distance - b.distance)[0];
        let target = await find();
        for (let n = 0; !target && n < 5; n++) {
            await sdk.waitForTicks(2);
            target = await find();
        }
        if (!target) throw new Error('Tourist Trap location ' + ids.join('/') + ' missing near ' + tx + ', ' + tz);
        return target;
    }

    async function dialog(choices: RegExp[] = []) {
        if (sdk.getDialog()?.isOpen || await wait(() => sdk.getDialog()?.isOpen === true, 1800)) {
            await continueDialog(ctx, choices, 65);
        }
    }

    async function useLoc(id: number, tx: number, tz: number, ids: number[], choices: RegExp[] = [], radius = 2) {
        const object = inventory(id);
        if (!object) throw new Error('Missing Tourist Trap item ' + id);
        const action = await bot.useItemOnLoc(object, await loc(tx, tz, ids, radius));
        await dialog(choices);
        return action;
    }

    async function npc(id: number, tx: number, tz: number) {
        await local(tx, tz, 3);
        const find = () => sdk.getNearbyNpcs().filter(entry => entry.id === id && entry.reachable !== false)
            .sort((a, b) => a.distance - b.distance)[0];
        if (!await wait(() => !!find(), 8500)) throw new Error('NPC ' + id + ' unavailable near ' + tx + ', ' + tz);
        return find()!;
    }

    async function speak(id: number, tx: number, tz: number, choices: RegExp[]) {
        const target = await npc(id, tx, tz);
        const result = await bot.talkTo(target);
        if (!result.success && !sdk.getDialog()?.isOpen) throw new Error(result.message);
        await dialog(choices);
    }

    async function useNpc(id: number, targetId: number, tx: number, tz: number, choices: RegExp[] = []) {
        const object = inventory(id);
        if (!object) throw new Error('Missing Tourist Trap item ' + id);
        const result = await bot.useItemOnNpc(object, await npc(targetId, tx, tz));
        await dialog(choices);
        return result;
    }

    async function stage() {
        for (let attempt = 0; ; attempt++) {
            if (readQuest(ctx, journal) === 'complete') return 30;
            try {
                const progress = touristTrapStage(await toolkitJournal(ctx, journal, /^(?:the )?tourist trap$/i));
                if (progress < 0) throw new Error('Tourist Trap returned an unrecognized journal entry.');
                return progress;
            } catch (error) {
                throwIfExecutionAborted();
                requireLife();
                if (attempt >= 2) throw error;
                if (surfaceJail() || jailLedge() || lowerJail()) await escapeJail();
                else if (sdk.getDialog()?.isOpen) await dialog([/^Agility\.?$/i]);
                else if (player()?.combat.inCombat && inside() && !underground()) await disengage(3283, 3017);
                else throw error;
            }
        }
    }

    async function equip(ids: readonly { id: number; name: string }[]) {
        for (const entry of ids) {
            if (worn(entry.id)) continue;
            const carried = inventory(entry.id);
            if (!carried) throw new Error('Missing ' + entry.name);
            await bot.equipItem(carried);
            if (!await wait(() => worn(entry.id), 4500)) throw new Error('Could not equip ' + entry.name);
        }
    }

    async function clearCampGear(removeDisguise: boolean) {
        for (const entry of sdk.getEquipment()) {
            const disguise = slaveClothes.some(supply => supply.id === entry.id);
            const forbidden = [0, 3, 4, 5, 7, 9].includes(entry.slot)
                && !desertClothes.some(supply => supply.id === entry.id)
                && !/pickaxe/i.test(entry.name) && !disguise;
            if ((!removeDisguise || !disguise) && !forbidden) continue;
            await bot.unequipItem(entry);
            if (!await wait(() => !worn(entry.id), 3500)) throw new Error('Could not remove ' + entry.name + ' before crossing the camp gate.');
        }
    }

    async function escapeJail() {
        if (surfaceJail()) {
            phase('escape-surface-cell', 'Bending the bars to escape the mining camp cell');
            // The west wall has a window on each side. Search the inside face
            // directly so the walker never tries opening the locked cell door.
            const window = (await sdk.scanNearbyLocs(6)).find(target =>
                target.id === 2683 && target.level === 0 && target.x === 3284 && target.z === 3032);
            const search = window?.optionsWithIndex.find(option => /^search$/i.test(option.text));
            if (!window || !search) throw new Error('Could not find the mining camp cell window from inside.');
            const action = await sdk.sendInteractLoc(window.x, window.z, window.id, search.opIndex);
            if (!action.success || !await wait(() => sdk.getDialog()?.isOpen === true)) {
                throw new Error('Could not search the mining camp cell window.');
            }
            await dialog([/Yes.*bend the bar/i]);
            if (!await wait(() => !surfaceJail())) throw new Error('Could not leave the surface cell after bending the bars.');
        }
        if (jailLedge()) {
            phase('escape-climb-down', 'Climbing the rocks below the mining camp cell');
            const rocks = [[3280, 3038, 2694], [3278, 3039, 2695], [3276, 3040, 2696], [3274, 3039, 2697]] as const;
            for (let n = 0; n < 16 && jailLedge(); n++) {
                const next = rocks.find(([tx]) => x() >= tx);
                if (!next) break;
                const [tx, tz, id] = next;
                const hp = player()?.hp ?? 0;
                if (hp <= 9) {
                    const meal = sdk.findInventoryItem(questFood);
                    if (meal) await bot.eatFood(meal);
                    else if (!await wait(() => (player()?.hp ?? 0) > 9, 65_000)) break;
                }
                const before = x();
                await sdk.sendInteractLoc(tx, tz, id, 2);
                await dialog([/Yes, I'll give it a try/i]);
                await wait(() => x() !== before, 5000);
            }
            if (jailLedge()) throw new Error('Could not climb down from the mining camp cell ledge.');
            questLog('tourist-cell-escape-landed', { x: x(), z: z() });
        }
        if (lowerJail()) {
            phase('escape-underground-cell', 'Mining punishment rocks to leave the underground cell');
            await supplies.getPickaxe(true);
            if (28 - sdk.getInventory().length + count(1855) < 15) {
                throw new Error('The underground jail requires room for 15 punishment rocks.');
            }
            for (let n = 0; n < 35 && count(1855) < 15; n++) {
                const rocks = (await sdk.scanNearbyLocs(14)).filter(entry => entry.id === 2704
                    && entry.x < 3292 && entry.reachable !== false).sort((a, b) => a.distance - b.distance);
                if (rocks.length) await bot.mineRock(rocks[n % rocks.length]!, { timeout: 8000 });
                else await sdk.waitForTicks(5);
            }
            if (count(1855) < 15) throw new Error('Could not collect all 15 punishment rocks.');
            await bot.interactLoc(await loc(3292, 9435, [2685, 2686]), 'Open');
            await dialog();
            if (!await wait(() => !lowerJail())) throw new Error('The underground cell gate did not release the player.');
        }
    }

    async function withCampCellRecovery<T>(action: () => Promise<T>) {
        for (let attempt = 1; attempt <= 3; attempt++) {
            if (surfaceJail() || jailLedge()) await escapeJail();
            try {
                const result = await action();
                if (!surfaceJail() && !jailLedge()) return result;
            } catch (error) {
                throwIfExecutionAborted();
                requireLife();
                if (!surfaceJail() && !jailLedge()) throw error;
            }
            auditEvent('setback', 'tourist-trap-camp-cell-retry', {
                attempt, position: { x: x(), z: z(), level: level() },
            });
        }
        throw new Error('Mining camp guards repeatedly interrupted the route by jailing the player.');
    }

    async function approachSlave(choices: RegExp[]) {
        // The south side avoids the Rowdy Guard's patrol across the east side of the camp.
        await escapeJail();
        await enterCamp();
        try {
            await local(3283, 3017, 2);
        } catch (error) {
            throwIfExecutionAborted();
            if (!surfaceJail() && !jailLedge()) throw error;
            await escapeJail();
            await enterCamp();
            await local(3283, 3017, 2);
        }
        await disengage(3283, 3017);
        await speak(825, ...southSlave, choices);
    }

    async function enterMine() {
        if (underground()) return;
        await withCampCellRecovery(async () => {
            await enterCamp();
            if (!slaveClothes.every(entry => holding(entry.id))) {
                // The male slave offers a replacement trade when the original robes were lost.
                await supplies.kit(true, false);
                await enterCamp();
                await approachSlave([/Yes, I'll trade/i]);
            }
            await clearCampGear(false);
            await equip(slaveClothes);
            phase('mine-entrance', 'Entering the mining camp tunnels');
            await crossTouristTrapMineDoor(ctx, 'enter');
            await dialog();
        });
    }

    async function leaveMine() {
        if (!underground()) return;
        await escapeJail();
        if (x() >= 3283) await crossDeeperCave('return');
        phase('mine-exit', 'Returning to the surface through the mine door');
        await crossTouristTrapMineDoor(ctx, 'exit');
        await dialog();
    }

    async function campKey() {
        if (holding(metal.id)) return;
        if (inside()) {
            await local(3287, 3035, 2);
            if (level() === 0) await changeFloor(ctx, 'up', 3287, 3034, 5);
            await bot.interactLoc(await loc(3290, 3033, [2679]), 'Search');
            await dialog();
            if (level() === 1) await changeFloor(ctx, 'down', 3287, 3034, 6);
        }
        if (!holding(metal.id)) throw new Error('The metal key is missing. Check the captain or the upstairs desk.');
    }

    async function crossCampGate(direction: 'enter' | 'exit') {
        const entering = direction === 'enter';
        const gateX = campGate[0];
        const approachX = entering ? gateX : gateX + 1;
        const crossed = () => level() === 0 && near(...campGate, 4) && (entering ? x() > gateX : x() <= gateX);
        // The server selects the crossing direction from the player's x at the gate.
        // Walk within the current side before dispatching a single gate interaction.
        let gateUsed: number | undefined;
        for (const [id, gateZ] of [[2673, 3029], [2674, 3028]] as const) {
            requireLife();
            if (crossed()) break;
            const aligned = () => level() === 0 && x() === approachX && z() === gateZ;
            if (!aligned()) await sdk.sendWalk(approachX, gateZ);
            if (!await wait(() => aligned() || crossed(), 4000)) continue;
            if (crossed()) break;
            const findGate = async () => (await sdk.scanNearbyLocs(4)).find(entry =>
                entry.id === id && entry.level === 0 && entry.x === gateX && entry.z === gateZ);
            let gate = await findGate();
            if (!gate) {
                await sdk.waitForTicks(4);
                gate = await findGate();
            }
            if (crossed()) break;
            if (!gate || !aligned()) continue;
            const open = gate.optionsWithIndex.find(option => /^open$/i.test(option.text));
            if (!open) continue;
            const dispatch = await sdk.sendInteractLoc(gate.x, gate.z, gate.id, open.opIndex);
            if (!dispatch.success) continue;
            gateUsed = id;
            if (await wait(crossed, 5000)) break;
        }
        if (!crossed()) {
            const action = entering ? 'enter' : 'leave';
            throw new Error(`Could not ${action} through the mining camp gate with the metal key from (${x()}, ${z()}).`);
        }
        auditEvent('check', 'tourist-trap-camp-gate', {
            outcome: 'complete', direction, gate: gateUsed, position: { x: x(), z: z(), level: level() },
        });
        await dialog();
    }

    async function leaveCamp() {
        await leaveMine();
        await escapeJail();
        if (!inside()) return;
        if (level() === 1) await changeFloor(ctx, 'down', 3287, 3034, 6);
        await campKey();
        phase('camp-exit', 'Leaving through the mining camp gate');
        await clearCampGear(true);
        if (!near(...campGate, 4)) await local(3279, 3029, 2);
        await crossCampGate('exit');
    }

    async function leaveDesert() {
        await leaveCamp();
        if (!desert()) return;
        // The gate spans four tiles. A queued step towards Irena can move
        // us off its south edge between the reachability check and dispatch.
        for (const tx of [3303, 3304, 3302]) {
            if (!desert()) return;
            await travel(ctx, tx, 3115, 0);
            await sdk.waitForTicks(1);
            requireLife();
            if (!desert()) return;
            if (!near(tx, 3115, 0)) continue;
            const gate = await loc(...passTile, [4031], 3);
            const result = await bot.interactLoc(gate, 'Go-through');
            await dialog();
            const crossed = await wait(() => z() > 3116);
            auditEvent('check', 'tourist-trap-pass-exit', { tx, crossed, result, x: x(), z: z() });
            if (crossed) return;
        }
        throw new Error('Could not exit north through Shantay Pass.');
    }

    async function enterDesert() {
        if (desert() || underground()) return;
        await supplies.pass();
        await travel(ctx, 3303, 3119, 1);
        await speak(838, 3303, 3118, [/like to go into the desert/i, /poster doesn't scare me/i]);
        if (!await wait(desert)) throw new Error('The Shantay guard did not take the player into the desert.');
    }

    async function enterCamp() {
        if (underground() || inside()) return;
        if (!holding(metal.id)) await supplies.restore(metal);
        if (!holding(metal.id)) await captain(false);
        await enterDesert();
        await clearCampGear(false);
        if (!near(...campGate, 4)) await travelToTouristTrapCamp(ctx, 3271, 3029, 1);
        if (inside()) return;
        phase('camp-entry', 'Opening the mining camp gate');
        await crossCampGate('enter');
    }

    async function disengage(tx: number, tz: number) {
        if (!player()?.combat.inCombat) return;
        await local(tx, tz, 2);
        const arrived = sdk.getState()!.tick;
        if (!await wait(() => !player()?.combat.inCombat || (inside() && holding(metal.id) &&
            near(tx, tz, 2) && campDialogueSafe(sdk.getState(), arrived)), 16_000)) {
            throw new Error('Tourist Trap could not disengage from the camp guards.');
        }
    }

    async function captain(first: boolean) {
        const hadKey = holding(metal.id);
        if (!first && hadKey) return;
        phase('captain', 'Preparing to defeat the Mercenary Captain');
        const magicOnly = await supplies.combat();
        const plan = planQuestFight(ctx, captainFight, { magicOnly });
        const eatTo = captainFight.incomingHit * 3 + 4;
        for (let n = 0; (player()?.hp ?? 0) < Math.min(eatTo, player()?.maxHp ?? 0) && n < 5; n++) {
            const food = sdk.findInventoryItem(questFood);
            if (!food) break;
            await bot.eatFood(food);
        }
        const inCampApproach = () => level() === 0 && near(...captainTile, 22);
        const target = () => {
            const state = sdk.getState();
            return state && availableQuestTarget(state, mercenaryCaptainId);
        };
        for (let attempt = 1; attempt <= 3; attempt++) {
            requireLife();
            if (!sdk.getInventory().some(entry => /^Waterskin\([1-4]\)$/i.test(entry.name))) await supplies.kit(false, false);
            await enterDesert();
            await travelToTouristTrapCamp(ctx, ...captainTile, 2);
            const tick = sdk.getState()?.tick ?? 0;
            const defeated = () => captainDefeatedSince(sdk.getState(), tick);
            const hasOutcome = () => defeated() || (!hadKey && holding(metal.id));
            try {
                await withQuestProtection(ctx, ['protect_from_melee'], async () => {
                    if (first && !captainDuelActive(sdk.getState())) {
                        phase('captain', 'Challenging the Mercenary Captain to a duel');
                        if (player()?.combat.inCombat) auditEvent('setback', 'tourist-trap-captain-unrelated-combat', {
                            targetIndex: player()?.combat.targetIndex, position: { x: x(), z: z(), level: level() },
                        });
                        await disengage(...captainRetreat);
                        await local(...captainTile);
                        if (!await wait(() => !!target(), 30_000)) return;
                        await speak(mercenaryCaptainId, ...captainTile, captainChallenge);
                        await wait(() => hasOutcome() || !inCampApproach() || captainDuelActive(sdk.getState()));
                        if (!hasOutcome() && !captainDuelActive(sdk.getState())) return;
                    }
                    if (hasOutcome() || !inCampApproach()) return;
                    await wait(() => !!target(), 30_000);
                    const npc = target();
                    if (!npc) return;
                    phase('captain', 'Fighting the Mercenary Captain');
                    await fightQuestNpc(ctx, npc, captainFight, plan, {
                        retreat: async () => { await bot.walkTo(...captainRetreat, 2); },
                        won: () => hasOutcome() || !inCampApproach(),
                    });
                });
            } catch (error) {
                throwIfExecutionAborted();
                requireLife();
                if (inCampApproach()) throw error;
            }
            if (inCampApproach()) await dialog();
            if (await wait(hasOutcome, 4000)) {
                if (!await wait(() => holding(metal.id), 2000)) await supplies.restore(metal);
                if (!holding(metal.id)) throw new Error('The Captain was defeated, but the metal key was missing from the backpack and bank.');
                auditEvent('check', 'tourist-trap-metal-key', { outcome: 'complete', defeatConfirmed: defeated() });
                // A confirmed duel and its key advance the journal. Retreating into
                // the desert here can start a second fight before gate entry.
                if (!defeated() && inCampApproach()) await disengage(...captainRetreat);
                return;
            }
            auditEvent('setback', 'tourist-trap-captain-retry', {
                attempt, reason: inCampApproach() ? 'duel_unconfirmed' : 'displaced', position: { x: x(), z: z(), level: level() },
            });
        }
        throw new Error('Could not confirm the Mercenary Captain’s defeat after three attempts to obtain the metal key.');
    }

    async function bribeRequest(giving: boolean) {
        if (giving && !holding(pineapple.id)) {
            await supplies.restore(pineapple);
            if (!holding(pineapple.id)) await talkShabim([/looking for a pineapple/i]);
        }
        await enterMine();
        await local(3278, 9416, 0);
        if (giving) await useNpc(pineapple.id, 829, 3278, 9416);
        else await speak(829, 3278, 9416, [/mine in a different area/i, /you're quite right sir/i, /What are the Tenti/i, /understand each other perfectly/i]);
    }

    async function talkShabim(choices: RegExp[], use?: number) {
        await leaveCamp();
        await enterDesert();
        await travel(ctx, ...shabim, 3);
        if (use !== undefined) await useNpc(use, 832, ...shabim, choices);
        else await speak(832, ...shabim, choices);
    }

    async function getPlans(recovering: boolean) {
        if (recovering) {
            await supplies.restore(plans, key);
            if (holding(plans.id)) return;
        }
        if (!holding(key.id)) await talkShabim([/I've lost the key/i]);
        await enterCamp();
        phase('plans', 'Searching Captain Siad’s bookcase');
        if (level() === 0) {
            await local(3287, 3034, 3);
            await changeFloor(ctx, 'up', 3287, 3034, 6);
        }
        const findFurniture = async (id: number, tx: number, tz: number) =>
            (await sdk.scanNearbyLocs(12)).find(target => target.id === id && target.level === 1 && target.x === tx && target.z === tz);
        const dialogOpen = () => sdk.getDialog()?.isOpen === true;

        // The generic walker treats Siad's chest as a door on this floor.
        // Let the game route each interaction to its exact target.
        const bookcase = await findFurniture(2678, 3284, 3032);
        const search = bookcase?.optionsWithIndex.find(option => /^search$/i.test(option.text));
        if (!bookcase || !search) throw new Error('Captain Siad’s bookcase is unavailable upstairs.');
        const searched = await sdk.sendInteractLoc(bookcase.x, bookcase.z, bookcase.id, search.opIndex);
        if (!searched.success || !await wait(dialogOpen)) throw new Error('Could not search Captain Siad’s bookcase upstairs.');
        await dialog();

        const choices = [/wanted to have a chat/i, /a lot of books/i, /interested in sailing/i, /cut of your jib/i];
        phase('plans-distract', 'Distracting Captain Siad to recover the technical plans');
        for (let attempt = 0; attempt < 3 && !holding(plans.id); attempt++) {
            if (!dialogOpen()) {
                const siad = sdk.getNearbyNpcs().find(target => target.id === 831);
                if (!siad) throw new Error('Captain Siad is unavailable upstairs.');
                const talked = await sdk.sendTalkToNpc(siad.index);
                if (!talked.success || !await wait(dialogOpen)) continue;
            }
            await dialog(choices);
            const chest = await findFurniture(2677, 3292, 3033);
            const carriedKey = inventory(key.id);
            if (!chest || !carriedKey) throw new Error('Captain Siad’s chest or the Bedabin key is unavailable.');
            const unlocked = await sdk.sendUseItemOnLoc(carriedKey.slot, chest.x, chest.z, chest.id);
            if (!unlocked.success || !await wait(() => holding(plans.id) || dialogOpen())) continue;
            // The plans are added after the item dialogue closes. If Siad
            // caught the attempt, leave his first menu open for another try.
            await continueDialog(ctx, [], 12, choices[0]);
            if (!dialogOpen() && await wait(() => holding(plans.id), 2000)) break;
        }
        if (!holding(plans.id)) throw new Error('The distracted captain’s chest did not yield technical plans.');
        await dialog();
        auditEvent('check', 'tourist-trap-technical-plans', { outcome: 'complete' });
        await changeFloor(ctx, 'down', 3287, 3034, 6);
    }

    const inTent = () => x() >= 3168 && x() <= 3172 && z() >= 3046 && z() <= 3050;

    async function leaveTent() {
        if (inTent()) {
            await bot.interactLoc(await loc(3169, 3046, [2700, 2701], 1), 1);
            await dialog();
            if (!await wait(() => z() < 3046, 4500)) throw new Error('Could not exit the Bedabin work tent.');
        }
    }

    async function makeDart(progress: number) {
        if (progress >= 14 && !holding(dart.id) && !holding(dartTip.id)) {
            await leaveTent();
            await supplies.restore(dart, dartTip);
        }
        if (!holding(dart.id) && !holding(dartTip.id)) {
            if (!holding(plans.id)) await getPlans(true);
            await forgePrototypeDartTip(() => {
                throwIfExecutionAborted();
                requireLife();
                return { bars: count(2349), hammer: holding(2347), plans: holding(plans.id), tip: holding(dartTip.id) };
            }, async () => {
                if (!count(2349) || !count(2347) || count(feathers) < 10) {
                    await leaveTent();
                    await supplies.kit(false, true);
                }
                await enterDesert();
                if (!inTent()) {
                    await travel(ctx, 3169, 3045, 0);
                    await speak(834, 3169, 3045, []);
                    if (!await wait(inTent, 2200)) {
                        await local(3169, 3045, 0);
                        const guard = await npc(834, 3169, 3045);
                        const document = inventory(plans.id);
                        if (!document) throw new Error('Missing the technical plans for the Bedabin guard.');
                        await sdk.sendUseItemOnNpc(document.slot, guard.index);
                        await dialog();
                    }
                    if (!await wait(inTent)) throw new Error('The Bedabin guard did not admit the player to the work tent.');
                }
            }, async () => {
                const barsBefore = count(2349);
                await useLoc(plans.id, 3171, 3048, [2672], [/Yes, I'd like to try/i]);
                if (await wait(() => holding(dartTip.id), 12_000)) {
                    auditEvent('check', 'tourist-trap-forged', { tick: sdk.getState()?.tick,
                        barsBefore, barsLeft: count(2349), tips: count(dartTip.id) });
                }
            }, state => auditEvent('setback', 'tourist-trap-anvil-retry', { tick: sdk.getState()?.tick, ...state }));
        }
        await fletchPrototypeDart(
            () => {
                throwIfExecutionAborted();
                requireLife();
                return { feathers: count(feathers), tip: holding(dartTip.id), dart: holding(dart.id) };
            },
            async () => {
                await leaveTent();
                await supplies.feathers(10);
            },
            async () => {
                requireLife();
                const tip = inventory(dartTip.id);
                const feather = inventory(feathers);
                if (!tip || !feather) throw new Error('Missing dart components.');
                const before = count(feathers);
                const action = await sdk.sendUseItemOnItem(feather.slot, tip.slot);
                if (!action.success) throw new Error(action.message);
                await dialog([/Yes/i]);
                await wait(() => holding(dart.id) || count(feathers) === before - 10 && holding(dartTip.id));
                requireLife();
                if (holding(dart.id)) {
                    auditEvent('check', 'tourist-trap-fletched', { tick: sdk.getState()?.tick,
                        feathersBefore: before, feathersLeft: count(feathers), tips: count(dartTip.id), darts: count(dart.id) });
                }
            },
            (feathersLeft, feathersBefore) => auditEvent('setback', 'tourist-trap-feather-loss',
                { tick: sdk.getState()?.tick, feathersBefore, feathersLeft, tips: count(dartTip.id) }),
        );
        await leaveTent();
        await talkShabim([], dart.id);
    }

    const remoteCart = () => underground() && (x() >= 3310 || z() >= 9448) && !lowerJail();
    async function rideMineCart(farSide: boolean) {
        const [tx, tz] = farSide ? [3303, 9417] as const : [3318, 9430] as const;
        for (let n = 0; n < 12; n++) {
            requireLife();
            if (remoteCart() === farSide) return;
            const hp = player()?.hp ?? 0;
            if (hp <= 9) {
                const food = sdk.findInventoryItem(questFood);
                if (food) await bot.eatFood(food);
                else if (!await wait(() => (player()?.hp ?? 0) > 9, 65_000)) break;
            }
            await bot.interactLoc(await loc(tx, tz, [2684], 1), 'Search');
            await dialog([/Yes, of course/i]);
            if (await wait(() => remoteCart() === farSide, 4000)) return;
        }
        throw new Error('Failed to ride the mine cart with enough Hitpoints to continue safely.');
    }

    async function getBarrel() {
        if (holding(emptyBarrel)) return;
        const spots = [[3303, 9418], [3304, 9416], [3293, 9421], [3290, 9422]] as const;
        for (let pass = 0; pass < 3; pass++) {
            for (const [tx, tz] of spots) {
                if (await supplies.attempt('empty barrel at ' + tx + ', ' + tz, () => holding(emptyBarrel) || holding(barrel.id), async () => {
                    await bot.interactLoc(await loc(tx, tz, [2681], 0), 'Search');
                    await dialog([/Yeah, cool/i]);
                    await wait(() => holding(emptyBarrel) || holding(barrel.id), 3500);
                })) return;
            }
            await sdk.waitForTicks(40);
        }
        throw new Error('Could not find an available mining barrel.');
    }

    async function reachCartZone() {
        await enterMine();
        await escapeJail();
        await crossDeeperCave('enter');
    }

    async function crossDeeperCave(direction: 'enter' | 'return') {
        const entering = direction === 'enter';
        const crossed = () => level() === 0 && underground() && (entering ? x() >= 3283 : x() < 3281);
        if (crossed()) return;

        const gate = await approachTouristTrapCave(ctx, direction, crossed);
        if (crossed()) return;
        requireLife();

        if (!gate) throw new Error('Could not find the ' + direction + ' passage in the mining cave.');
        // Both cave leaves cross via oploc1 even when the client has no named Open option.
        const action = await sdk.sendInteractLoc(gate.x, gate.z, gate.id, 1);
        if (!action.success) throw new Error('Could not interact with the deeper Tourist Trap cave: ' + action.message);
        await wait(() => crossed() || sdk.getDialog()?.isOpen === true, 5000);
        if (!crossed() && sdk.getDialog()?.isOpen) await dialog();
        if (!await wait(crossed, 5000)) {
            throw new Error(entering ? 'Could not enter the deeper cave beyond the mercenary.' : 'Could not return through the mining cave.');
        }

        auditEvent('check', 'tourist-trap-cave-crossing', {
            outcome: 'complete', direction, position: { x: x(), z: z(), level: level() },
        });
    }

    async function undergroundBarrel() {
        await reachCartZone();
        if (!remoteCart() && !holding(barrel.id)) {
            await getBarrel();
            if (!holding(barrel.id)) await rideMineCart(true);
        }
        if (remoteCart()) {
            if (!holding(barrel.id)) {
                // A restart here can occur either before catching Ana or just after loading the cart.
                if (holding(emptyBarrel)) {
                    await useNpc(emptyBarrel, 822, 3302, 9466);
                } else {
                    await rideMineCart(false);
                    await getBarrel();
                    if (!holding(barrel.id)) {
                        await rideMineCart(true);
                        await useNpc(emptyBarrel, 822, 3302, 9466);
                    }
                }
            }
            if (remoteCart() && holding(barrel.id)) {
                await useLoc(barrel.id, 3318, 9430, [2684], [], 1);
                if (!await wait(() => !holding(barrel.id))) throw new Error('Ana was not loaded into the mine cart.');
            }
            if (remoteCart()) await rideMineCart(false);
        }
        if (!holding(barrel.id)) await getBarrel();
        if (!holding(barrel.id)) throw new Error('Could not recover Ana from the loading-room barrels.');
        requireLife();
        await deliverTouristTrapBarrel(ctx);
        requireLife();
        await leaveMine();
    }

    async function surfaceBarrel() {
        await withCampCellRecovery(async () => {
            if (holding(barrel.id)) return;
            await enterCamp();
            phase('rescue-lift', 'Bringing Ana up through the mining camp lift');
            await local(3282, 3018, 2);
            const targets = await sdk.scanNearbyLocs(8);
            const winch = targets.find(target => target.id === 2667 && target.level === 0 && target.x === 3279 && target.z === 3017);
            const crate = targets.find(target => target.id === 2680 && target.level === 0 && target.x === 3278 && target.z === 3017);
            if (!winch || !crate) throw new Error('Could not find the mining camp lift and its surface barrel.');
            // Route the interactions directly. The door-aware walker can
            // click the main gate from here, which gets a disguised player jailed.
            const dialogOpen = () => sdk.getDialog()?.isOpen === true;
            const tick = sdk.getState()?.tick ?? 0;
            const pulled = await sdk.sendInteractLoc(winch.x, winch.z, winch.id, 2);
            if (!pulled.success) throw new Error('Could not operate the mining camp lift: ' + pulled.message);
            await wait(() => dialogOpen() || surfaceJail() || !!sdk.getState()?.gameMessages.some(message =>
                message.tick >= tick && /heavy barrel filled with stone/i.test(message.text)));
            if (surfaceJail()) return;
            if (dialogOpen()) await dialog();
            const searched = await sdk.sendInteractLoc(crate.x, crate.z, crate.id, 2);
            if (!searched.success) throw new Error('Could not search the mining camp lift barrel: ' + searched.message);
            if (await wait(() => dialogOpen() || surfaceJail(), 4500) && dialogOpen()) await dialog();
            if (holding(barrel.id)) auditEvent('check', 'tourist-trap-surface-barrel', { outcome: 'complete' });
        });
    }

    async function surfaceCart() {
        // The cart is rotated. Approach its west edge instead of the diagonal
        // near the driver, including when returning from the driver's dialogue.
        await local(3286, 3023, 0);
        if (holding(barrel.id)) {
            await useLoc(barrel.id, 3287, 3023, [2682], [], 1);
            if (!await wait(() => !holding(barrel.id))) throw new Error('Ana was not loaded onto the surface cart.');
        }
        const climb = async () => {
            await local(3286, 3023, 0);
            await bot.interactLoc(await loc(3287, 3023, [2682], 1), 'Search');
            await dialog([/Yes, I'll get on/i]);
            return wait(() => !inside(), 4500);
        };
        if (await climb()) return true;
        await speak(841, 3287, 3022, [/^Nice cart\.?$/i, /wagon wheel says/i, /one good turn deserves another/i,
            /Fired.*shot perhaps/i, /In for a penny/i, /Well, you see/i, /Prison riot in ten minutes/i, /you can't leave me here/i]);
        return climb();
    }

    async function rescue(progress: number) {
        phase('rescue', 'Rescuing Ana from the mining camp');
        if (!underground() && !inside() && holding(barrel.id)) return;
        // After sending Ana up the lift, a stopped run can be beside the return gate.
        if (progress === 19 && underground() && x() >= 3283 && near(3283, 9415, 1) && !holding(barrel.id)) {
            await leaveMine();
        }
        if (progress === 19 && !underground() && !inside()) {
            await enterCamp();
            if (await supplies.attempt('resume surface cart after returning to camp', () => !inside(), surfaceCart)) return;
        }
        if (inside() && !underground() && !holding(barrel.id)) {
            if (near(3287, 3023, 5) && await supplies.attempt('resume surface cart', () => !inside(), surfaceCart)) return;
            await supplies.attempt('recover Ana from surface barrels', () => holding(barrel.id), surfaceBarrel);
            if (!holding(barrel.id) && !near(3287, 3023, 5)
                && await supplies.attempt('resume surface cart', () => !inside(), surfaceCart)) return;
        }
        if (underground() || !inside() || !holding(barrel.id)) {
            await undergroundBarrel();
            await surfaceBarrel();
        }
        if (!holding(barrel.id)) throw new Error('Ana’s barrel is missing after operating the surface lift.');
        if (!await surfaceCart()) throw new Error('The surface cart did not leave the mining camp.');
    }

    async function collectReward() {
        phase('reward', 'Collect the Tourist Trap reward from Irena');
        if (!desert()) await enterDesert();
        await travel(ctx, ...irenaTile, 2);
        const choices = [/^Agility\.?$/i];
        for (let attempt = 0; attempt < 4 && readQuest(ctx, journal) !== 'complete'; attempt++) {
            if (sdk.getDialog()?.isOpen) await dialog(choices);
            else await speak(835, ...irenaTile, choices);
            // Returning Ana triggers a separate conversation before Irena can give the reward.
            await sdk.waitForTicks(4);
            if (sdk.getDialog()?.isOpen) await dialog(choices);
        }
    }

    let stalled = 0;
    let progress = await stage();
    if (progress < 17 && (questSkill(ctx, 'Fletching') < 10 || questSkill(ctx, 'Smithing') < 20)) {
        throw new Error('Tourist Trap needs 10 Fletching and 20 Smithing.');
    }
    for (let n = 0; n < 38 && progress < 30; n++) {
        requireLife();
        await escapeJail();
        questLog('tourist-trap-stage', { progress, x: x(), z: z(), level: level() });
        switch (progress) {
            case 0:
                phase('start', 'Travel to Irena at Shantay Pass');
                await supplies.kit(true, true);
                await enterDesert();
                await travel(ctx, ...irenaTile, 2);
                await speak(835, ...irenaTile, [/what's the matter/i, /did she go into the desert for/i,
                    /look for your daughter/i, /get your daughter back for you/i]);
                break;
            case 1:
            case 3:
                await captain(true);
                break;
            case 4:
                await enterCamp();
                break;
            case 5:
            case 6:
            case 7:
                phase('slave-disguise', 'Freeing a mining slave and trading desert clothes');
                if (!desertClothes.every(entry => holding(entry.id))) await supplies.kit(true, false);
                await enterCamp();
                await approachSlave([/just arrived/i, /sounds interesting/i, /what's that then/i, /try to undo them/i,
                    /funny you should say that/i, /give it (?:a|another) go/i, /Yes, I'll trade/i]);
                // A failed lock attempt can put the player in the surface cell after the dialogue closes.
                await sdk.waitForTicks(3);
                await escapeJail();
                break;
            case 8:
                await enterMine();
                break;
            case 9:
                phase('pineapple-request', 'Find out what the mine guard wants');
                await bribeRequest(false);
                break;
            case 10:
                phase('bedabin-key', 'Ask Al Shabim about the Tenti pineapple');
                await talkShabim([/looking for a pineapple/i, /Yes, I'm interested/i]);
                break;
            case 11:
                phase('plans', 'Distract Captain Siad and recover the technical plans');
                await getPlans(false);
                break;
            case 12:
                phase('prototype-permission', 'Show the plans to Al Shabim');
                if (!holding(plans.id)) await getPlans(true);
                if (!count(2349) || count(feathers) < 10 || !count(2347)) await supplies.kit(false, true);
                await talkShabim([/Yes, I'm very interested/i, /kind of curious/i], plans.id);
                break;
            case 13:
            case 14:
            case 15:
                phase('prototype-dart', 'Forge and fletch the prototype dart');
                await makeDart(progress);
                break;
            case 16:
                phase('pineapple-bribe', 'Give the Tenti pineapple to the mine guard');
                await bribeRequest(true);
                break;
            case 17:
            case 18:
            case 19:
                if (!(progress === 19 && !underground() && !inside() && holding(barrel.id))) await rescue(progress);
                if (!inside() && !underground() && holding(barrel.id)) await collectReward();
                break;
            case 27:
                await collectReward();
                break;
        }
        const next = await stage();
        if (next !== progress) stalled = 0;
        else if (++stalled >= (progress === 6 ? 8 : 3)) {
            throw new Error('Tourist Trap made no journal progress after ' + stalled + ' attempts at stage ' + progress + '.');
        }
        progress = next;
    }
    if (progress < 30) throw new Error('Tourist Trap exhausted its quest stage budget.');
}

export const runFleetTask = defineRecoverableToolkitQuest('Tourist Trap', journal, touristTrap);

if (import.meta.main) await runFleetTask();

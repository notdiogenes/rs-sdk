import { PRAYER_INDICES, PRAYER_LEVELS } from '../../../sdk/types';
import { ensurePrayerLevel, restorePrayerAtAltar } from '../prayer-supply';
import { ensureGroundGear as pickup } from '../quest-gear';
import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { throwingKnifeIds as throwingKnives, throwingKnivesHeld } from '../throwing-knives';
import { availableQuestTarget, questSkill, withQuestProtection } from './quest-combat';
import { continueDialog, questPhase, readQuest, travel, walk, type QuestContext } from './shared';
import { defineRecoverableToolkitQuest, toolkitJournal } from './toolkit-quest';
import { count, equip, ensureIkovSupplies, foodItem, has, ikovBowIds, ikovItems, ikovBridgeWeight, lightenForBridge, putAwayWarriorWeapon,
    stockWarriorKit, warriorKnifeReserve, prepareIkovRangedLoadout, recoverIkovItem, type Tile } from './temple-of-ikov-supplies';
import { ensureIkovWarriorRanged, ikovWarriorRangedLevel, recoverIkovProjectiles } from './temple-of-ikov-ranged';

const journal = 7378;
const title = /^temple of ikov$/i;
const { lucienPendant, armadylPendant, boots, wornBoots, iceArrows, shinyKey, staff, roots } = ikovItems;
const entrance: Tile = [2677, 3405];
const entranceApproach: Tile = [2678, 3405];
const exitLadder: Tile = [2659, 9892];
const trap: Tile = [2665, 9855];
const trapDoor: Tile = [2648, 9857];
const southGate: Tile = [2662, 9803];
const fearGate: Tile = [2662, 9815];
const fireDoor: Tile = [2646, 9870];
const secretDoor: Tile = [2643, 9892];
const bracket: Tile = [2671, 9804];
const chests: readonly Tile[] = [[2710, 9850], [2729, 9850], [2747, 9848], [2738, 9835], [2745, 9821], [2719, 9838]];
const guardianOptions = [/^i seek the staff of armadyl/i, /^lucien will give me a grand reward/i,
    /^you.re right, it.s time for my yearly bath/i, /^ok! i.ll help/i];

type Progress = 'start' | 'temple' | 'warrior-defeated' | 'roots-requested' | 'roots-paid' | 'armadyl' | 'staff';

function player(ctx: QuestContext) {
    const state = ctx.sdk.getState()?.player;
    if (!state || state.isDead) throw new Error('Temple of Ikov requires a living, attached character.');
    return state;
}

function inTemple(ctx: QuestContext) {
    const { worldX, worldZ, level } = player(ctx);
    return level === 0 && worldX >= 2627 && worldX <= 2754 && worldZ >= 9735 && worldZ <= 9919;
}

function inIceCavern(ctx: QuestContext) {
    const { worldX, worldZ } = player(ctx);
    return worldZ >= 9795 && (worldZ <= 9802 || worldX >= 2687) && worldZ < 9870;
}

function guardianSide(ctx: QuestContext) {
    const { worldX, worldZ } = player(ctx);
    return worldZ >= 9886 || (worldX >= 2660 && worldZ >= 9876 && worldZ < 9900);
}

function pastTrapDoor(ctx: QuestContext) {
    const { worldX, worldZ } = player(ctx);
    return worldZ >= 9858 && worldX <= 2653;
}

function phase(name: string, label: string) {
    questPhase('temple-of-ikov-' + name, label);
}

function dialogText({ sdk }: QuestContext) {
    const dialog = sdk.getDialog();
    return dialog?.isOpen ? [dialog.text, ...(dialog.allComponents?.map(component => component.text) ?? [])]
        .filter(Boolean).join(' ') : '';
}

async function progress(ctx: QuestContext): Promise<Progress> {
    const text = await toolkitJournal(ctx, journal, title);
    if (/i agreed to help the guardians/i.test(text)) return 'armadyl';
    if (/i now have the staff/i.test(text)) return 'staff';
    if (/winelda teleported me across/i.test(text)) return 'roots-paid';
    if (/winelda will teleport me across/i.test(text)) return 'roots-requested';
    if (/killed it using arrows made of ice/i.test(text)) return 'warrior-defeated';
    return readQuest(ctx, journal) === 'not-started' ? 'start' : 'temple';
}

async function wait(ctx: QuestContext, predicate: () => boolean, timeout = 5_000) {
    if (!predicate()) {
        try {
            await ctx.sdk.waitForCondition(predicate, timeout, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || !/timeout|timed out/i.test(error.message)) throw error;
        }
    }
    return predicate();
}

async function atLoc(ctx: QuestContext, [x, z]: Tile, ids: readonly number[], radius = 2) {
    await walk(ctx, x, z, radius);
    return (await ctx.sdk.scanNearbyLocs(12)).find(loc => loc.x === x && loc.z === z &&
        loc.level === player(ctx).level && ids.includes(loc.id));
}

async function transition(ctx: QuestContext, tile: Tile, id: number, landed: () => boolean, stand?: Tile) {
    for (let attempt = 1; attempt <= 3 && !landed(); attempt++) {
        if (stand) await walk(ctx, ...stand, 0);
        const loc = stand
            ? (await ctx.sdk.scanNearbyLocs(12)).find(entry => entry.id === id && entry.x === tile[0] && entry.z === tile[1])
            : await atLoc(ctx, tile, [id]);
        if (landed()) return;
        const dispatch = loc && await ctx.sdk.sendInteractLoc(loc.x, loc.z, id, 1);
        const arrived = await wait(ctx, landed);
        auditEvent('check', 'ikov-transition', { tile, id, attempt, arrived, dispatch, after: auditFrame(ctx.sdk.getState()) });
        if (!arrived && ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }
    if (!landed()) throw new Error(`Temple of Ikov could not confirm the landing from object ${id} at ${tile.join(', ')}.`);
}

async function crossDoor(ctx: QuestContext, stand: Tile, tile: Tile, id: number, destination: Tile,
    { interactFirst = false }: { interactFirst?: boolean } = {}) {
    const { sdk } = ctx;
    const landed = () => player(ctx).worldX === destination[0] && player(ctx).worldZ === destination[1];
    if (landed()) return;
    const findDoor = async (radius: number) => (await sdk.scanNearbyLocs(radius))
        .find(loc => loc.x === tile[0] && loc.z === tile[1] && loc.id === id);
    if (interactFirst) {
        const door = await findDoor(12);
        if (door && door.reachable !== false) {
            const action = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
            const arrived = action.success && await wait(ctx, landed, 10_000);
            auditEvent(arrived ? 'check' : 'setback', 'ikov-door-direct', {
                tile, id, destination, action, arrived, after: auditFrame(sdk.getState()),
            });
            if (arrived) return;
        }
    }
    try {
        await walk(ctx, ...stand, interactFirst ? 2 : 0);
    } catch (error) {
        throwIfExecutionAborted();
        if (!landed()) throw error;
        auditEvent('check', 'ikov-door-crossed-during-approach', { tile, id, destination, after: auditFrame(sdk.getState()) });
    }
    if (landed()) return;
    for (let attempt = 1; attempt <= 3 && !landed(); attempt++) {
        const door = await findDoor(6);
        const action = door && await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
        if (door) await wait(ctx, () => landed() || sdk.getDialog()?.isOpen === true ||
            !sdk.getNearbyLocs().some(loc => loc.id === id && loc.x === door.x && loc.z === door.z), 4_000);
        if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
        const step = landed() ? undefined : await sdk.sendWalk(...destination, false);
        const arrived = await wait(ctx, landed, 3_500);
        auditEvent('check', 'ikov-door', { tile, id, destination, attempt, action, step, arrived, after: auditFrame(sdk.getState()) });
    }
    if (!landed()) throw new Error(`Temple of Ikov could not cross the door at ${tile.join(', ')}.`);
}

async function speak(ctx: QuestContext, ids: readonly number[], choices: RegExp[] = []) {
    const { sdk, bot } = ctx;
    const nearby = () => sdk.getNearbyNpcs().find(npc => ids.includes(npc.id) && npc.reachable !== false &&
        npc.optionsWithIndex.some(option => /^talk-to$/i.test(option.text)));
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (!sdk.getDialog()?.isOpen) {
            if (!await wait(ctx, () => !!nearby(), 8_000)) continue;
            const npc = nearby();
            if (!npc) continue;
            const result = await bot.talkTo(npc);
            auditEvent('check', 'ikov-talk', { id: npc.id, attempt, success: result.success, message: result.message });
            if (!result.success && !sdk.getDialog()?.isOpen) continue;
        }
        await continueDialog(ctx, choices, 35);
        return;
    }
    throw new Error(`Could not open the Temple of Ikov dialogue with NPC ${ids.join('/')}.`);
}

async function leaveTrapPit(ctx: QuestContext) {
    const inPit = () => {
        const { worldX, worldZ } = player(ctx);
        return worldX >= 2679 && worldX <= 2685 && worldZ >= 9848 && worldZ <= 9855;
    };
    if (!inPit()) return;
    phase('trap-pit', 'Climb out of the trap pit');
    await transition(ctx, [2682, 9849], 101, () => !inPit());
}

async function leaveWarriorPassage(ctx: QuestContext) {
    const p = player(ctx);
    if (p.worldX > 2653 || p.worldZ < 9857) return;
    if (p.worldZ >= 9858) await crossDoor(ctx, [2648, 9858], trapDoor, 92, [2648, 9857]);
    for (let attempt = 1; attempt <= 3; attempt++) {
        const step = await ctx.sdk.sendWalk(2648, 9845, true);
        const clear = await wait(ctx, () => player(ctx).worldZ <= 9851, 6_000);
        auditEvent(clear ? 'check' : 'setback', 'ikov-clear-trap-door', { attempt, step, after: auditFrame(ctx.sdk.getState()) });
        if (clear) return;
    }
    throw new Error('Could not clear the south side of the trap door after crossing.');
}

async function leaveDarkRoom(ctx: QuestContext) {
    const p = player(ctx);
    if (p.worldX === 2654 && p.worldZ === 9767) await crossBootWeb(ctx, 9767, 9765);
    const stairs: Tile = player(ctx).worldZ >= 9756 ? [2638, 9763] : [2638, 9740];
    const approach: Tile = stairs[1] === 9763 ? [2641, 9764] : [2641, 9741];
    await transition(ctx, stairs, 96, () => player(ctx).worldZ >= 9792, approach);
}

export async function leaveTemple(ctx: QuestContext) {
    if (!inTemple(ctx)) return;
    await leaveTrapPit(ctx);
    if (guardianSide(ctx)) {
        if (player(ctx).worldZ >= 9893 && player(ctx).worldX <= 2651) {
            await crossDoor(ctx, [2643, 9893], secretDoor, 1586, [2643, 9892], { interactFirst: true });
        }
        await collectKey(ctx);
        await transition(ctx, exitLadder, 1755, () => player(ctx).worldZ < 6400);
        await crossDoor(ctx, [2657, 3496], [2657, 3496], 99, [2657, 3497]);
        return;
    }
    if (player(ctx).worldZ < 9792) await leaveDarkRoom(ctx);
    if (inIceCavern(ctx) && player(ctx).worldZ > 9804) await leaveIceCavern(ctx);
    else if (player(ctx).worldZ <= 9802) await leaveIceCavern(ctx);
    if (player(ctx).worldZ >= 9871) await crossDoor(ctx, [2646, 9871], fireDoor, 93, [2646, 9870]);
    await leaveWarriorPassage(ctx);
    await leaveFearGate(ctx);
    await transition(ctx, [2677, 9805], 1755, () => player(ctx).worldZ < 6400);
}

async function startWithLucien(ctx: QuestContext) {
    phase('lucien', 'Meet Lucien at the Flying Horse Inn');
    await travel(ctx, 2573, 3321, 2);
    await speak(ctx, [273], [/^i.m a mighty hero/i, /^that sounds like a laugh/i]);
    if (!await wait(ctx, () => has(ctx, lucienPendant) && readQuest(ctx, journal) === 'in-progress')) {
        throw new Error('Lucien did not confirm the quest and hand over his pendant.');
    }
    auditEvent('check', 'ikov-pendant-received', { id: lucienPendant, held: count(ctx, lucienPendant), tick: ctx.sdk.getState()?.tick });
}

async function enter(ctx: QuestContext) {
    if (inTemple(ctx)) return;
    // Route to the walkable tile beside the ladder before interacting with it.
    await travel(ctx, ...entranceApproach, 0);
    await transition(ctx, entrance, 1754, () => inTemple(ctx));
}

async function crossBootWeb(ctx: QuestContext, from: number, to: number) {
    const atDestination = () => player(ctx).worldX === 2654 && player(ctx).worldZ === to;
    if (atDestination()) return;
    await walk(ctx, 2654, from, 0);
    for (let attempt = 1; attempt <= 15; attempt++) {
        const web = (await ctx.sdk.scanNearbyLocs(6)).find(loc => loc.x === 2654 && loc.z === 9766 && loc.id === 733);
        if (web) {
            const knife = ctx.sdk.getInventory().find(item => item.id === 946);
            if (!knife) throw new Error('The dark cellar web requires a knife.');
            await ctx.sdk.sendUseItemOnLoc(knife.slot, web.x, web.z, web.id);
            if (!await wait(ctx, () => !ctx.sdk.getNearbyLocs().some(loc => loc.id === web.id && loc.x === web.x && loc.z === web.z), 2_500)) continue;
        }
        const action = await ctx.sdk.sendWalk(2654, to, false);
        const crossed = await wait(ctx, atDestination, 3_500);
        auditEvent(crossed ? 'check' : 'setback', 'ikov-boots-web-crossing', { from, to, attempt, action, crossed });
        if (crossed) return;
    }
    throw new Error(`Could not cross the dark cellar web toward ${to}.`);
}

async function getBoots(ctx: QuestContext) {
    if (!has(ctx, boots) && !has(ctx, wornBoots)) {
        phase('boots', 'Collect the boots of lightness in the dark cellar');
        if (player(ctx).worldZ >= 9792) await transition(ctx, [2651, 9808], 98, () => player(ctx).worldZ < 9792, [2656, 9806]);
        await crossBootWeb(ctx, 9765, 9767);
        await pickup(ctx, boots, [2654, 9767]);
    }
    if (player(ctx).worldZ < 9792) await leaveDarkRoom(ctx);
    if (!has(ctx, wornBoots)) await equip(ctx, [boots], [wornBoots]);
}

async function crossBridge(ctx: QuestContext, west: boolean) {
    if (west ? player(ctx).worldX <= 2647 : player(ctx).worldX >= 2651) return;
    const stand: Tile = west ? [2651, 9828] : [2647, 9828];
    const trigger: Tile = west ? [2650, 9828] : [2648, 9828];
    await walk(ctx, ...stand, 0);
    const loadout = ikovBridgeWeight(ctx, west && !has(ctx, 83));
    if (!loadout.ready) throw new Error("Cannot safely cross the Ikov bridge without confirmed negative weight.");
    auditEvent('check', 'ikov-bridge-weight', { west, ...loadout });
    const step = await ctx.sdk.sendWalk(...trigger, false);
    const crossed = await wait(ctx, () => west ? player(ctx).worldX <= 2647 : player(ctx).worldX >= 2651, 8_000);
    auditEvent(crossed ? 'check' : 'setback', 'ikov-bridge-crossing', { west, step, after: auditFrame(ctx.sdk.getState()) });
    if (!crossed) {
        throw new Error(`The temple bridge did not carry the player across: ${step.message}`);
    }
    // The bridge pauses the player after moving them onto the landing tile.
    await ctx.sdk.waitForTicks();
}

export async function repairSouthGate(ctx: QuestContext) {
    phase('bridge', 'Collect the lever across the bridge and repair the gate');
    if (!has(ctx, 83)) {
        await getBoots(ctx);
        if (player(ctx).worldZ === southGate[1]) {
            const step = await ctx.sdk.sendWalk(2662, 9808, false);
            const cleared = await wait(ctx, () => player(ctx).worldZ >= 9806);
            auditEvent(cleared ? 'check' : 'setback', 'ikov-clear-south-gate', { step, after: auditFrame(ctx.sdk.getState()) });
            if (!cleared) throw new Error('Could not leave the locked south gate.');
        }
        if (!ikovBridgeWeight(ctx, true).ready || ctx.sdk.getInventory().length >= 28) {
            await leaveTemple(ctx);
            await lightenForBridge(ctx);
            await enter(ctx);
        }
        await openFear(ctx);
        await crossBridge(ctx, true);
        await pickup(ctx, 83, [2637, 9819]);
    }
    await leaveFearGate(ctx);
    const initial = await atLoc(ctx, bracket, [86, 87]);
    if (initial?.id === 86) {
        const lever = ctx.sdk.getInventory().find(item => item.id === 83);
        if (!lever) throw new Error('The lever is missing from the backpack.');
        await ctx.bot.useItemOnLoc(lever, initial);
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }
    const fixed = await atLoc(ctx, bracket, [87]);
    if (!fixed) throw new Error('The lever bracket did not confirm the repair.');
    const pulled = await ctx.sdk.sendInteractLoc(fixed.x, fixed.z, 87, 1);
    if (!await wait(ctx, () => /hidden machinery/i.test(dialogText(ctx)))) {
        throw new Error('Pulling the repaired lever did not confirm the gate unlock.');
    }
    await continueDialog(ctx);
    auditEvent('check', 'ikov-gate-unlocked', { pulled, after: auditFrame(ctx.sdk.getState()) });
}

async function leaveIceCavern(ctx: QuestContext) {
    await crossDoor(ctx, [2662, 9802], southGate, 89, [2662, 9804]);
}

async function goIceCavern(ctx: QuestContext) {
    if (inIceCavern(ctx)) return;
    await leaveFearGate(ctx);
    await walk(ctx, 2662, 9808, 0);
    const closed = () => ctx.sdk.getNearbyLocs().some(loc => loc.x === southGate[0] && loc.z === southGate[1] && loc.id === 89);
    if (closed()) {
        const action = await ctx.sdk.sendInteractLoc(...southGate, 89, 1);
        await wait(ctx, () => !closed() || ctx.sdk.getDialog()?.isOpen === true);
        auditEvent('check', 'ikov-south-gate-probe', { action, closed: closed(), dialog: ctx.sdk.getDialog()?.text });
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
        if (closed()) await repairSouthGate(ctx);
    }
    await crossDoor(ctx, [2662, 9808], southGate, 89, [2662, 9802]);
}

async function leaveFearGate(ctx: QuestContext) {
    const { worldX, worldZ } = player(ctx);
    if (worldX <= 2647 && worldZ >= 9815 && worldZ <= 9835) await crossBridge(ctx, false);
    if (player(ctx).worldZ >= fearGate[1]) {
        await crossDoor(ctx, [2662, 9817], fearGate, 94, [2662, 9814], { interactFirst: true });
    }
}

async function openFear(ctx: QuestContext) {
    if (inIceCavern(ctx)) await leaveIceCavern(ctx);
    if (player(ctx).worldZ >= 9815) return;
    await equip(ctx, [lucienPendant]);
    await crossDoor(ctx, [2662, 9814], fearGate, 94, [2662, 9816]);
}

async function armTrap(ctx: QuestContext) {
    phase('trap', 'Search for and disable the trap before pulling the lever');
    for (let attempt = 1; attempt <= 3; attempt++) {
        const lever = await atLoc(ctx, trap, [91]);
        if (!lever) {
            await ctx.sdk.waitForTicks(6);
            continue;
        }
        const search = await ctx.sdk.sendInteractLoc(lever.x, lever.z, 91, 2);
        if (!await wait(ctx, () => /disable the trap/i.test(dialogText(ctx)))) {
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            auditEvent('setback', 'ikov-trap-search', { attempt, search });
            continue;
        }
        await continueDialog(ctx);
        const pull = await ctx.sdk.sendInteractLoc(lever.x, lever.z, 91, 1);
        await ctx.sdk.waitForTicks(4);
        auditEvent('check', 'ikov-trap-pull', { search, pull });
        if (pull.success) return;
    }
    throw new Error('Could not disable and pull the Chamber of Fear lever.');
}

const ammo = (ctx: QuestContext) => count(ctx, iceArrows) +
    (ctx.sdk.getEquipment().find(item => item.id === iceArrows)?.count ?? 0);
const arrowBudget = (ctx: QuestContext) => questSkill(ctx, 'Ranged') >= 60 ? 30 : 65;
const magicProtection = PRAYER_LEVELS[PRAYER_INDICES.protect_from_magic]!;
const canProtect = (ctx: QuestContext) => questSkill(ctx, 'Prayer') >= magicProtection;
const protectedLoadout = (ctx: QuestContext) => canProtect(ctx) &&
    (ctx.sdk.getPrayerState()?.prayerPoints ?? 0) >= 20;

async function heal(ctx: QuestContext, threshold: number) {
    const food = ctx.sdk.getInventory().find(foodItem);
    if (food && player(ctx).hp <= threshold) await ctx.bot.eatFood(food);
}

async function sustainKnifeProtection(ctx: QuestContext, reactivate: boolean) {
    const { sdk, bot } = ctx;
    const prayer = sdk.getPrayerState();
    if (!prayer || prayer.prayerLevel < magicProtection || prayer.prayerPoints > 8) return;
    const potion = sdk.getInventory().find(item => [139, 141, 143, 2434, 3024, 3026, 3028, 3030].includes(item.id));
    const drink = potion?.optionsWithIndex.find(option => /^drink$/i.test(option.text));
    if (!potion || !drink) return;
    const action = await sdk.sendUseItem(potion.slot, drink.opIndex);
    if (action.success && await wait(ctx, () => (sdk.getPrayerState()?.prayerPoints ?? 0) > prayer.prayerPoints, 2_500)) {
        if (reactivate && prayer.prayerPoints === 0) await bot.activatePrayer('protect_from_magic');
        auditEvent('check', 'ikov-prayer-restored', { before: prayer.prayerPoints, after: sdk.getPrayerState()?.prayerPoints });
    }
}

export async function gatherArrows(ctx: QuestContext, target: number, restock: () => Promise<void>) {
    await goIceCavern(ctx);
    phase('ice-arrows', 'Search the six ice cavern chests');
    let empty = 0;
    for (let pass = 1; pass <= Math.max(3, target); pass++) {
        const atStart = ammo(ctx);
        for (const tile of chests) {
            if (ammo(ctx) >= target) return;
            const p = player(ctx);
            if (p.hp <= Math.min(40, Math.ceil(p.maxHp * 0.45)) && !ctx.sdk.getInventory().some(foodItem)) {
                auditEvent('setback', 'ikov-ice-cavern-resupply', { hp: p.hp, arrows: ammo(ctx), target });
                await restock();
                await goIceCavern(ctx);
                phase('ice-arrows', 'Resume searching the ice cavern chests');
            }
            await heal(ctx, Math.ceil(player(ctx).maxHp * 0.65));
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            const { worldX, worldZ } = player(ctx);
            if (worldX >= 2745 && worldZ >= 9847 && worldZ <= 9850) {
                await ctx.sdk.sendWalk(2746, 9846, false);
                await wait(ctx, () => player(ctx).worldZ < 9847, 4_000);
            }
            let chest;
            try {
                // Leave the final approach to the object interaction. The tile
                // directly south of the north chest can stall a tile walk.
                chest = await atLoc(ctx, tile, [103, 104], 4);
            } catch (error) {
                throwIfExecutionAborted();
                player(ctx);
                auditEvent('setback', 'ikov-ice-chest-approach', { tile, pass, reason: String(error) });
                continue;
            }
            if (chest?.id === 103) {
                await ctx.sdk.sendInteractLoc(chest.x, chest.z, chest.id, 1);
                await wait(ctx, () => ctx.sdk.getNearbyLocs().some(loc => loc.id === 104 && loc.x === tile[0] && loc.z === tile[1]));
                chest = ctx.sdk.getNearbyLocs().find(loc => loc.id === 104 && loc.x === tile[0] && loc.z === tile[1]);
            }
            if (!chest) continue;
            const before = ammo(ctx);
            const feedback = Math.max(0, ...(ctx.sdk.getState()?.gameMessages ?? []).map(message => message.observationId ?? message.tick));
            const action = await ctx.sdk.sendInteractLoc(chest.x, chest.z, chest.id, 1);
            const searched = action.success && await wait(ctx, () => ammo(ctx) > before ||
                !!ctx.sdk.getState()?.gameMessages.some(message => (message.observationId ?? message.tick) > feedback &&
                    /search the chest, but find nothing/i.test(message.text)));
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            auditEvent(searched ? 'check' : 'setback', 'ikov-ice-chest', {
                tile, pass, searched, gained: ammo(ctx) - before, remaining: Math.max(0, target - ammo(ctx)), action,
            });
        }
        if (ammo(ctx) >= target) return;
        if (ammo(ctx) > atStart) empty = 0;
        else if (++empty >= 3) break;
    }
    throw new Error(`The ice cavern yielded ${ammo(ctx)} of ${target} required arrows.`);
}

class WarriorSuppliesDepleted extends Error {
    constructor(readonly supply: 'food' | 'arrows' | 'knives') {
        super(`Fire Warrior ${supply} depleted.`);
    }
}

async function fight(ctx: QuestContext, id: number, style: 'bow' | 'knives' | 'melee', won: () => boolean) {
    const { sdk, bot } = ctx;
    const ranged = style !== 'melee';
    const life = player(ctx).lifeId;
    if (!await wait(ctx, () => won() || !!availableQuestTarget(sdk.getState()!, id), 15_000)) {
        throw new Error(`Quest target ${id} is absent or occupied.`);
    }
    if (won()) return;
    const target = availableQuestTarget(sdk.getState()!, id);
    if (!target) throw new Error(`Quest target ${id} disappeared before combat.`);
    let lastAttack = -100;
    let lastKnifeCheck = throwingKnivesHeld(ctx);
    for (let tick = 0; style === 'knives' || tick < 500; tick++) {
        throwIfExecutionAborted();
        if (won()) return;
        const p = player(ctx);
        if (p.lifeId !== life) throw new Error(`The character lost its life fighting NPC ${id}.`);
        const state = sdk.getState()!;
        const npc = state.nearbyNpcs.find(entry => entry.index === target.index && entry.id === id);
        if (!npc || npc.hp === 0) {
            await sdk.waitForTicks(3);
            if (style === 'knives') await recoverIkovProjectiles(ctx, throwingKnives, 5);
            return;
        }
        const meals = ranged ? sdk.getInventory().filter(foodItem).length : 0;
        const eatAt = Math.ceil(p.maxHp * (style === 'knives' ? 0.8 : 0.6));
        // The approach can stock four meals. Save the retreat reserve when we actually need to eat.
        if (style === 'knives' && meals <= 4 && p.hp <= eatAt) {
            auditEvent('decision', 'ikov-warrior-food-reserve', { hp: p.hp, meals, eatAt });
            await heal(ctx, eatAt);
            throw new WarriorSuppliesDepleted('food');
        }
        if (ranged && p.hp <= Math.min(p.maxHp - 1, 35) && meals === 0) {
            throw new WarriorSuppliesDepleted('food');
        }
        await heal(ctx, eatAt);
        if (style === 'knives') {
            await sustainKnifeProtection(ctx, true);
            if (p.hp >= eatAt && lastKnifeCheck - throwingKnivesHeld(ctx) >= 12) {
                await recoverIkovProjectiles(ctx, throwingKnives, 4, 2);
                lastKnifeCheck = throwingKnivesHeld(ctx);
            }
        }
        if (ranged && !sdk.getEquipment().some(entry => entry.id === iceArrows && entry.count > 0)) {
            if (!count(ctx, iceArrows)) await recoverIkovProjectiles(ctx, [iceArrows], 3, 2);
            if (!count(ctx, iceArrows)) throw new WarriorSuppliesDepleted('arrows');
            await equip(ctx, [iceArrows]);
        }
        if (style === 'knives' && !sdk.getEquipment().some(entry => throwingKnives.includes(entry.id) && entry.count > 0)) {
            if (!throwingKnivesHeld(ctx)) await recoverIkovProjectiles(ctx, throwingKnives, 4, 2);
            if (!throwingKnivesHeld(ctx)) throw new WarriorSuppliesDepleted('knives');
            await equip(ctx, throwingKnives);
        }
        if (state.tick - lastAttack >= 6 && (p.combat.targetIndex !== npc.index || !p.combat.inCombat)) {
            lastAttack = state.tick;
            const option = style === 'knives' && npc.distance <= 4
                ? npc.optionsWithIndex.find(entry => /^attack$/i.test(entry.text)) : undefined;
            const attack = option ? await sdk.sendInteractNpc(npc.index, option.opIndex) : await bot.attack(npc, 3_000);
            auditEvent('check', 'ikov-attack', { id, index: npc.index, ranged, attack });
        }
        if (style === 'knives' && tick % 100 === 0) {
            auditEvent('check', 'ikov-knife-fight-progress', { tick: state.tick, targetHp: npc.hp, hp: p.hp,
                ranged: questSkill(ctx, 'Ranged'), knives: throwingKnivesHeld(ctx), arrows: ammo(ctx), meals });
        }
        await sdk.waitForTicks(1);
    }
    throw new Error(`Temple of Ikov could not confirm the defeat of NPC ${id}.`);
}

async function retreatFromWarrior(ctx: QuestContext) {
    const life = player(ctx).lifeId;
    const safe = () => {
        const p = player(ctx);
        if (p.lifeId !== life) throw new Error('Lost the character while retreating from the Fire Warrior.');
        return inTemple(ctx) && p.worldZ <= 9858;
    };
    for (let attempt = 1; attempt <= 3 && !safe(); attempt++) {
        await heal(ctx, Math.ceil(player(ctx).maxHp * 0.65));
        if (attempt > 1) {
            const p = player(ctx);
            const warrior = ctx.sdk.getNearbyNpcs().find(npc => npc.id === 277 && npc.hp !== 0);
            const side = warrior && warrior.x > p.worldX ? -1 : 1;
            // The Warrior can stand in the path selected by the client.
            for (const x of [p.worldX + side, p.worldX - side]) {
                const step = await ctx.sdk.sendWalk(x, p.worldZ, false);
                if (step.success && await wait(ctx, () => player(ctx).worldX === x, 1_200)) break;
            }
        }
        const action = await ctx.sdk.sendWalk(2648, 9858, true);
        const arrived = action.success && await wait(ctx, safe, 5_000);
        auditEvent(arrived ? 'check' : 'setback', 'ikov-knife-retreat', { attempt, action, arrived, after: auditFrame(ctx.sdk.getState()) });
    }
    if (!safe()) throw new Error('Could not reach the safe tile south of the Fire Warrior.');
    await heal(ctx, Math.ceil(player(ctx).maxHp * 0.85));
    await leaveTemple(ctx);
}

async function approachWarrior(ctx: QuestContext, requiredArrows: number, style: 'knives' | 'bow') {
    const extra = !canProtect(ctx);
    const needsPrayer = () => canProtect(ctx) && (ctx.sdk.getPrayerState()?.prayerPoints ?? 0) < magicProtection;
    async function restock() {
        await leaveTemple(ctx);
        await stockWarriorKit(ctx, extra, style);
        if (needsPrayer()) await restorePrayerAtAltar(ctx, 'ikov-warrior-prayer');
        await enter(ctx);
    }
    const needsKnives = () => style === 'knives' && throwingKnivesHeld(ctx) < warriorKnifeReserve;
    const needsFood = () => player(ctx).hp < Math.ceil(player(ctx).maxHp * 0.9) ||
        ctx.sdk.getInventory().filter(foodItem).length < (extra ? 15 : 4);
    if (needsPrayer() || needsKnives() || (needsFood() && (!inTemple(ctx) || player(ctx).hp < 40 || ammo(ctx) >= requiredArrows)))
        await restock();
    else if (!inTemple(ctx)) await enter(ctx);
    if (ammo(ctx) < requiredArrows) {
        await leaveWarriorPassage(ctx);
        if (!inIceCavern(ctx) && player(ctx).worldZ < 9815) await getBoots(ctx);
        await gatherArrows(ctx, requiredArrows, restock);
    }
    if (needsFood() || needsKnives()) await restock();
    if (!pastTrapDoor(ctx)) {
        await openFear(ctx);
        await armTrap(ctx);
        await crossDoor(ctx, [2648, 9857], trapDoor, 92, [2648, 9858]);
    }
}

export async function defeatWarrior(ctx: QuestContext) {
    if (questSkill(ctx, 'Ranged') < ikovWarriorRangedLevel) {
        await ensureIkovWarriorRanged(ctx, () => leaveTemple(ctx));
        await ensureIkovSupplies(ctx, { beforeWarrior: true, needsRoots: false, leaveTemple: () => leaveTemple(ctx) });
    }
    const bows = ikovBowIds(ctx);
    const style = bows.some(id => has(ctx, id)) ? 'bow' : 'knives';
    const requiredArrows = style === 'knives' ? 1 : arrowBudget(ctx);
    await approachWarrior(ctx, requiredArrows, style);
    let stalledTrips = 0;
    for (let trip = 0; ; trip++) {
        phase('fire-warrior', style === 'knives' ? 'Defeat the Fire Warrior of Lesarkus with throwing knives'
            : 'Defeat the Fire Warrior of Lesarkus with ice arrows');
        await equip(ctx, style === 'knives' ? throwingKnives : bows);
        await equip(ctx, [iceArrows]);
        auditEvent('check', 'ikov-warrior-loadout', { style, knives: throwingKnivesHeld(ctx), arrows: ammo(ctx) });
        const combat = ctx.sdk.getState()?.combatStyle;
        const rapid = combat?.styles.find(style => style.type === 'Rapid');
        if (rapid && combat?.currentStyle !== rapid.index) {
            const action = await ctx.sdk.sendSetCombatStyle(rapid.index);
            const confirmed = action.success && await wait(ctx, () => ctx.sdk.getState()?.combatStyle?.currentStyle === rapid.index);
            auditEvent(confirmed ? 'check' : 'setback', 'ikov-rapid-style', { action, confirmed });
        }
        await walk(ctx, 2646, 9869, 0);
        const rangedXp = ctx.sdk.getSkill('Ranged')?.experience ?? 0;
        const knivesBeforeFight = throwingKnivesHeld(ctx);
        let shortage: WarriorSuppliesDepleted | undefined;
        try {
            if (style === 'knives') await sustainKnifeProtection(ctx, false);
            await withQuestProtection(ctx, ['protect_from_magic'], async () => {
                if (!ctx.sdk.getNearbyNpcs().some(npc => npc.id === 277 && npc.hp !== 0)) {
                    const door = await atLoc(ctx, fireDoor, [93]);
                    if (!door) throw new Error('The Fire Warrior door is missing.');
                    await ctx.sdk.sendInteractLoc(door.x, door.z, door.id, 1);
                }
                await fight(ctx, 277, style, () => false);
            });
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof WarriorSuppliesDepleted)) throw error;
            shortage = error;
            if (style === 'knives') await retreatFromWarrior(ctx);
            else await walk(ctx, 2648, 9858, 0);
        }
        if (await progress(ctx) === 'warrior-defeated') return;
        if (style === 'bow' && !shortage) throw new Error('The journal did not confirm the Fire Warrior kill.');
        if (style === 'bow' && trip >= 2) {
            throw new Error(`Fire Warrior supplies exhausted after ${trip} resupply trips.`, { cause: shortage });
        }
        const xpGained = (ctx.sdk.getSkill('Ranged')?.experience ?? 0) - rangedXp;
        const knivesUsed = knivesBeforeFight - throwingKnivesHeld(ctx);
        auditEvent('setback', 'ikov-fight-retreat', { supply: shortage?.supply, trip: trip + 1, hp: player(ctx).hp,
            arrows: ammo(ctx), knives: throwingKnivesHeld(ctx), knivesUsed, rangedXpGained: xpGained });
        if (style === 'knives') {
            stalledTrips = xpGained > 0 || knivesUsed > 0 ? 0 : stalledTrips + 1;
            if (stalledTrips >= 3) {
                const reason = shortage ? ` The last attempt stopped for ${shortage.supply}.` : '';
                throw new Error(`Three Fire Warrior attempts showed no knife attacks.${reason}`, { cause: shortage });
            }
        }
        await approachWarrior(ctx, shortage?.supply === 'arrows' ? requiredArrows : Math.min(25, requiredArrows), style);
    }
}

async function winelda(ctx: QuestContext, stage: Progress) {
    if (guardianSide(ctx)) return;
    phase('winelda', 'Pay Winelda and confirm the lava teleport');
    if (!pastTrapDoor(ctx)) {
        await openFear(ctx);
        await crossDoor(ctx, [2648, 9857], trapDoor, 92, [2648, 9858]);
    }
    if (player(ctx).worldZ < 9871) await crossDoor(ctx, [2646, 9870], fireDoor, 93, [2646, 9871]);
    if (player(ctx).worldZ <= 9872) {
        await ctx.sdk.sendWalk(2647, 9873, false);
        if (!await wait(ctx, () => player(ctx).worldZ >= 9873, 4_000)) {
            throw new Error('Could not leave the Fire Warrior doorway toward Winelda.');
        }
    }
    await walk(ctx, 2655, 9875, 2);
    if (stage === 'warrior-defeated') await speak(ctx, [276], [/^yes i do/i]);
    const before = count(ctx, roots);
    const owesRoots = stage === 'warrior-defeated' || stage === 'roots-requested';
    if (owesRoots && before < 20) throw new Error('Winelda requires 20 unnoted limpwurt roots.');
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (!guardianSide(ctx)) await speak(ctx, [276]);
        if (!await wait(ctx, () => guardianSide(ctx), 9_000)) continue;
        await ctx.sdk.waitForTicks(4);
        const after = count(ctx, roots);
        auditEvent('check', 'ikov-winelda-landing', { before, after, afterState: auditFrame(ctx.sdk.getState()) });
        if (owesRoots && before - after !== 20) throw new Error('Winelda teleported without the expected 20-root payment.');
        return;
    }
    throw new Error('Winelda’s lava teleport did not land.');
}

async function collectKey(ctx: QuestContext) {
    if (has(ctx, shinyKey)) return;
    phase('shiny-key', 'Collect the shiny key for the temple exit');
    await withQuestProtection(ctx, ['protect_from_melee'], async () => {
        await walk(ctx, 2659, 9884, 1);
        await walk(ctx, 2632, 9885, 1);
        await pickup(ctx, shinyKey, [2628, 9859]);
    });
}

async function guardian(ctx: QuestContext, stage: Progress) {
    phase('guardian', 'Get the Armadyl pendant from a Guardian');
    const pendant = ctx.sdk.getEquipment().find(item => item.id === lucienPendant);
    if (pendant) {
        const removed = await ctx.bot.unequipItem(pendant);
        if (!removed.success) throw new Error(removed.message);
    }
    if (has(ctx, armadylPendant)) return;
    await crossDoor(ctx, [2643, 9892], secretDoor, 1586, [2643, 9893]);
    await walk(ctx, 2639, 9899, 3);
    await speak(ctx, [274, 275], stage === 'armadyl' ? [] : guardianOptions);
    if (!await wait(ctx, () => has(ctx, armadylPendant))) throw new Error('The Guardian did not hand over the Armadyl pendant.');
    if (await progress(ctx) !== 'armadyl') throw new Error('The journal did not confirm the Armadyl allegiance.');
    auditEvent('check', 'ikov-pendant-received', { id: armadylPendant, held: count(ctx, armadylPendant), tick: ctx.sdk.getState()?.tick });
}

// m49_54 encloses local tiles 36..45 by 18..24. An interaction with
// Lucien may move the player to either edge of this room before a restart.
export function insideLucienHouse(x: number, z: number, level: number) {
    return level === 0 && x >= 3172 && x <= 3181 && z >= 3474 && z <= 3480;
}

async function finish(ctx: QuestContext, lucienSide: boolean) {
    phase('finish', lucienSide ? 'Deliver the staff to Lucien' : 'Wear the Armadyl pendant and defeat Lucien');
    const p = player(ctx);
    if (!insideLucienHouse(p.worldX, p.worldZ, p.level)) {
        await travel(ctx, 3176, 3482, 2);
        await crossDoor(ctx, [3176, 3482], [3176, 3481], 102, [3176, 3480]);
    }
    await walk(ctx, 3176, 3476, 3);
    if (lucienSide) {
        await speak(ctx, [272], [/^yes! here it is/i]);
        return;
    }
    await equip(ctx, [armadylPendant]);
    await putAwayWarriorWeapon(ctx);
    const defeated = () => readQuest(ctx, journal) === 'complete' || /you have defeated me for now/i.test(dialogText(ctx));
    await fight(ctx, 272, 'melee', defeated);
    if (!await wait(ctx, defeated, 8_000)) throw new Error('Lucien’s defeat dialogue did not appear.');
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
}

/** Prefer a usable weapon over adding an optional Prayer training goal. */
export function ikovWarriorStocked(ctx: QuestContext, bank: readonly { id: number; count: number }[] = []) {
    const ranged = Math.max(ikovWarriorRangedLevel, questSkill(ctx, 'Ranged'));
    const bows = ikovItems.bows.filter(bow => bow.ranged <= ranged).map(bow => bow.id);
    const stock = [...ctx.sdk.getInventory(), ...ctx.sdk.getEquipment(), ...bank];
    return stock.some(item => item.count > 0 && bows.includes(item.id)) ||
        stock.filter(item => throwingKnives.includes(item.id)).reduce((n, item) => n + item.count, 0) >= warriorKnifeReserve;
}

export const runFleetTask = defineRecoverableToolkitQuest('Temple of Ikov', journal, async ctx => {
    phase('preflight', 'Check Temple of Ikov requirements and journal');
    for (const [skill, minimum] of [['Thieving', 42], ['Ranged', 1], ['Hitpoints', 20]] as const) {
        const level = questSkill(ctx, skill);
        if (level < minimum) throw new Error(`Temple of Ikov needs ${minimum} ${skill} for this route. Current level: ${level}.`);
    }
    let stage = await progress(ctx);
    if (stage === 'staff' && !await recoverIkovItem(ctx, staff, () => leaveTemple(ctx))) {
        throw new Error('The Ikov journal reports a staff absent from gear, backpack and storage.');
    }
    if (stage === 'armadyl' && !(inTemple(ctx) && guardianSide(ctx))) {
        await recoverIkovItem(ctx, armadylPendant, () => leaveTemple(ctx));
    }
    if (has(ctx, staff) || (stage === 'armadyl' && has(ctx, armadylPendant))) {
        await leaveTemple(ctx);
        await finish(ctx, has(ctx, staff));
        return;
    }
    const beforeWarrior = stage === 'start' || stage === 'temple';
    // Train before the first kit is assembled. Never deposit quest gear on a
    // resumed journal or make Prayer a prerequisite for an existing route.
    if (stage === 'start' && !canProtect(ctx) && !ikovWarriorStocked(ctx)) {
        phase('protection', 'Check banked weapons before training Prayer for Protect from Magic');
        await leaveTemple(ctx);
        await ensurePrayerLevel(ctx, magicProtection, { x: 2809, z: 3441 },
            () => ikovWarriorStocked(ctx, ctx.sdk.getBankItems()));
    }
    if (beforeWarrior) await ensureIkovWarriorRanged(ctx, () => leaveTemple(ctx));
    if (stage === 'start') await prepareIkovRangedLoadout(ctx, false, () => leaveTemple(ctx));
    // The knife kit needs slots for ore and smithing tools. Collect the
    // roots after the Warrior for that route, keeping the bow shortcut.
    const needsRoots = (beforeWarrior && protectedLoadout(ctx) && ikovBowIds(ctx).some(id => has(ctx, id))) ||
        stage === 'warrior-defeated' || stage === 'roots-requested';
    await ensureIkovSupplies(ctx, { beforeWarrior, needsRoots, leaveTemple: () => leaveTemple(ctx) });
    // The fear gate still requires Lucien's pendant after the Warrior.
    // Don't walk back across it solely to replace an item we no longer need.
    const needsGate = !inTemple(ctx) || player(ctx).worldZ < fearGate[1];
    if (stage === 'start' || ((beforeWarrior || needsGate) &&
            !await recoverIkovItem(ctx, lucienPendant, () => leaveTemple(ctx)))) {
        await leaveTemple(ctx);
        await startWithLucien(ctx);
    }
    await enter(ctx);
    await leaveTrapPit(ctx);
    if (beforeWarrior) {
        await equip(ctx, [lucienPendant]);
        await defeatWarrior(ctx);
        stage = await progress(ctx);
        if (count(ctx, roots) < 20) {
            await ensureIkovSupplies(ctx, { beforeWarrior: false, needsRoots: true, leaveTemple: () => leaveTemple(ctx) });
            await enter(ctx);
        }
    }
    await winelda(ctx, stage);
    await collectKey(ctx);
    await guardian(ctx, stage);
    await leaveTemple(ctx);
    await finish(ctx, false);
});

if (import.meta.main) await runFleetTask();

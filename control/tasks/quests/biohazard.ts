import { taskEnv } from '../../fleet-task';
import type { NearbyNpc } from '../../../sdk/types';
import { biohazardKit, biohazardRobesReady, makeBiohazardRoom, prepareBiohazardSupplies } from './biohazard-supplies';
import { questFood } from './quest-combat';
import { changeFloor, continueDialog, groundItem, journalText, questPhase, readQuest, travel, waitForQuestJournal, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitFight, toolkitLoc } from './toolkit-quest';

const journal = 7352;
const plagueCityJournal = 7372;
const item = {
    birdfeed: 422, pigeons: 424, apple: 1984, doctor: 430, key: 423, distillator: 420,
    honey: 416, broline: 417, ethenea: 415, sample: 418, paper: 419, priestTop: biohazardKit.priestTop, priestBottom: biohazardKit.priestBottom, sword: biohazardKit.sword,
};
const patterns = [
    [15, /I need to confront the King/i], [14, /I should see what Elena thinks/i],
    [12, /I must smuggle the items/i], [10, /asked me to take the following items/i],
    [7, /I managed to find Elena's distillator/i], [6, /I have rather unkindly poisoned/i],
    [5, /Somewhere in this city is Elena's distillator/i], [4, /Watch Tower is now surrounded/i],
    [3, /chucked some birdfeed/i], [2, /Omart will be able to get me over the wall/i], [1, /I need to talk to Jerico/i],
] as const;
function requireState(value: unknown, message: string): asserts value {
    if (!value) throw new Error(message);
}
function player(ctx: QuestContext) {
    const p = ctx.sdk.getState()?.player;
    requireState(p && !p.isDead, 'The player is unavailable or dead.');
    return p;
}
function held(ctx: QuestContext, id: number) {
    return ctx.sdk.getInventory().find(i => i.id === id);
}
function worn(ctx: QuestContext, id: number) {
    return ctx.sdk.getEquipment().some(i => i.id === id);
}
async function equip(ctx: QuestContext, id: number) {
    if (worn(ctx, id)) return;
    const i = held(ctx, id);
    requireState(i, 'Equipment missing: ' + id);
    const result = await ctx.bot.equipItem(i);
    requireState(result.success && worn(ctx, id), result.message);
}
async function stage(ctx: QuestContext) {
    const journalState = readQuest(ctx, journal);
    if (journalState === 'complete') return 16;
    if (journalState === 'not-started') return 0;
    const text = await journalText(ctx, journal, /^Biohazard$/i);
    const result = patterns.find(([, re]) => re.test(text));
    requireState(result, 'Unrecognized Biohazard journal: ' + text);
    return result[0];
}
function checkpoint(ctx: QuestContext, phase: string, questStage?: number) {
    const state = ctx.sdk.getState();
    const p = player(ctx);
    console.log(JSON.stringify({
        kind: 'biohazard-checkpoint', account: taskEnv().BOT_USERNAME, phase, questStage,
        journal: state?.questJournal?.[journal], questPoints: state?.questPoints, tick: state?.tick,
        position: [p.worldX, p.worldZ, p.level], hp: p.hp,
        inventory: ctx.sdk.getInventory().map(({ id, count }) => ({ id, count })),
        equipment: ctx.sdk.getEquipment().map(({ id, count, slot }) => ({ id, count, slot })),
    }));
    questPhase('biohazard-' + phase, phase);
}
function retry(phase: string, reason: string, detail: object = {}) {
    console.log(JSON.stringify({ kind: 'biohazard-retry', phase, reason, ...detail }));
}
async function until(ctx: QuestContext, done: () => unknown, message: string, ms = 9_000) {
    if (!done()) await ctx.sdk.waitForCondition(() => Boolean(done()), ms).catch(() => null);
    requireState(done(), message);
}
async function converse(ctx: QuestContext, npc: RegExp | NearbyNpc, options: RegExp[] = []) {
    const { bot, sdk } = ctx;
    const dialogOpen = () => Boolean(sdk.getDialog()?.isOpen);
    let reason = 'Dialog did not open';
    for (let attempt = 0; attempt < 5 && !dialogOpen(); attempt++) {
        const nearby = sdk.getNearbyNpcs()
            .filter(candidate => candidate.hp !== 0 && (npc instanceof RegExp
                ? npc.test(candidate.name) : candidate.index === npc.index && candidate.id === npc.id))
            .sort((a, b) => Number(b.reachable === true) - Number(a.reachable === true) || a.distance - b.distance)[0];
        if (nearby?.reachable === true && (nearby.distance <= 3 || attempt % 2 === 0)) {
            const result = await sdk.sendTalkToNpc(nearby.index);
            if (!result.success) reason = result.message;
        } else {
            const result = await bot.talkTo(nearby ?? npc);
            if (!result.success) reason = result.message;
        }
        // The SDK can return after two idle ticks while the NPC is still turning or moving.
        if (!dialogOpen()) await sdk.waitForCondition(state => state.dialog.isOpen, 3_200).catch(() => null);
        if (!dialogOpen()) {
            retry('dialogue', reason, { attempt: attempt + 1, npc: nearby?.name, index: nearby?.index });
        }
    }
    requireState(dialogOpen(), reason);
    let quiet = 0;
    for (let tick = 0; tick < 230; tick++) {
        const dialog = sdk.getDialog();
        if (!dialog?.isOpen) {
            if (++quiet >= 10) return;
        } else {
            quiet = 0;
            if (dialog.options.length) {
                const match = [/^click here to continue$/i, ...options].find(re => dialog.options.some(o => re.test(o.text)));
                requireState(match, 'Unexpected dialogue choices: ' + dialog.options.map(o => o.text).join(' | '));
                await sdk.clickDialogByText(match);
            } else {
                await sdk.sendClickDialog(0);
            }
        }
        await sdk.waitForTicks(1);
    }
    throw new Error('Dialogue did not finish.');
}
async function locAction(ctx: QuestContext, x: number, z: number, id: number, op = 1) {
    const result = await ctx.sdk.sendInteractLoc(x, z, id, op);
    requireState(result.success, result.message);
}
async function localWalk(ctx: QuestContext, x: number, z: number) {
    const onTile = () => player(ctx).worldX === x && player(ctx).worldZ === z;
    if (onTile()) return;
    for (let attempt = 0; attempt < 3 && !onTile(); attempt++) {
        const response = await ctx.sdk.sendWalk(x, z);
        await ctx.sdk.waitForCondition(onTile, 4_000).catch(() => null);
        if (!onTile()) {
            const p = player(ctx);
            retry('local-route', response.message, { destination: [x, z], position: [p.worldX, p.worldZ, p.level] });
        }
    }
    requireState(onTile(), 'Local route did not reach ' + x + ', ' + z);
}
async function getBirdfeed(ctx: QuestContext) {
    await walk(ctx, 2611, 3325, 0);
    for (let i = 0; i < 8 && !held(ctx, item.birdfeed); i++) {
        const loc = await toolkitLoc(ctx, 2611, 3326, [2056, 2057]);
        await locAction(ctx, loc.x, loc.z, loc.id);
        await ctx.sdk.waitForTicks(4);
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }
    requireState(held(ctx, item.birdfeed), 'Jerico’s cupboard did not yield birdfeed.');
}
async function enterWestArdougne(ctx: QuestContext, current: number) {
    if (current === 1) {
        checkpoint(ctx, 'jerico', current);
        await walk(ctx, 2612, 3324, 2);
        await converse(ctx, /^jerico$/i);
        current = await stage(ctx);
        requireState(current === 2, 'Jerico did not advance the journal.');
    }
    if (current <= 3 && !held(ctx, item.pigeons)) {
        checkpoint(ctx, 'pigeon-cage', current);
        await groundItem(ctx, /^pigeon cage$/i, 2618, 3324);
        requireState(held(ctx, item.pigeons), 'The pigeon cage is empty.');
    }
    if (current === 2) {
        checkpoint(ctx, 'birdfeed', current);
        if (!held(ctx, item.birdfeed)) await getBirdfeed(ctx);
        await walk(ctx, 2561, 3300, 0);
        const tower = await toolkitLoc(ctx, 2561, 3301, [2067]);
        for (let i = 0; i < 4; i++) {
            const feed = held(ctx, item.birdfeed);
            if (!feed) break;
            await ctx.sdk.sendUseItemOnLoc(feed.slot, tower.x, tower.z, tower.id);
            await ctx.sdk.waitForTicks(5);
        }
        current = await stage(ctx);
        requireState(current === 3, 'The watchtower did not register the birdfeed.');
    }
    if (current === 3) {
        checkpoint(ctx, 'release-pigeons', current);
        await walk(ctx, 2561, 3300, 0);
        const cage = held(ctx, item.pigeons);
        requireState(cage, 'The full pigeon cage is missing.');
        await ctx.sdk.sendUseItem(cage.slot);
        await until(ctx, () => !held(ctx, item.pigeons), 'The pigeons did not leave the cage.');
        requireState(await stage(ctx) === 4, 'The watchtower distraction did not register.');
    }
    await crossWest(ctx, 4);
    requireState(await stage(ctx) === 5, 'Omart did not advance the journal.');
}

function inWestArdougne(ctx: QuestContext) {
    const { worldX: x, worldZ: z } = player(ctx);
    return x >= 2448 && x <= 2556 && z >= 3264 && z <= 3392;
}

async function crossWest(ctx: QuestContext, current: number) {
    checkpoint(ctx, 'omart', current);
    await walk(ctx, 2559, 3266, 2);
    await converse(ctx, /^omart$/i, [/^ok, lets do it\.$/i]);
    requireState(inWestArdougne(ctx), 'Omart did not take the player across.');
}

async function crossEast(ctx: QuestContext) {
    await walk(ctx, 2556, 3266, 2);
    await converse(ctx, /^kilron$/i, [/^yes i do\.$/i]);
    requireState(player(ctx).worldX >= 2559, 'Kilron did not take the player back over the wall.');
}
async function fence(ctx: QuestContext, intoYard: boolean) {
    const crossed = () => (player(ctx).worldX >= 2542) === intoYard;
    if (crossed()) return;
    await walk(ctx, intoYard ? 2541 : 2542, 3331, 0);
    for (let i = 0; i < 4 && !crossed(); i++) {
        await locAction(ctx, 2541, 3331, 2068);
        await ctx.sdk.waitForTicks(7);
    }
    requireState(crossed(), 'The fence crossing did not land on the expected side.');
}
async function poisonStew(ctx: QuestContext) {
    checkpoint(ctx, 'stew', 5);
    if (!held(ctx, item.apple)) {
        try {
            await groundItem(ctx, /^rotten apples?$/i, 2535, 3333);
        } catch (error) {
            if (!String(error).includes('Could not find /')) throw error;
            await groundItem(ctx, /^rotten apples?$/i, 2535, 3333);
        }
    }
    await fence(ctx, true);
    const apple = held(ctx, item.apple);
    requireState(apple, 'The rotten apple is missing.');
    await ctx.bot.useItemOnLoc(apple, await toolkitLoc(ctx, 2543, 3332, [2043]), { timeout: 13_000 });
    await until(ctx, () => !held(ctx, item.apple), 'The cauldron did not take the apple.');
    await ctx.sdk.waitForTicks(6);
    requireState(await stage(ctx) === 6, 'The journal did not record the poisoned stew.');
    await fence(ctx, false);
}

async function getGown(ctx: QuestContext) {
    if (worn(ctx, item.doctor) || held(ctx, item.doctor)) return;
    checkpoint(ctx, 'doctor-gown', 6);
    const { worldX: x, worldZ: z } = player(ctx);
    if (x >= 2542 && x <= 2545 && z >= 3330 && z <= 3333) await fence(ctx, false);
    for (const approach of [2518, 2517]) {
        await walk(ctx, approach, 3275, 0);
        const cupboard = await toolkitLoc(ctx, 2517, 3276, [2062, 2063]);
        if (cupboard.id === 2062) {
            await locAction(ctx, cupboard.x, cupboard.z, cupboard.id);
            await ctx.sdk.waitForTicks(3);
        }
        await locAction(ctx, 2517, 3276, 2063);
        await ctx.sdk.waitForTicks(5);
        if (held(ctx, item.doctor)) return;
    }
    throw new Error('The nurse’s cupboard did not yield a doctor gown.');
}

async function southEntrance(ctx: QuestContext, enter: boolean) {
    const crossed = () => (player(ctx).worldZ >= 3321) === enter;
    if (enter) {
        const p = player(ctx);
        if (p.worldX !== 2551 || p.worldZ !== 3320) await walk(ctx, 2551, 3319, 0);
    }
    if (!enter) {
        const p = player(ctx);
        if (p.worldX <= 2548 && p.worldZ >= 3325) {
            await localWalk(ctx, 2547, 3325);
            for (let attempt = 0; attempt < 6 && player(ctx).worldZ >= 3325; attempt++) {
                const open = (await ctx.sdk.scanNearbyLocs(5)).find(l => l.id === 1531 && l.x === 2547 && l.z === 3325);
                if (open) {
                    await locAction(ctx, open.x, open.z, open.id);
                    await ctx.sdk.waitForTicks(2);
                }
                await ctx.sdk.sendWalk(2547, 3324);
                await ctx.sdk.waitForTicks(4);
            }
            requireState(player(ctx).worldZ <= 3324, 'The open door leaf still blocks the south passage.');
        }
        await localWalk(ctx, 2551, 3321);
    }
    for (let i = 0; i < 5 && !crossed(); i++) {
        const door = (await ctx.sdk.scanNearbyLocs(6)).find(l => l.id === 2036 && l.x === 2551 && l.z === 3320);
        if (door) await locAction(ctx, door.x, door.z, door.id);
        for (let tick = 0; tick < 10 && !crossed(); tick++) {
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            await ctx.sdk.waitForTicks(1);
        }
    }
    requireState(crossed(), 'The south headquarters door did not move the player through.');
}
async function groundDoor(ctx: QuestContext, west: boolean) {
    const crossed = () => (player(ctx).worldX <= 2546) === west;
    if (crossed()) return;
    if (west) await localWalk(ctx, 2548, 3324);
    for (let i = 0; i < 7 && !crossed(); i++) {
        const closed = (await ctx.sdk.scanNearbyLocs(7)).find(l => l.id === 1530 && l.x === 2546 && l.z === 3325);
        if (closed) {
            await locAction(ctx, closed.x, closed.z, closed.id);
            await ctx.sdk.waitForTicks(3);
        }
        await ctx.sdk.sendWalk(west ? 2545 : 2548, west ? 3325 : 3326);
        await ctx.sdk.waitForTicks(6);
        if (crossed()) break;
        // The open leaf swings across the south approach, so reopen it from the doorway.
        const open = (await ctx.sdk.scanNearbyLocs(6)).find(l => l.id === 1531 && l.x === 2547 && l.z === 3325);
        if (open) {
            retry('headquarters-interior-door', 'The open door is obstructing the approach.', { direction: west ? 'west' : 'east' });
            await locAction(ctx, open.x, open.z, open.id);
            await ctx.sdk.waitForTicks(4);
        }
    }
    requireState(crossed(), 'The ground-floor headquarters door did not move the player through.');
}
async function upstairsDoor(ctx: QuestContext, east: boolean) {
    const crossed = () => (player(ctx).worldX >= 2547) === east;
    if (crossed()) return;
    if (east) await localWalk(ctx, 2546, 3325);
    else await localWalk(ctx, 2547, 3325);
    for (let i = 0; i < 5 && !crossed(); i++) {
        const closed = (await ctx.sdk.scanNearbyLocs(5)).find(l => l.id === 2034 && l.x === 2547 && l.z === 3325);
        if (closed) await locAction(ctx, closed.x, closed.z, closed.id);
        await ctx.sdk.waitForTicks(5);
    }
    requireState(crossed(), 'The upstairs headquarters door did not move the player through.');
}
function onGroundInside(ctx: QuestContext) {
    const p = player(ctx);
    return p.level === 0 && p.worldX >= 2540 && p.worldX <= 2556 && p.worldZ >= 3321 && p.worldZ <= 3328;
}
async function upstairsGate(ctx: QuestContext, east: boolean) {
    const crossed = () => (player(ctx).worldX >= 2552) === east;
    if (crossed()) return;
    await localWalk(ctx, east ? 2551 : 2552, 3326);
    for (let i = 0; i < 6 && !crossed(); i++) {
        const closed = (await ctx.sdk.scanNearbyLocs(6)).find(l => l.id === 2058 && l.x === 2551 && l.z === 3326);
        if (closed) await locAction(ctx, closed.x, closed.z, closed.id);
        await ctx.sdk.waitForTicks(5);
    }
    requireState(crossed(), 'The upstairs gate did not move the player through.');
}
async function getKey(ctx: QuestContext) {
    checkpoint(ctx, 'mourner-key', 6);
    for (let i = 0; i < 20 && !held(ctx, item.key); i++) {
        const npc = ctx.sdk.getNearbyNpcs().filter(n => n.id === 370 && n.reachable !== false && n.hp !== 0)
            .sort((a, b) => Number(a.hp !== null) - Number(b.hp !== null) || a.distance - b.distance)[0];
        if (!npc) {
            await ctx.sdk.waitForTicks(14);
            continue;
        }
        try {
            // The game gives the key to the Mourner's retaliation target.
            if (!player(ctx).combat.inCombat) await converse(ctx, npc, [/^just hold your breath and count to ten\.$/i]);
            await toolkitFight(ctx, npc, () => Boolean(held(ctx, item.key)));
        } catch (error) {
            if (player(ctx).hp <= 3) throw error;
            retry('mourner-key', String(error), { npc: npc.index });
        }
        await ctx.sdk.waitForTicks(5);
    }
    requireState(held(ctx, item.key), 'No Mourner key was awarded.');
}
async function headquartersStairs(ctx: QuestContext, up: boolean) {
    const destination = up ? 1 : 0;
    const [x, z, id] = up ? [2542, 3324, 1738] : [2543, 3325, 1740];
    for (let attempt = 0; attempt < 3 && player(ctx).level !== destination; attempt++) {
        const stairs = (await ctx.sdk.scanNearbyLocs(7)).find(l => l.id === id && l.x === x && l.z === z);
        if (!stairs || stairs.reachable === false) break;
        await locAction(ctx, stairs.x, stairs.z, stairs.id);
        await ctx.sdk.waitForTicks(5);
    }
    if (player(ctx).level !== destination) {
        retry('headquarters-stairs', 'The direct staircase interaction did not change floors.', { destination });
        await changeFloor(ctx, up ? 'up' : 'down', x, z, 3);
    }
    requireState(player(ctx).level === destination, 'The headquarters staircase did not change floors.');
}
async function getDistillator(ctx: QuestContext) {
    await getGown(ctx);
    await equip(ctx, item.doctor);
    await equip(ctx, item.sword);
    if (player(ctx).level === 0) {
        checkpoint(ctx, 'headquarters', 6);
        if (!onGroundInside(ctx)) await southEntrance(ctx, true);
        await groundDoor(ctx, true);
        await headquartersStairs(ctx, true);
    }
    await upstairsDoor(ctx, true);
    if (!held(ctx, item.key)) await getKey(ctx);
    checkpoint(ctx, 'distillator', 6);
    await upstairsGate(ctx, true);
    await localWalk(ctx, 2554, 3326);
    await locAction(ctx, 2554, 3327, 2064);
    await until(ctx, () => held(ctx, item.distillator), 'The crate did not yield the distillator.');
    requireState(await stage(ctx) === 7, 'The journal did not record the distillator.');
}
async function leaveHeadquarters(ctx: QuestContext) {
    if (player(ctx).level === 1) {
        await upstairsGate(ctx, false);
        await upstairsDoor(ctx, false);
        await headquartersStairs(ctx, false);
    }
    if (onGroundInside(ctx)) {
        await groundDoor(ctx, false);
        await southEntrance(ctx, false);
    }
}

async function restockForMourners(ctx: QuestContext) {
    if ((held(ctx, item.sword) || worn(ctx, item.sword)) && ctx.sdk.findInventoryItem(questFood) &&
        ctx.sdk.getInventory().length <= 26) return;
    if (inWestArdougne(ctx)) {
        await leaveHeadquarters(ctx);
        const { worldX: x, worldZ: z } = player(ctx);
        if (x >= 2542 && x <= 2545 && z >= 3330 && z <= 3333) await fence(ctx, false);
        await crossEast(ctx);
    }
    await prepareBiohazardSupplies(ctx);
    await makeBiohazardRoom(ctx, 3, true);
}

async function returnDistillator(ctx: QuestContext) {
    checkpoint(ctx, 'return-distillator', 7);
    if (inWestArdougne(ctx)) {
        await leaveHeadquarters(ctx);
        await crossEast(ctx);
    }
    const spaceNeeded = ctx.sdk.getInventory().length - 23;
    const cups = Math.min(spaceNeeded, ctx.sdk.getInventory().filter(entry => entry.id === 1980).length);
    if (cups > 0) {
        const dropped = await ctx.bot.dropItem(/^empty cup$/i, cups);
        requireState(dropped.success, dropped.message);
    }
    await makeBiohazardRoom(ctx, 5);
    await walk(ctx, 2592, 3336, 2);
    await converse(ctx, /^elena$/i);
    requireState(await stage(ctx) === 10, 'Elena did not advance the journal.');
}

const couriers = [
    { name: /^hops$/i, vial: 'sulphuric broline', id: item.broline, remit: [2931, 3219], collect: [3268, 3389] },
    { name: /^chancy$/i, vial: 'liquid honey', id: item.honey, remit: [2935, 3219], collect: [3270, 3391] },
    { name: /^devinci$/i, vial: 'ethenea', id: item.ethenea, remit: [2933, 3219], collect: [3274, 3390] },
] as const;
const samples = [item.sample, ...couriers.map(c => c.id)];

async function chemist(ctx: QuestContext) {
    await prepareBiohazardSupplies(ctx, false);
    await makeBiohazardRoom(ctx, 5 - samples.filter(id => held(ctx, id)).length);
    if (samples.some(id => !held(ctx, id))) {
        await travel(ctx, 2592, 3336, 2);
        await converse(ctx, /^elena$/i, [/^i'm afraid i've lost some of the stuff that you gave me/i]);
    }
    requireState(samples.every(id => held(ctx, id)), 'Elena did not provide all four samples.');
    checkpoint(ctx, 'chemist', 10);
    await travel(ctx, 2934, 3210, 3);
    await converse(ctx, /^chemist$/i, [
        /^it's ok, i'm elena's friend\.$/i, /^i just need some touch paper for a guy called guidor\.$/i,
    ]);
    requireState(held(ctx, item.paper) && await stage(ctx) === 12, 'The Chemist did not provide touch paper.');
}

async function eastVarrock(ctx: QuestContext) {
    const inside = () => player(ctx).worldX >= 3264 && player(ctx).worldZ >= 3360;
    if (inside()) return;
    await travel(ctx, 3259, 3405, 2);
    await localWalk(ctx, 3263, 3405);
    for (let i = 0; i < 4 && !inside(); i++) {
        const gate = (await ctx.sdk.scanNearbyLocs(5)).find(l => l.id === 2050 && l.x === 3264 && l.z === 3405);
        if (gate) await locAction(ctx, gate.x, gate.z, gate.id);
        for (let tick = 0; tick < 15 && !inside(); tick++) {
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            await ctx.sdk.waitForTicks(1);
        }
    }
    requireState(inside(), 'The east Varrock gate did not admit the player.');
}
async function guidor(ctx: QuestContext) {
    const p = player(ctx);
    if (p.worldX < 3230 || p.worldZ < 3360 || (p.worldX < 3264 && couriers.some(c => held(ctx, c.id)))) {
        checkpoint(ctx, 'courier-dropoff', 12);
        await travel(ctx, 2933, 3219, 3);
        if (!held(ctx, item.paper)) {
            await walk(ctx, 2934, 3210, 3);
            await converse(ctx, /^chemist$/i);
        }
        for (const c of couriers) {
            if (!held(ctx, c.id)) continue;
            await walk(ctx, c.remit[0], c.remit[1], 2);
            await converse(ctx, c.name, [new RegExp('^You give him the vial of ' + c.vial, 'i')]);
            requireState(!held(ctx, c.id), 'Courier did not take ' + c.vial);
        }
    }
    checkpoint(ctx, 'courier-pickup', 12);
    await eastVarrock(ctx);
    for (const c of couriers) {
        if (held(ctx, c.id)) continue;
        await walk(ctx, c.collect[0], c.collect[1], 2);
        await converse(ctx, c.name);
        requireState(held(ctx, c.id), 'Courier did not return ' + c.vial);
    }
    requireState([...samples, item.paper].every(id => held(ctx, id)), 'A required reagent is missing.');
    checkpoint(ctx, 'guidor', 12);
    await equip(ctx, item.priestTop);
    await equip(ctx, item.priestBottom);
    if (player(ctx).worldX < 3283 || Math.abs(player(ctx).worldZ - 3382) > 2) {
        await walk(ctx, 3282, 3382, 0);
        for (let i = 0; i < 4 && player(ctx).worldX < 3283; i++) {
            const door = (await ctx.sdk.scanNearbyLocs(5)).find(l => l.id === 2032 && l.x === 3282 && l.z === 3382);
            if (door) await locAction(ctx, door.x, door.z, door.id);
            await ctx.sdk.waitForTicks(5);
        }
        requireState(player(ctx).worldX >= 3283, 'Guidor’s bedroom door did not admit the priest.');
    }
    await converse(ctx, /^guidor$/i, [
        /^i've come to ask your assistance in stopping a plague\.$/i,
        /^i've been sent by your old pupil elena\.$/i,
        /^so what does that mean exactly\?$/i,
    ]);
    requireState(await stage(ctx) === 14, 'Guidor did not finish analyzing the sample.');
}
async function finish(ctx: QuestContext, start: number, startPoints: number) {
    if (start <= 14) {
        checkpoint(ctx, 'report-elena', 14);
        await travel(ctx, 2592, 3336, 2);
        await converse(ctx, /^elena$/i);
        requireState(await stage(ctx) === 15, 'Elena did not send the player to King Lathas.');
    }
    checkpoint(ctx, 'king-lathas', 15);
    if (player(ctx).level === 0) {
        await travel(ctx, 2570, 3295, 3);
        await changeFloor(ctx, 'up', 2571, 3295, 3);
    }
    await walk(ctx, 2578, 3293, 2);
    await converse(ctx, /^king lathas$/i, [/^i don't understand\.\.\.$/i]);
    await until(ctx, () => readQuest(ctx, journal) === 'complete' && (ctx.sdk.getState()?.questPoints ?? 0) >= startPoints + 3,
        'The completed journal and three quest points were not both observed.');
}

export async function biohazard(ctx: QuestContext) {
    await waitForQuestJournal(ctx, plagueCityJournal, 'available', 12_000);
    requireState(readQuest(ctx, plagueCityJournal) === 'complete', 'Biohazard requires Plague City.');
    const begin = await stage(ctx);
    const points = ctx.sdk.getState()?.questPoints;
    requireState(points !== undefined, 'Quest point count is unavailable.');
    checkpoint(ctx, 'entry', begin);
    if (begin <= 4) {
        await prepareBiohazardSupplies(ctx);
        await makeBiohazardRoom(ctx, 3, true);
        if (begin === 0) {
            checkpoint(ctx, 'start', 0);
            await travel(ctx, 2592, 3336, 2);
            await converse(ctx, /^elena$/i, [/^i.ll try to retrieve it for you\.$/i]);
            requireState(await stage(ctx) === 1, 'Elena did not start Biohazard.');
        }
        await enterWestArdougne(ctx, Math.max(begin, 1));
    } else if (begin <= 6 || (begin === 7 && !held(ctx, item.distillator))) {
        await restockForMourners(ctx);
        if (!inWestArdougne(ctx)) await crossWest(ctx, begin);
    }
    if (begin <= 5) await poisonStew(ctx);
    if (begin <= 6 || (begin === 7 && !held(ctx, item.distillator))) await getDistillator(ctx);
    if (begin <= 7) await returnDistillator(ctx);
    if (begin <= 10) await chemist(ctx);
    if (begin <= 12) {
        requireState(biohazardRobesReady(ctx), 'The priest top and robe are needed before delivering the samples to Guidor.');
        await guidor(ctx);
    }
    await finish(ctx, begin, points);
    requireState((await ctx.bot.closeInterface()).success, 'Could not close the Biohazard reward window.');
    await continueDialog(ctx);
    checkpoint(ctx, 'complete', 16);
}

export const runFleetTask = defineToolkitQuest('Biohazard', journal, biohazard, null);

if (import.meta.main) await runFleetTask();

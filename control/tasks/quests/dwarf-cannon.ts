import { auditEvent, auditFeedback, auditFrame } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState, QuestProgress } from '../../../sdk/types';
import { bankLocations } from '../../bank-locations';
import { resolveItemSupply } from '../supply-sources';
import { questFood } from './quest-combat';
import {
    changeFloor, journalText, prepareQuestStep, questLog, questPhase, travel, waitForQuestJournal,
    type QuestContext,
} from './shared';
import { toolkitLoc } from './toolkit-quest';

const quest = 'Dwarf Cannon';
export const dwarfCannonJournal = 7356;

const commander = { id: 208, name: 'Dwarf Commander', x: 2571, z: 3463 };
const engineer = { id: 209, name: 'Nulodion', x: 3014, z: 3453 };
const child = { id: 207, name: 'Dwarf youngster' };
const railing = 14;
const remains = 0;
const toolkit = 1;
const notes = 3;
const mould = 4;
// Allow for the 100-tick respawn, a polling interval, and the pickup.
const remainsWaitTicks = 120;
const maxRemainsWaitTicks = 3 * remainsWaitTicks;
const railings = [
    { id: 20, x: 2572, z: 3460 }, { id: 19, x: 2564, z: 3460 }, { id: 18, x: 2559, z: 3462 },
    { id: 17, x: 2557, z: 3464 }, { id: 16, x: 2558, z: 3472 }, { id: 15, x: 2556, z: 3475 },
];
const cannonParts = ['Pipe', 'Barrel', 'Axle', 'Shaft'];
const eastMountainFoot = { x: 2880, z: 3429 };
const westMountainFoot = { x: 2823, z: 3437 };
const questItems = /^(?:railing|dwarf remains|tool kit|nulodion's notes\.|ammo mould)$/i;
const food = new RegExp(`${questFood.source}|^(?:shrimps|anchovies|sardine|herring|pike|mackerel|cod)$`, 'i');
const options = {
    start: /^Yeah, I.d love to help\.$/i,
    railing: /^Try to replace the railing\.$/i,
    leaveRailing: /^Leave it be\.$/i,
    repair: /^Ok, I.ll see what I can do\.$/i,
    ammo: /^Ok then, just for you!$/i,
};
type Target = { id: number; x: number; z: number };
type QuestState = BotWorldState & { player: NonNullable<BotWorldState['player']> };

export function dwarfCannonStage(status: QuestProgress | undefined, text = '') {
    if (status === 'complete') return 'complete';
    if (status === 'not-started') return 'start';
    if (/fix the broken railings/i.test(text)) return 'railings';
    if (/I should report back to the Commander/i.test(text)) return 'report-railings';
    if (/check up on his guards|I should take them back to/i.test(text)) return 'watchtower';
    if (/sent me to find the Goblin base/i.test(text)) return 'enter-cave';
    if (/Next I need to find the Dwarf child/i.test(text)) return 'rescue';
    if (/I have rescued the dwarf child/i.test(text)) return 'report-rescue';
    if (/asked me to fix the multicannon/i.test(text)) return 'repair-cannon';
    if (/I've fixed the broken multicannon/i.test(text)) return 'report-repair';
    if (/asked me to find Nulodion/i.test(text)) return 'get-ammo-notes';
    if (/He gave me an ammo mould and notes/i.test(text)) return 'deliver-ammo-notes';
    throw new Error('Could not identify the Dwarf Cannon stage from its quest journal.');
}

function count(state: BotWorldState, id: number) {
    return state.inventory.reduce((sum, item) => item.id === id ? sum + item.count : sum, 0);
}

function playerState({ sdk }: QuestContext, life?: number): QuestState {
    const state = sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead || (life !== undefined && state.player.lifeId !== life)) {
        throw new Error('Player state changed during Dwarf Cannon.');
    }
    return { ...state, player: state.player };
}

function inCave(state: BotWorldState) {
    const p = state.player;
    return !!p && p.level === 0 && p.worldX >= 2560 && p.worldX < 2624 && p.worldZ >= 9792 && p.worldZ < 9856;
}

async function observe({ sdk }: QuestContext, predicate: (state: BotWorldState) => boolean, timeout = 6500) {
    try {
        return await sdk.waitForCondition(predicate, timeout, { expectedTimeout: true });
    } catch (error) {
        if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        return null;
    }
}

function messageCursor(state: BotWorldState) {
    return Math.max(0, ...state.gameMessages.map(message => message.observationId ?? message.tick));
}

function recentMessage(state: BotWorldState, cursor: number, pattern: RegExp) {
    return state.gameMessages.findLast(message => message.type === 0 &&
        (message.observationId ?? message.tick) > cursor && pattern.test(message.text))?.text;
}

async function conversation(ctx: QuestContext, choices: readonly RegExp[] = [], gapTimeout = 1000) {
    const { sdk } = ctx;
    let unchanged = 0;
    for (let page = 0; page < 40; page++) {
        const dialog = sdk.getDialog();
        if (!dialog?.isOpen) {
            if (!await observe(ctx, state => state.dialog.isOpen, gapTimeout)) return;
            continue;
        }
        const offered = dialog.options.map(option => option.text);
        const choice = [/^Click here to continue$/i, ...choices].find(pattern => offered.some(text => pattern.test(text)));
        if (!choice && offered.length) throw new Error(`Unexpected Dwarf Cannon dialogue: ${offered.join(' | ')}`);
        const clicked = choice ? await sdk.clickDialogByText(choice) : await sdk.sendClickDialog(0);
        if (!clicked.success && clicked.reason !== 'stale_dialog' && clicked.reason !== 'no_dialog') {
            throw new Error(clicked.message);
        }
        await sdk.waitForTicks(2);
        const next = sdk.getDialog();
        const same = next?.isOpen && next.pageId === dialog.pageId && next.text === dialog.text;
        unchanged = same ? unchanged + 1 : 0;
        if (unchanged >= 4) throw new Error('Dwarf Cannon dialogue stopped advancing.');
    }
    throw new Error('Dwarf Cannon dialogue exceeded 40 pages.');
}

async function talkTo(ctx: QuestContext, npc: { id: number; name: string }, choices: readonly RegExp[] = []) {
    const appearance = await observe(ctx, state => state.nearbyNpcs.some(target => target.id === npc.id));
    const target = appearance?.nearbyNpcs.find(entry => entry.id === npc.id);
    if (!target) throw new Error(`Could not find ${npc.name}.`);
    const result = await ctx.bot.talkTo(target);
    if (!result.success && !ctx.sdk.getDialog()?.isOpen) throw new Error(result.message);
    await conversation(ctx, choices, 4500);
}

function atWatchtower({ player }: QuestState) {
    return Math.max(Math.abs(player.worldX - 2570), Math.abs(player.worldZ - 3442)) <= 8;
}

async function towerFloor(ctx: QuestContext, destination: number) {
    if (!atWatchtower(playerState(ctx)) && destination === 0) return;
    for (let step = 0; step < 2; step++) {
        const { level } = playerState(ctx).player;
        if (level === destination) return;
        const up = level < destination;
        const z = up ? (level === 0 ? 3441 : 3443) : (level === 2 ? 3443 : 3441);
        await changeFloor(ctx, up ? 'up' : 'down', 2570, z, 0);
    }
    if (playerState(ctx).player.level !== destination) throw new Error('Could not reach the watchtower floor.');
}

async function interactAt(ctx: QuestContext, target: Target, option: string, life?: number) {
    await ctx.bot.dismissBlockingUI();
    const loc = await toolkitLoc(ctx, target.x, target.z, [target.id]);
    const op = loc.optionsWithIndex.find(entry => entry.text.toLowerCase() === option.toLowerCase());
    if (!op) throw new Error(`${loc.name} (${loc.id}) does not offer ${option}.`);
    const before = playerState(ctx, life);
    const action = await ctx.sdk.sendInteractLoc(loc.x, loc.z, loc.id, op.opIndex);
    return { action, before };
}

async function crossCave(ctx: QuestContext, entering: boolean) {
    if (inCave(playerState(ctx)) === entering) return;
    const target = entering ? { id: 2, x: 2622, z: 3392 } : { id: 13, x: 2621, z: 9796 };
    if (entering) await travel(ctx, 2623, 3391, 1);
    else await travel(ctx, 2620, 9797, 1);
    const { action } = await interactAt(ctx, target, entering ? 'Enter' : 'Climb-over');
    const arrived = await observe(ctx, state => {
        const p = state.player;
        return !!p && state.inGame && !p.isDead && p.level === 0 &&
            (entering ? inCave(state) : Math.max(Math.abs(p.worldX - 2623), Math.abs(p.worldZ - 3391)) <= 1);
    }, 11_000);
    if (!arrived) throw new Error(`Cave ${entering ? 'entrance' : 'exit'} did not land: ${action.message}`);
    auditEvent('milestone', entering ? 'dwarf-cannon-entered-cave' : 'dwarf-cannon-left-cave', { after: auditFrame(arrived) });
}

async function surface(ctx: QuestContext) {
    if (inCave(playerState(ctx))) await crossCave(ctx, false);
    else await towerFloor(ctx, 0);
}

async function stockMountainFood(ctx: QuestContext, eastbound: boolean) {
    const { bot, sdk } = ctx;
    const freeSlots = () => 28 - sdk.getInventory().length - (eastbound ? 2 : 6);
    const carried = () => sdk.countInventoryItems(food);
    const reserve = playerState(ctx).player.maxHp <= 12 ? 6 : 3;
    if (freeSlots() < 1 || carried() >= reserve) return;
    // The nearest banks to the two approaches are in Catherby and west Falador.
    const bank: readonly [number, number] = eastbound ? [2809, 3441] : [2946, 3368];
    await travel(ctx, ...bank);
    const opened = await bot.openBank();
    if (!opened.success) {
        auditEvent('setback', 'dwarf-cannon-mountain-bank', { message: opened.message, after: auditFrame(sdk.getState()) });
        return;
    }
    try {
        await resolveItemSupply(ctx, {
            name: 'Dwarf Cannon mountain food',
            target: Math.min(10, carried() + freeSlots()), count: carried,
            sources: sdk.getBankItems().filter(item => food.test(item.name)).map(supply => ({
                id: `bank-${supply.id}`,
                async acquire(missing) {
                    const amount = Math.min(missing, supply.count, freeSlots());
                    if (amount <= 0) return;
                    const before = count(playerState(ctx), supply.id);
                    const withdrawn = await bot.withdrawItem(supply, amount);
                    const after = playerState(ctx);
                    const confirmed = count(after, supply.id) > before;
                    auditEvent(confirmed ? 'milestone' : 'setback', 'dwarf-cannon-mountain-bank', {
                        itemId: supply.id, before, afterCount: count(after, supply.id), message: withdrawn.message, after: auditFrame(after),
                    });
                },
            })),
        });
    } finally {
        await bot.closeBank();
    }
}

async function travelToDwarf(ctx: QuestContext, npc: typeof commander) {
    const { bot, sdk } = ctx;
    const { player } = playerState(ctx);
    const eastbound = npc.id === engineer.id;
    const needsCrossing = eastbound ? player.worldX < eastMountainFoot.x : player.worldX > westMountainFoot.x;
    if (player.maxHp <= 30 && needsCrossing && player.worldZ < 4000) {
        const start = eastbound ? westMountainFoot : eastMountainFoot;
        const end = eastbound ? eastMountainFoot : westMountainFoot;
        const onMountain = player.level === 0 && player.worldX > westMountainFoot.x &&
            player.worldX < eastMountainFoot.x && player.worldZ >= 3420 && player.worldZ <= 3520;
        if (!onMountain) {
            if (player.level === 0) await stockMountainFood(ctx, eastbound);
            await travel(ctx, start.x, start.z, 0);
        }
        const origin = playerState(ctx, player.lifeId).player;
        const planned = await sdk.sendFindPath(end.x, end.z);
        if (!planned.reachedDestination) throw new Error(planned.error ?? 'Could not plan the White Wolf Mountain crossing.');
        const route = planned.waypoints;
        const last = route.at(-1);
        auditEvent('milestone', 'dwarf-cannon-mountain-route', {
            start: { x: origin.worldX, z: origin.worldZ, hp: origin.hp }, end, waypoints: route.length,
        });
        let from = { x: origin.worldX, z: origin.worldZ };
        let distance = 0;
        for (const next of route) {
            distance += Math.max(Math.abs(next.x - from.x), Math.abs(next.z - from.z));
            from = next;
            if (distance < 5 && next !== last) continue;
            const current = playerState(ctx, player.lifeId).player;
            const carriedFood = sdk.findInventoryItem(food);
            if (carriedFood && current.hp <= current.maxHp * 0.8) {
                const eaten = await bot.eatFood(carriedFood);
                playerState(ctx, player.lifeId);
                if (!eaten.success) auditEvent('setback', 'dwarf-cannon-mountain-food', { message: eaten.message, after: auditFrame(sdk.getState()) });
            }
            await travel(ctx, next.x, next.z, 0);
            distance = 0;
        }
        playerState(ctx, player.lifeId);
    }
    await travel(ctx, npc.x, npc.z, eastbound ? 0 : 2);
}

async function visit(ctx: QuestContext, npc: typeof commander, choices: readonly RegExp[] = []) {
    await surface(ctx);
    await travelToDwarf(ctx, npc);
    await talkTo(ctx, npc, choices);
}

async function makeRoom(ctx: QuestContext, slots: number) {
    const inventory = ctx.sdk.getInventory();
    const needed = slots - (28 - inventory.length);
    if (needed <= 0) return;
    await surface(ctx);
    const bank = playerState(ctx).player.worldX >= eastMountainFoot.x ? bankLocations.falador : bankLocations.seers;
    const canKeepFood = inventory.filter(item => !questItems.test(item.name) && !food.test(item.name)).length >= needed;
    const keep = canKeepFood ? new RegExp(`${questItems.source}|${food.source}`, 'i') : questItems;
    await prepareQuestStep(ctx, { slots, keep, bank: [bank.x, bank.z] });
}

async function safeToRepair(ctx: QuestContext, life: number) {
    const { sdk, bot } = ctx;
    const { player } = playerState(ctx, life);
    const damage = Math.min(3, Math.floor(player.maxHp / 10));
    const carriedFood = sdk.findInventoryItem(food);
    if (carriedFood && player.hp <= Math.max(damage + 1, player.maxHp * 0.45)) {
        const eaten = await bot.eatFood(carriedFood);
        if (!eaten.success) auditEvent('setback', 'dwarf-cannon-eating', { message: eaten.message, after: auditFrame(sdk.getState()) });
    }
    if (playerState(ctx, life).player.hp > damage) return;
    auditEvent('setback', 'dwarf-cannon-low-health', { damage, before: auditFrame(sdk.getState()) });
    const recovered = await observe(ctx, state => !!state.player &&
        (state.player.lifeId !== life || state.player.isDead || state.player.hp > damage), 90_000);
    if (!recovered) throw new Error('Could not regain enough health to safely repair the railing.');
    playerState(ctx, life);
}

async function fixRailings(ctx: QuestContext, life: number) {
    await surface(ctx);
    for (const target of railings) {
        let fixed = false;
        for (let attempt = 0; attempt < 36 && !fixed; attempt++) {
            await travel(ctx, target.x, target.z, 2);
            if (count(playerState(ctx, life), railing) > 0) await safeToRepair(ctx, life);
            const { action, before } = await interactAt(ctx, target, 'Inspect', life);
            const cursor = messageCursor(before);
            const inspected = await observe(ctx, state => state.dialog.isOpen ||
                !!recentMessage(state, cursor, /You have already fixed this railing\./i));
            if (recentMessage(inspected ?? playerState(ctx, life), cursor, /You have already fixed this railing\./i)) {
                fixed = true;
                continue;
            }
            if (!inspected?.dialog.isOpen) throw new Error(`Could not inspect railing ${target.id}: ${action.message}`);
            const held = count(playerState(ctx, life), railing);
            if (held === 0) {
                await conversation(ctx, [options.leaveRailing]);
                await makeRoom(ctx, 1);
                await visit(ctx, commander);
                if (count(playerState(ctx, life), railing) === 0) throw new Error('The commander did not give a replacement railing.');
                continue;
            }
            const hpBefore = before.player.hp;
            const repairCursor = messageCursor(playerState(ctx, life));
            await conversation(ctx, [options.railing]);
            const repaired = await observe(ctx, state => count(state, railing) < held ||
                !!recentMessage(state, repairCursor, /but fail and cut yourself trying\./i));
            const after = playerState(ctx, life);
            fixed = !!repaired && count(after, railing) < held;
            auditEvent(fixed ? 'milestone' : 'setback', 'dwarf-cannon-railing-repair', {
                ...target, attempt: attempt + 1, beforeCount: held, afterCount: count(after, railing), hpBefore,
                after: auditFrame(after), feedback: auditFeedback(after, before.tick),
            });
            if (!repaired) throw new Error(`Repair of railing ${target.id} did not confirm its outcome.`);
        }
        if (!fixed) throw new Error(`Railing ${target.id} did not repair within 36 attempts.`);
    }
}

export async function collectRemains(ctx: QuestContext, life: number) {
    if (count(playerState(ctx), remains) > 0) return;
    await makeRoom(ctx, 1);
    const position = playerState(ctx, life);
    if (position.player.level === 0 || !atWatchtower(position)) await travel(ctx, 2570, 3440, 1);
    await towerFloor(ctx, 2);
    const start = playerState(ctx, life).tick;
    const limit = start + maxRemainsWaitTicks;
    let deadline = start + remainsWaitTicks;
    while (playerState(ctx, life).tick < deadline) {
        const pile = (await ctx.sdk.scanGroundItems(10)).find(item => item.id === remains && item.x === 2567 && item.z === 3444);
        if (pile) {
            const picked = await ctx.bot.pickupItem(pile);
            const after = playerState(ctx, life);
            auditEvent(count(after, remains) > 0 ? 'milestone' : 'setback', 'dwarf-cannon-watchtower-pickup', {
                itemId: remains, message: picked.message, after: auditFrame(after),
            });
            if (count(after, remains) > 0) return;
            if (picked.reason === 'taken_by_other') {
                deadline = Math.min(limit, after.tick + remainsWaitTicks);
                auditEvent('milestone', 'dwarf-cannon-watchtower-wait-renewed', {
                    tick: after.tick, deadline, remainingTicks: deadline - after.tick,
                });
            }
        }
        await ctx.sdk.waitForTicks(5);
    }
    throw new Error('Dwarf remains did not become available in the watchtower.');
}

async function rescue(ctx: QuestContext) {
    await crossCave(ctx, true);
    await travel(ctx, 2570, 9849, 1);
    if (ctx.sdk.getState()?.nearbyNpcs.some(npc => npc.id === child.id)) {
        await talkTo(ctx, child);
        return;
    }
    const { action } = await interactAt(ctx, { id: 1, x: 2571, z: 9850 }, 'Search');
    const found = await observe(ctx, state => state.dialog.isOpen || state.nearbyNpcs.some(npc => npc.id === child.id));
    if (!found) throw new Error(`Could not find the dwarf child: ${action.message}`);
    if (found.dialog.isOpen || (await observe(ctx, state => state.dialog.isOpen, 2000))) await conversation(ctx);
    else await talkTo(ctx, child);
}

export async function fixCannon(ctx: QuestContext, life: number) {
    if (!count(playerState(ctx), toolkit)) {
        await makeRoom(ctx, 1);
        await visit(ctx, commander);
        if (!count(playerState(ctx, life), toolkit)) throw new Error('The commander did not give the repair toolkit.');
    }
    await surface(ctx);
    await travel(ctx, 2576, 3462, 0);
    const target = { id: 5, x: 2577, z: 3461 };
    const checked = new Set<string>();
    let unconfirmedInspections = 0;
    for (let attempt = 0; attempt < 80; attempt++) {
        const { action, before } = await interactAt(ctx, target, 'Inspect', life);
        const cursor = messageCursor(before);
        const rejectionCount = before.opFeedback?.opRejectedCount;
        const rejected = (state: BotWorldState) => rejectionCount !== undefined &&
            (state.opFeedback?.opRejectedCount ?? rejectionCount) > rejectionCount;
        const problemNotFound = (state: BotWorldState) => recentMessage(state, cursor, /can.t quite find the problem/i);
        const inspected = await observe(ctx, state => state.dialog.isOpen ||
            !!problemNotFound(state) || rejected(state));
        const dialog = inspected?.dialog;
        if (!dialog?.isOpen) {
            const after = playerState(ctx, life);
            const outcome = problemNotFound(after) ? 'problem-not-found' : rejected(after) ? 'rejected' : 'timeout';
            auditEvent('setback', 'dwarf-cannon-inspect', {
                attempt: attempt + 1, outcome, message: action.message, after: auditFrame(after),
                feedback: auditFeedback(after, before.tick),
            });
            unconfirmedInspections = outcome === 'problem-not-found' ? 0 : unconfirmedInspections + 1;
            if (unconfirmedInspections >= 3) throw new Error(`Could not inspect the broken multicannon: ${action.message}`);
            await ctx.sdk.waitForTicks(outcome === 'rejected' ? 1 : 2);
            continue;
        }
        unconfirmedInspections = 0;
        const part = cannonParts.find(name => !checked.has(name) && dialog.options.some(option => option.text === name));
        if (!part) {
            if (dialog.options.some(option => cannonParts.includes(option.text))) {
                throw new Error('The cannon still offers repairs after all four parts were confirmed.');
            }
            const working = /Cannon seems to be in working order/i.test(dialog.text ?? '');
            await conversation(ctx);
            if (working || checked.size === cannonParts.length) return;
            continue;
        }
        const repair = /After some tinkering you manage to fix it\.|You.ve already fixed this part of the cannon\.|It.s too hard you fail to fix it\./i;
        await conversation(ctx, [new RegExp(`^${part}$`, 'i')]);
        const repaired = await observe(ctx, state => !!recentMessage(state, cursor, repair));
        const after = playerState(ctx, life);
        const feedback = recentMessage(after, cursor, repair);
        if (!repaired || !feedback) throw new Error(`Repair of the cannon's ${part.toLowerCase()} did not confirm its outcome.`);
        const fixed = !/too hard/i.test(feedback);
        if (fixed) checked.add(part);
        auditEvent(fixed ? 'milestone' : 'setback', 'dwarf-cannon-part-repair', {
            part, attempt: attempt + 1, feedback, after: auditFrame(after),
        });
        await ctx.sdk.waitForTicks(fixed ? 3 : 2);
    }
    throw new Error('The multicannon did not reach working order within 80 inspections.');
}

export async function dwarfCannon(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    let previous: ReturnType<typeof dwarfCannonStage> | undefined;
    let attempts = 0;
    let deaths = 0;
    let failure: unknown;
    questPhase('quest-journal-preflight', 'Checking the Dwarf Cannon quest journal');
    await sdk.waitForReady();
    await waitForQuestJournal(ctx, dwarfCannonJournal, 'available', 12_000);
    for (;;) {
        const tick = sdk.getState()?.tick;
        const fresh = await observe(ctx, state => state.tick !== tick && state.inGame && !!state.player &&
            !state.player.isDead && !!state.questJournal?.[dwarfCannonJournal], 65_000);
        if (!fresh) throw new Error('No fresh, living player state with a quest journal available to resume Dwarf Cannon.');
        const status = fresh.questJournal?.[dwarfCannonJournal];
        const text = status === 'in-progress' ? await journalText(ctx, dwarfCannonJournal, /^Dwarf Cannon$/i) : '';
        const stage = dwarfCannonStage(status, text);
        if (stage === 'complete') {
            questLog(previous ? 'quest-complete' : 'quest-already-complete', { quest, evidence: 'journal' });
            if (previous) {
                await bot.closeInterface();
                await bot.dismissBlockingUI();
            }
            return;
        }
        if (stage !== previous) {
            attempts = 0;
            deaths = 0;
            failure = undefined;
            previous = stage;
        }
        if (++attempts > 3) {
            throw new Error(`Dwarf Cannon stage ${stage} did not advance: ${failure instanceof Error ? failure.message : 'journal unchanged'}`);
        }
        const before = playerState(ctx);
        const life = before.player.lifeId;
        questPhase(`dwarf-cannon-${stage}`, { attempt: attempts, before: auditFrame(before) },
            `Dwarf Cannon — ${stage.replaceAll('-', ' ')}`);
        try {
            await bot.closeInterface();
            switch (stage) {
                case 'start':
                    await makeRoom(ctx, 6);
                    await visit(ctx, commander, [options.start]);
                    break;
                case 'railings': await fixRailings(ctx, life); break;
                case 'report-railings': await visit(ctx, commander); break;
                case 'watchtower':
                    await collectRemains(ctx, life);
                    await visit(ctx, commander);
                    break;
                case 'enter-cave':
                    if (inCave(playerState(ctx))) await crossCave(ctx, false);
                    await crossCave(ctx, true);
                    break;
                case 'rescue': await rescue(ctx); break;
                case 'report-rescue':
                    await makeRoom(ctx, 1);
                    await visit(ctx, commander, [options.repair]);
                    break;
                case 'repair-cannon': await fixCannon(ctx, life); break;
                case 'report-repair': await visit(ctx, commander, [options.ammo]); break;
                case 'get-ammo-notes':
                    await makeRoom(ctx, 2);
                    await visit(ctx, engineer);
                    break;
                case 'deliver-ammo-notes': {
                    const state = playerState(ctx);
                    const missing = Number(!count(state, notes)) + Number(!count(state, mould));
                    if (missing) {
                        await makeRoom(ctx, missing);
                        await visit(ctx, engineer);
                    } else {
                        await visit(ctx, commander);
                        await waitForQuestJournal(ctx, dwarfCannonJournal, 'complete', 12_000);
                    }
                    const after = playerState(ctx, life);
                    if (Number(!count(after, notes)) + Number(!count(after, mould)) < missing) attempts = 0;
                    break;
                }
            }
            playerState(ctx, life);
        } catch (error) {
            failure = error;
            const after = sdk.getState();
            auditEvent('setback', 'dwarf-cannon-stage-retry', {
                stage, attempt: attempts, message: error instanceof Error ? error.message : String(error),
                after: auditFrame(after), feedback: auditFeedback(after, before.tick),
            });
            if (after?.player && (after.player.isDead || after.player.lifeId !== life) && ++deaths >= 2) {
                throw new Error(`Dwarf Cannon paused after two deaths during ${stage}. Restock food before resuming from the quest journal.`, { cause: error });
            }
        }
    }
}

if (import.meta.main) {
    const result = await runScript(dwarfCannon, { printState: false, timeout: 2_700_000, onDisconnect: 'wait' });
    if (!result.success) {
        questLog('quest-failed', { quest, error: result.error?.message });
        process.exitCode = 1;
    }
}

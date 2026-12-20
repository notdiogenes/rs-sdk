import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { BotWorldState } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { resolveItemSupply } from '../../supply-sources';
import { continueDialog, journalText, makeQuestBankSpace, openNearestQuestBank, questPhase, travel,
    type QuestContext } from '../shared';
import { freshHeroesState } from './state';

const feather = 1583, slime = 1581, oil = 1582, rod = 1585, raw = 2148, cooked = 2149;
const priority = [cooked, raw, rod, oil, slime] as const;
const clue = 2778, wolfbane = 2952;
const keep = new Set([995, 2309, 1577, 1579, 1580, ...priority, feather, 1584, 1586, 1588, 1590, 1591,
    97, 205, 255, 227, 229, 307, 313, 1540, 1165, 1125, 1077, 556, 557, 558, 563, clue, wolfbane]);
type State = Awaited<ReturnType<typeof freshHeroesState>>;
const held = (s: State, id: number) => countItems(s.inventory, id) + countItems(s.equipment, id);
const frame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) });
const busy = (s: State) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1;

function monitor(ctx: QuestContext, entry: State) {
    const feathers = countItems(entry.inventory, feather);
    return async () => {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== entry.player.lifeId || s.questPoints !== entry.questPoints ||
            s.questJournal?.[7363] !== 'in-progress') throw new Error('Player or quest changed during the eel route.');
        if (countItems(s.inventory, feather) < feathers) throw new Error('Lost fire feather during the eel route.');
        return s;
    };
}

async function closeBank({ bot, sdk }: QuestContext, life: number) {
    throwIfExecutionAborted();
    if (sdk.getState()?.player?.lifeId !== life || !sdk.isBankOpen()) return;
    const result = await bot.closeBank();
    if (sdk.isBankOpen()) throw new Error(result.message);
}

// Compare alternatives by progress, not container. The first held item wins only when no
// higher-priority item exists in the bank. An empty list just reserves backpack space.
export async function resolveEelBank(ctx: QuestContext, ids: readonly number[], slots = 0): Promise<number | undefined> {
    const { bot, sdk } = ctx;
    const current = monitor(ctx, await freshHeroesState(ctx));
    const entry = await current();
    const first = ids[0];
    if ((!first || held(entry, first)) && 28 - entry.inventory.length >= slots && !sdk.isBankOpen()) return first;

    await openNearestQuestBank(ctx);
    try {
        const s = await current();
        const stock = () => sdk.getBankItems().filter(i => ids.includes(i.id));
        const id = ids.find(i => held(s, i) || stock().some(row => row.id === i && row.count > 0));
        const taking = id !== undefined && !held(s, id);
        auditEvent('check', 'heroes-eel-bank', { ids, id, stock: stock(), slots, taking, ...frame(s) });
        await makeQuestBankSpace(ctx, slots + Number(taking), undefined, i =>
            keep.has(i.id) || ids.includes(i.id) || !!mealCount([i]) && mealCount(sdk.getInventory()) - i.count < 8);
        const before = await current();
        if (!id || held(before, id)) return id;
        const source = await resolveItemSupply(ctx, {
            name: 'Heroes’ eel supplies', itemId: id, count: () => countItems(sdk.getInventory(), id),
            sources: [{ id: 'bank', async acquire() {
                for (let attempt = 1; attempt <= 2; attempt++) {
                    const start = await current();
                    if (countItems(start.inventory, id)) return;
                    const item = stock().find(row => row.id === id);
                    if (!item || !sdk.isBankOpen()) throw new Error('Missing banked eel supply ' + id);
                    const bankBefore = item.count;
                    const result = await bot.withdrawItem(item, 1, { asNote: false });
                    let after = await current();
                    const balance = () => stock().find(row => row.id === id)?.count ?? 0;
                    if (!countItems(after.inventory, id) || balance() !== bankBefore - 1) {
                        await sdk.waitForTicks(2);
                        after = await current();
                    }
                    const acquired = countItems(after.inventory, id);
                    const bankAfter = balance();
                    const confirmed = sdk.isBankOpen() && acquired === 1 && bankBefore - bankAfter === 1;
                    auditEvent(confirmed ? 'check' : 'setback', 'heroes-eel-withdraw', {
                        id, attempt, bankBefore, bankAfter, acquired, confirmed, message: result.message, ...frame(after) });
                    if (confirmed) return;
                    if (!sdk.isBankOpen() || acquired || bankAfter !== bankBefore) break;
                }
                throw new Error('Unconfirmed bank withdrawal for eel supply ' + id);
            } }],
        });
        if (source.shortage || !held(await current(), id)) throw new Error('Missing eel supply ' + id);
        return id;
    } finally {
        await closeBank(ctx, entry.player.lifeId);
    }
}

export function heroesGangRoute(page: string): 'phoenix' | 'black-arm' | 'gang' {
    if (/I worked with the Phoenix Gang|I spoke to Straven/i.test(page)) return 'phoenix';
    if (/Katrine \(the leader of the Black Arm Gang|I spoke to Katrine/i.test(page)) return 'black-arm';
    return 'gang';
}

export function canUseCanifisOil(s: BotWorldState) {
    return s.player?.level === 0 && s.questJournal?.[8115] === 'complete' &&
        s.player.hp > s.player.maxHp * 0.7 && s.inventory.length < 28 &&
        s.equipment.some(i => i.id === wolfbane && i.slot === 3) &&
        s.nearbyNpcs.some(n => n.id >= 1024 && n.id <= 1029 && n.reachable === true &&
            n.optionsWithIndex.some(o => o.opIndex === 2 && /^attack$/i.test(o.text)));
}

async function approachCanifis(ctx: QuestContext, current: () => Promise<State>) {
    const s = await current();
    if (s.questJournal?.[8115] !== 'complete' || s.player.hp <= s.player.maxHp * 0.7) {
        auditEvent('decision', 'heroes-eel-no-route', { herblore: s.skills.find(i => i.name === 'Herblore')?.level,
            priestPeril: s.questJournal?.[8115], ...frame(s) });
        throw new Error('Need Herblore 25 or safe access to Canifis with Wolfbane.');
    }
    if (canUseCanifisOil(s)) return;
    questPhase('heroes-eel-canifis', 'Checking Wolfbane and the Canifis oil route');
    if (!await resolveEelBank(ctx, [wolfbane], 1)) {
        // Drezel returns a missing Wolfbane only after Priest in Peril.
        await travel(ctx, 3440, 9895, 3);
        const before = await current();
        const drezel = before.nearbyNpcs.find(n => n.id === 1049 && n.reachable !== false &&
            n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)));
        if (!drezel || held(before, wolfbane) || before.inventory.length >= 28)
            throw new Error('Missing eligible Wolfbane reissue from Drezel.');
        const talk = await ctx.bot.talkTo(drezel);
        if (!talk.success && !(await current()).dialog.isOpen) throw new Error(talk.message);
        await continueDialog(ctx);
        const received = await current();
        if (countItems(received.inventory, wolfbane) !== 1) throw new Error('Drezel did not replace Wolfbane.');
        auditEvent('milestone', 'heroes-eel-wolfbane', { npcId: 1049, index: drezel.index,
            itemId: wolfbane, acquired: 1, ...frame(received) });
    }
    const dagger = (await current()).inventory.find(i => i.id === wolfbane);
    if (dagger) await ctx.bot.equipItem(dagger);
    if (!(await current()).equipment.some(i => i.id === wolfbane && i.slot === 3))
        throw new Error('Wolfbane is not equipped.');
    await travel(ctx, 3497, 3497, 4);
    if (!canUseCanifisOil(await current())) throw new Error('No eligible Canifis oil target.');
}

async function bankClue(ctx: QuestContext, current: () => Promise<State>) {
    const { sdk, bot } = ctx;
    const s = await current();
    if (!countItems(s.inventory, clue)) return;
    await openNearestQuestBank(ctx);
    try {
        const before = await current();
        const item = before.inventory.find(i => i.id === clue);
        if (!item) throw new Error('Missing clue before Gerrant.');
        const banked = () => sdk.getBankItems().find(i => i.id === clue)?.count ?? 0;
        const bankBefore = banked(), amount = countItems(before.inventory, clue);
        await bot.depositItem(item, -1);
        const after = await current();
        if (!sdk.isBankOpen() || countItems(after.inventory, clue) || banked() !== bankBefore + amount)
            throw new Error('Could not preserve the competing Gerrant clue.');
        auditEvent('check', 'heroes-eel-clue', { itemId: clue, count: amount, bankBefore,
            bankAfter: banked(), ...frame(after) });
    } finally {
        await closeBank(ctx, s.player.lifeId);
    }
}

async function askGerrant(ctx: QuestContext, current: () => Promise<State>, source: 'gerrant' | 'gerrant-reissue') {
    const { sdk, bot } = ctx;
    questPhase('heroes-eel-slime', { source }, 'Asking Gerrant about lava eels');
    await bankClue(ctx, current);
    await resolveEelBank(ctx, [], 1);
    await travel(ctx, 3013, 3225, 3);
    const result = await resolveItemSupply(ctx, {
        name: 'Blamish snail slime', itemId: slime, count: () => countItems(sdk.getInventory(), slime),
        sources: [{ id: source, async acquire() {
            for (let attempt = 1; attempt <= 3; attempt++) {
                const before = await current();
                if (before.player.level !== 0 || before.inventory.length >= 28 || countItems(before.inventory, clue) ||
                    priority.some(id => held(before, id))) throw new Error('Gerrant prerequisites changed.');
                const npc = before.nearbyNpcs.find(n => n.id === 558 && /^Gerrant$/i.test(n.name) &&
                    n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)));
                if (npc) {
                    const talk = await bot.talkTo(npc);
                    const opened = await current();
                    auditEvent('check', 'heroes-eel-talk', { npcId: 558, index: npc.index, attempt,
                        success: talk.success, message: talk.message, ...frame(opened) });
                    if (talk.success || opened.dialog.isOpen) {
                        await continueDialog(ctx, [/^I want to find out how to catch a lava eel\.$/i]);
                        let after = await current();
                        if (!countItems(after.inventory, slime)) {
                            await sdk.waitForTicks(2);
                            after = await current();
                        }
                        const acquired = countItems(after.inventory, slime);
                        auditEvent(acquired ? 'milestone' : 'setback', 'heroes-eel-gerrant', { source, npcId: 558,
                            index: npc.index, itemId: slime, before: 0, after: acquired, acquired, ...frame(after) });
                        if (acquired === 1) return;
                        throw new Error('Gerrant did not give one Blamish snail slime.');
                    }
                }
                await sdk.waitForTicks(2);
            }
            throw new Error('Could not speak to Gerrant about lava eels.');
        } }],
    });
    if (result.shortage || result.source !== source) throw new Error('Missing confirmed slime handout.');
}

// hero_journal.rs2 checks all three containers. Only the slime/oil line is ambiguous.
function journalItems(page: string): readonly number[] {
    if (/A cooked lava eel - I now have one!/i.test(page)) return [cooked];
    if (/I now have a raw lava eel/i.test(page)) return [raw];
    if (/I can catch a lava eel with my oily fishing rod/i.test(page)) return [rod];
    if (/I can make an oily fishing rod with Gerrant's slime/i.test(page)) return [oil, slime];
    if (/I should speak to a fishing expert/i.test(page)) return [];
    throw new Error('Unknown Heroes’ eel objective.');
}

type KitSource = 'held' | 'bank' | 'gerrant' | 'gerrant-reissue' | 'canifis';
export async function prepareHeroesEelKit(ctx: QuestContext, options: { reissue?: boolean; canifis?: boolean } = {}) {
    const { sdk, bot } = ctx;
    const current = monitor(ctx, await freshHeroesState(ctx));
    const start = await current();
    if (!countItems(start.inventory, feather)) throw new Error('Need the fire feather before preparing the eel kit.');
    questPhase('heroes-eel-kit', frame(start), 'Checking the lava eel and fishing supplies');
    if (sdk.isBankOpen()) await closeBank(ctx, start.player.lifeId);
    if (start.dialog.isOpen || start.dialog.isWaiting) await sdk.sendCloseModal();
    if (start.modalOpen) await bot.closeInterface();
    const read = () => journalText(ctx, 7363, /^Heroes' Quest$/i);
    const page = await read();
    const choices = journalItems(page);
    const entry = await current();
    const best = priority.find(id => held(entry, id));
    if (best && (!choices.length || priority.indexOf(best) < priority.indexOf(choices[0] as typeof best)))
        throw new Error('Carried eel supplies disagree with the journal.');
    let id = choices.length ? await resolveEelBank(ctx, choices) : undefined;
    if (choices.length && !id) throw new Error('Could not locate the journal’s eel supply.');
    let source: KitSource = id && held(entry, id) ? 'held' : 'bank';
    if (!id || id === slime) {
        const herblore = entry.skills.find(skill => skill.name === 'Herblore')?.level ?? 0;
        if (options.canifis || herblore < 25) {
            await approachCanifis(ctx, current);
            source = 'canifis';
            id = oil;
        } else if (!id) {
            source = options.reissue ? 'gerrant-reissue' : 'gerrant';
            await askGerrant(ctx, current, source);
            id = slime;
        }
    }

    let objectives = await read();
    let after = await current();
    // A previously confirmed handout can be lost before the journal recheck.
    if (id === slime && !held(after, slime) && !journalItems(objectives).length &&
        !priority.some(item => held(after, item)) && source !== 'gerrant-reissue') {
        source = 'gerrant-reissue';
        await askGerrant(ctx, current, source);
        objectives = await read();
        after = await current();
    }
    const direct = source === 'canifis';
    const count = held(after, id);
    if (busy(after) || sdk.isBankOpen() || !/Entranan firebird feather - I now have one!/i.test(objectives) ||
        (direct ? count !== 0 || !canUseCanifisOil(after) : !count || !journalItems(objectives).includes(id)))
        throw new Error('Could not verify the Heroes’ eel kit handoff.');
    const { worldX: x, worldZ: z, level } = after.player;
    const next = id === cooked ? heroesGangRoute(objectives) : id === raw ? 'eel-cook' :
        id === rod && countItems(after.inventory, 313) ? 'eel-entry' :
        id === rod || (id === oil && !direct) ? 'eel-rod' : 'eel-oil';
    const result = { next, source, itemId: id, count, tick: after.tick, lifeId: after.player.lifeId,
        questPoints: after.questPoints, position: { x, z, level } } as const;
    auditEvent('milestone', 'heroes-eel-kit-ready', { ...result, journal: after.questJournal?.[7363],
        objectives, state: auditState(after) });
    return result;
}

export { journalItems as eelJournalItems, monitor as monitorEelRoute };

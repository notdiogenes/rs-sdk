import { explainSignal } from '../../activity-explanation-contract';
import { journalEvidence } from '../../quest-progress';
import { auditEnabled, auditEvent, auditFeedback, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { InventoryItem, NearbyNpc } from '../../../sdk/types';
import { eligibleFleetBanks } from '../../bank-locations';
import { sameWalkingRegion } from '../../../sdk/travel-route';
import type { ScriptContext } from '../../../sdk/runner';
import { reportTaskActivity } from '../../dashboard-task-activity';

export type QuestContext = Pick<ScriptContext, 'bot' | 'sdk'>;
export const questLog = (stage: string, data: object = {}) =>
    console.log('[pickpocket-demo] ' + JSON.stringify({ stage, ...data }));
export function questPhase(name: string, data: object | string = {}, activityLabel?: string) {
    auditEvent('phase', name, typeof data === 'string' ? {} : data);
    const label = typeof data === 'string' ? data : activityLabel;
    const detail = typeof data==='object' ? explainSignal({...data,name}) : undefined;
    // Pass only the authored public label or a short phase slug, never phase data.
    const slug = label || name;
    if (/^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(slug)) {
        reportTaskActivity(slug[0]!.toUpperCase() + slug.slice(1).replace(/[-_]/g,' '),detail);
    } else if (label) reportTaskActivity(label,detail);
}

export function readQuest({ sdk }: QuestContext, component: number) {
    return sdk.getState()?.questJournal?.[component];
}

export async function waitForQuestJournal(ctx: QuestContext, component: number, expected: 'available' | 'complete', timeout: number) {
    const { sdk } = ctx;
    const name = expected === 'available' ? 'quest-journal-available' : 'quest-journal-complete';
    try {
        await sdk.waitForCondition(s => expected === 'available' ? !!s.questJournal?.[component] : s.questJournal?.[component] === 'complete', timeout);
        auditEvent('check', name, { outcome: 'complete', component, expected, status: readQuest(ctx, component), after: auditFrame(sdk.getState()) });
    } catch (error) {
        auditEvent('check', name, { outcome: 'failed', component, expected, status: readQuest(ctx, component), timeout, after: auditFrame(sdk.getState()) });
        throw error;
    }
}

export async function walk({ bot, sdk }: QuestContext, x: number, z: number, tolerance = 4) {
    const start = sdk.getState()?.player;
    const destination = { x, z, level: start?.level ?? 0 };
    if (start && !sameWalkingRegion({ x: start.worldX, z: start.worldZ, level: start.level }, destination)) {
        // Existing quest coordinates across map regions refer to ground-level destinations.
        return travel({ bot, sdk }, x, z, tolerance);
    }
    const before = auditFrame(sdk.getState());
    const began = performance.now();
    const result = await bot.walkTo(x, z, tolerance);
    const p = sdk.getState()?.player;
    const arrived = result.success || (!!p && p.level === destination.level && !p.isDead &&
        Math.max(Math.abs(x - p.worldX), Math.abs(z - p.worldZ)) <= tolerance);
    auditEvent('check', 'quest-travel', {
        outcome: arrived ? 'complete' : 'failed', elapsedMs: Math.round(performance.now() - began),
        destination: { ...destination, tolerance }, before, after: auditFrame(sdk.getState()), message: result.message,
    });
    if (!arrived) throw new Error(`Could not walk to ${x}, ${z}: ${result.message}`);
}

export async function travel({ bot, sdk }: QuestContext, x: number, z: number, tolerance = 4, level = 0) {
    const before = auditFrame(sdk.getState());
    const began = performance.now();
    const destination = { x, z, level };
    const result = await bot.travelTo(destination, { tolerance });
    auditEvent('check', 'quest-travel', {
        outcome: result.success ? 'complete' : 'failed', elapsedMs: Math.round(performance.now() - began),
        destination: { ...destination, tolerance }, before, after: auditFrame(sdk.getState()), message: result.message,
        reason: result.reason,
    });
    if (!result.success) throw new Error(`Could not travel to ${x}, ${z} on floor ${level}: ${result.message}`);
}

export async function changeFloor(ctx: QuestContext, direction: 'up' | 'down', x: number, z: number, radius = 7,
    { requireReachable = false }: { requireReachable?: boolean } = {}) {
    const { bot, sdk } = ctx;
    const before = sdk.getState()?.player;
    if (!before) throw new Error('No location for floor change');
    const search = direction === 'up' ? /climb.up|go.up|walk.up/i : /climb.down|go.down|walk.down/i;
    const candidates = (await sdk.scanNearbyLocs(12)).flatMap(loc => {
        if (!/ladder|stair|trapdoor/i.test(loc.name) || Math.max(Math.abs(loc.x - x), Math.abs(loc.z - z)) > radius) return [];
        const option = loc.optionsWithIndex.find(entry => search.test(entry.text));
        return option ? [{ loc, option }] : [];
    }).sort((a, b) => a.loc.distance - b.loc.distance);
    auditEvent('check', 'floor-candidates', {
        direction, origin: auditFrame(sdk.getState()), anchor: { x, z, radius },
        candidates: candidates.slice(0, 8).map(({ loc, option }) => ({
            id: loc.id, name: loc.name, x: loc.x, z: loc.z, plane: loc.level,
            reachable: loc.reachable, option: option.text, index: option.opIndex,
        })),
    });
    const moved = (state: ReturnType<QuestContext['sdk']['getState']>) => {
        const player = state?.player;
        return !!player && (player.level !== before.level || Math.abs(player.worldZ - before.worldZ) > 1000);
    };
    for (const { loc, option } of candidates) {
        if (moved(sdk.getState())) return;
        if (requireReachable && loc.reachable !== true) continue;
        // Surface-to-dungeon ladders can change region while retaining plane zero.
        const began = performance.now();
        const tick = sdk.getState()?.tick ?? 0;
        const action = await bot.interactLoc(loc, option.opIndex);
        const changed = await sdk.waitForCondition(moved, 11_000).catch(() => null);
        const arrived = !!changed || moved(sdk.getState());
        auditEvent('check', 'floor-change', {
            outcome: arrived ? 'complete' : 'unconfirmed', direction, candidateId: loc.id,
            expected: 'plane or region change', elapsedMs: Math.round(performance.now() - began),
            sdk: { success: action.success, reason: action.reason, message: action.message },
            after: auditFrame(sdk.getState()), feedback: auditFeedback(sdk.getState(), tick),
        });
        if (arrived) return;
    }
    auditEvent('check', 'floor-change', { outcome: 'failed', direction, candidateCount: candidates.length,
        expected: 'plane or region change', anchor: { x, z, radius }, requireReachable, after: auditFrame(sdk.getState()) });
    throw new Error(`Could not climb ${direction} near ${x}, ${z} on plane ${before.level}`);
}

export async function talk(ctx: QuestContext, npc: RegExp | { id: number; resolve: () => Promise<NearbyNpc> }, choices: RegExp[], maxPages = 24, stopAt?: RegExp,
    report?: (message: string) => void) {
    const { bot, sdk } = ctx;
    const label = npc instanceof RegExp ? npc.source : String(npc.id);
    auditEvent('milestone', 'quest-dialogue', { npc: label });
    for (let attempt = 1; ; attempt++) {
        const target = npc instanceof RegExp ? sdk.findNearbyNpc(npc) : await npc.resolve();
        if (auditEnabled) auditEvent('check', 'quest-dialogue-target', {
            outcome: target ? 'complete' : 'failed', npc: label, attempt,
            target: target && { id: target.id, index: target.index, x: target.x, z: target.z, reachable: target.reachable },
            before: auditFrame(sdk.getState()),
        });
        if (!target) throw new Error(`Could not find ${label}`);
        const conversation = await bot.talkTo(target, report);
        // A door or other obstacle can open its own dialogue during a failed approach.
        // Only a successful talk may hand pages to this quest's choice list.
        if (conversation.success) break;
        if (sdk.getDialog()?.isOpen) throw new Error(conversation.message);
        const retryable = /^(?:Dialog did not open|Timed out waiting for dialog|The (?:shared )?toolkit planner did not reply within its request window\.)$/.test(conversation.message);
        if (attempt === 3 || !retryable) {
            throw new Error(conversation.message);
        }
        auditEvent('setback', 'quest-dialogue-open-retry', {
            npc: label, attempt, message: conversation.message, after: auditFrame(sdk.getState()),
        });
        await sdk.waitForTicks(5);
        if (sdk.getDialog()?.isOpen) throw new Error(conversation.message);
    }
    await continueDialog(ctx, choices, maxPages, stopAt);
}

export async function continueDialog({ sdk }: QuestContext, choices: RegExp[] = [], maxPages = 24, stopAt?: RegExp, pendingTicks = 8) {
    // Observe the result of the last allowed click before reporting exhaustion.
    let retries = 0;
    const continueChoice = /^click here to continue$/i;
    for (let page = 0; page <= maxPages;) {
        let dialog = sdk.getDialog();
        if (!dialog?.isOpen) {
            await sdk.waitForTicks(2);
            dialog = sdk.getDialog();
            if (!dialog?.isOpen) return;
        }
        if (dialog.isWaiting) {
            if (++retries > pendingTicks) throw new Error('Quest dialogue did not advance after a pending continue');
            await sdk.waitForTicks(1);
            continue;
        }
        if (stopAt && dialog.options.some(option => stopAt.test(option.text))) return;
        if (page === maxPages) {
            auditEvent('check', 'quest-dialogue-finished', {
                outcome: 'failed', pages: maxPages, offered: dialog.options.map(option => option.text),
            });
            throw new Error('Quest dialogue did not finish');
        }
        if (dialog.options.length) {
            const match = [continueChoice, ...choices]
                .find(choice => dialog.options.some(option => choice.test(option.text)));
            if (auditEnabled) auditEvent('check', 'quest-dialogue-choice', {
                outcome: match ? 'complete' : 'failed', page,
                expected: choices.map(choice => choice.source), offered: dialog.options.map(option => option.text), selected: match?.source,
            });
            if (!match) throw new Error('Unexpected quest choices: ' + dialog.options.map(option => option.text).join(' | '));
            const chosen = await sdk.clickDialogByText(match);
            // A Continue can become pending or close between the SDK snapshot and the guarded click.
            if (!chosen.success && (chosen.reason === 'stale_dialog' || chosen.reason === 'no_dialog'
                || match === continueChoice && chosen.reason === 'client_rejected') && ++retries <= 8) {
                auditEvent('setback', 'quest-dialogue-click-retry', {
                    retry: retries, reason: chosen.reason, message: chosen.message,
                    pageId: dialog.pageId, waiting: sdk.getDialog()?.isWaiting,
                });
                await sdk.waitForTicks(1);
                continue;
            }
            if (!chosen.success) throw new Error(chosen.message);
        } else {
            await sdk.sendClickDialog(0);
        }
        retries = 0;
        page++;
        await sdk.waitForTicks(2);
    }
}

export async function groundItem(ctx: QuestContext, item: RegExp, x: number, z: number, count = 1) {
    const { bot, sdk } = ctx;
    if (sdk.countInventoryItems(item) >= count) return;
    await walk(ctx, x, z, 4);
    // A contested pickup or a depleted tile can need the full 100-tick respawn.
    const respawnPolls = 23;
    const maxPolls = (count + 2) * respawnPolls;
    let deadline = 2 * respawnPolls;
    for (let attempt = 1; attempt <= deadline; attempt++) {
        const next = (await sdk.scanGroundItems(12))
            .filter(entry => item.test(entry.name) && Math.max(Math.abs(entry.x - x), Math.abs(entry.z - z)) <= 10)
            .sort((a, b) => Number(b.reachable) - Number(a.reachable) || a.distance - b.distance)[0];
        if (next) {
            const before = sdk.countInventoryItems(item);
            const picked = await bot.pickupItem(next);
            auditEvent(picked.success ? 'milestone' : 'setback', picked.success ? 'quest-ground-item-picked' : 'quest-ground-item-failed', {
                item: next.name, id: next.id, x: next.x, z: next.z, attempt, message: picked.message,
            });
            const held = sdk.countInventoryItems(item);
            if (held >= count) return;
            if (held > before || picked.reason === 'taken_by_other') deadline = Math.min(maxPolls, attempt + respawnPolls);
        }
        await sdk.waitForTicks(5);
    }
    auditEvent('check', 'quest-ground-item-available', { outcome: 'failed', item: item.source, x, z, expected: count, held: sdk.countInventoryItems(item) });
    throw new Error(`Could not find ${item} near ${x}, ${z}`);
}

type BankItems = readonly { id: number; count: number }[];
type QuestWithdrawal = { name: string; count: number; id?: number };
export type QuestBankVisit = {
    selectWithdrawals?: (stock: BankItems) => readonly QuestWithdrawal[];
    observeBank?: (stock: BankItems) => void;
};

export type QuestStepSupplies = QuestBankVisit & {
    slots?: number;
    keep?: RegExp;
    bankIfNeeded?: (item: InventoryItem) => boolean;
    withdraw?: readonly QuestWithdrawal[];
    bank?: readonly [number, number] | 'nearest';
    beforeBank?: () => Promise<void>;
    withdrawAny?: boolean;
    /** At an explicitly safe checkpoint the caller can resolve remaining
     * deficits against the same open bank. The provider may close it to travel. */
    resolveShortage?: (supplies: readonly QuestWithdrawal[]) => Promise<void>;
};

export async function openNearestQuestBank(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const start = sdk.getState()?.player;
    if (!start || start.isDead) throw new Error('No living player available to find a bank.');
    if (sdk.isBankOpen()) return;

    async function open() {
        const result = await bot.openBank();
        const actual = sdk.isBankOpen();
        auditEvent('check', 'quest-open-bank', { result, actual });
        if (!actual) throw new Error(result.message);
    }

    const distance = ({ x, z }: { x: number; z: number }) =>
        Math.max(Math.abs(x - start.worldX), Math.abs(z - start.worldZ));
    const candidates = eligibleFleetBanks(sdk.getState()).sort((a, b) => distance(a) - distance(b));
    for (const bank of [undefined, ...candidates]) {
        throwIfExecutionAborted();
        try {
            if (bank) {
                auditEvent('decision', 'quest-bank-candidate', { bank });
                await travel(ctx, bank.x, bank.z, 3);
            }
            await open();
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const player = sdk.getState()?.player;
            if (!player || player.isDead || player.lifeId !== start.lifeId) throw error;
            auditEvent('setback', 'quest-bank-unavailable', { bank, message: String(error) });
        }
    }
    throw new Error('Could not open a nearby bank or reach a known bank.');
}

/** Free up to the requested working space at a legal bank checkpoint.
 * Some production providers can use a smaller load when protected items remain. */
export async function fitQuestBankSpace({ bot, sdk }: QuestContext, slots: number,
    keep?: RegExp, protect = (_item: InventoryItem) => false, bankIfNeeded?: QuestStepSupplies['bankIfNeeded']) {
    const free = () => 28 - sdk.getInventory().length;
    if (!Number.isInteger(slots) || slots < 0 || slots > 28) throw new Error('Invalid quest working space.');
    while (free() < slots) {
        throwIfExecutionAborted();
        const inventory = sdk.getInventory();
        const unprotected = inventory.findLast(entry => !keep?.test(entry.name) && !protect(entry));
        const item = unprotected ??
            (bankIfNeeded && inventory.findLast(entry => !protect(entry) && bankIfNeeded(entry)));
        if (!item) break;
        const before = free();
        const deposited = await bot.depositItem(item, item.count);
        if (free() <= before) throw new Error(`Could not free a slot by banking ${item.name}: ${deposited.message}`);
        auditEvent('check', 'quest-bank-space-release', { item, before, freeSlots: free(), requiredSlots: slots });
    }
    return free();
}

export async function makeQuestBankSpace(ctx: QuestContext, slots: number,
    keep?: RegExp, protect?: (item: InventoryItem) => boolean, bankIfNeeded?: QuestStepSupplies['bankIfNeeded']) {
    const free = await fitQuestBankSpace(ctx, slots, keep, protect, bankIfNeeded);
    if (free < slots) throw new Error(`Need ${slots} free inventory slots for this quest step; the carried quest items fill the backpack`);
}

export async function prepareQuestStep(ctx: QuestContext, {
    slots = 0, keep, withdraw = [], bank = [3092, 3243], beforeBank, withdrawAny = false,
    selectWithdrawals, observeBank, bankIfNeeded, resolveShortage,
}: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const matches = (supply: (typeof withdraw)[number], item: { id: number; name: string }) =>
        supply.id === undefined ? itemNamed(supply.name).test(item.name) : item.id === supply.id;
    const have = (supply: (typeof withdraw)[number]) => sdk.getInventory()
        .filter(item => matches(supply, item)).reduce((sum, item) => sum + item.count, 0);
    const freeSlots = () => 28 - sdk.getInventory().length;
    const missing = withdrawAny && withdraw.some(item => have(item) >= item.count)
        ? [] : withdraw.filter(item => have(item) < item.count);
    const requiredSlots = Math.max(slots, withdrawAny ? Number(missing.length > 0) : missing.filter(item => have(item) === 0).length);
    if (freeSlots() >= requiredSlots && !missing.length) {
        auditEvent('check', 'quest-bank-loadout', { outcome: 'skipped', requiredSlots, freeSlots: freeSlots() });
        return;
    }

    auditEvent('check', 'quest-bank-loadout', { outcome: 'needed', bank, requiredSlots, missing });
    questLog('banking-quest-loadout');
    await beforeBank?.();
    if (bank === 'nearest') await openNearestQuestBank(ctx);
    else {
        await travel(ctx, bank[0], bank[1]);
        const opened = await bot.openBank();
        if (!opened.success) throw new Error(opened.message);
    }
    try {
        await makeQuestBankSpace(ctx, requiredSlots, keep, item => withdraw.some(supply => matches(supply, item)), bankIfNeeded);
        const planned = selectWithdrawals?.(sdk.getBankItems());
        const supplies = planned ?? missing;
        if (supplies.length) {
            const items = supplies.map(item=>item.count+' × '+item.name);
            auditEvent('decision', 'quest-bank-withdrawals', { bank, supplies, title:'Prepare quest supplies',
                explanation:{quantity:'The next quest step calls for '+(withdrawAny?'one of these options, ':'')+items.join(withdrawAny?' or ':', ')+'.'} });
        }
        for (const item of planned ?? missing) {
            const entry = sdk.getBankItems().find(bankItem => matches(item, bankItem));
            const amount = Math.min(entry?.count ?? 0, item.count - have(item));
            if (entry && amount > 0) {
                const taken = await bot.withdrawItem(entry, amount, { asNote: false });
                if (!taken.success) throw new Error(`Could not withdraw ${item.name}: ${taken.message}`);
                if (withdrawAny && have(item) >= item.count) break;
            }
        }
        observeBank?.(sdk.getBankItems());
        if (resolveShortage && !withdrawAny) {
            const shortage = supplies.filter(item => have(item) < item.count);
            if (shortage.length) await resolveShortage(shortage);
        }
    } finally {
        if (sdk.isBankOpen()) await bot.closeBank();
    }
    const supplies = missing.map(item => ({ ...item, carried: have(item) }));
    const complete = withdrawAny && supplies.length > 0 ? supplies.some(item => item.carried >= item.count)
        : supplies.every(item => item.carried >= item.count);
    auditEvent('check', 'quest-bank-loadout', {
        outcome: complete ? 'complete' : 'shortage', requiredSlots, freeSlots: freeSlots(), supplies,
    });
    questLog(complete ? 'quest-loadout-ready' : 'quest-loadout-shortage', { supplies, items: sdk.getInventory().map(item => [item.name, item.count]) });
}

export async function journalText({ bot, sdk }: QuestContext, component: number, title: RegExp) {
    const strip = (s: string) => s.replace(/@[a-z0-9]{3}@/gi, '').replace(/\s+/g, ' ').trim();
    const beforeClose = sdk.getState();
    await bot.closeInterface();
    try {
        const beforeClick = sdk.getState();
        const tick = Math.max(beforeClose?.tick ?? -1, beforeClick?.tick ?? -1);
        const revision = Math.max(beforeClose?.revision ?? -1, beforeClick?.revision ?? -1);
        const result = await sdk.sendClickComponent(component);
        if (!result.success) throw new Error(result.message);
        const state = await sdk.waitForCondition(s => {
            const fresh = s.tick >= tick && (s.revision !== undefined && revision >= 0
                ? s.revision > revision : s.tick > tick);
            return fresh && !!s.openQuestJournal && title.test(strip(s.openQuestJournal.title));
        }, 7000);
        const text = strip(state.openQuestJournal?.text ?? '');
        auditEvent('check', 'quest-journal-read', { outcome: 'complete', component, title: state.openQuestJournal?.title,
            status: state.questJournal?.[component], checkpoints: journalEvidence(component,text), tail: text.slice(-400) });
        return text;
    } catch (error) {
        auditEvent('check', 'quest-journal-read', { outcome: 'failed', component, expectedTitle: title.source, after: auditFrame(sdk.getState()) });
        throw error;
    } finally {
        await bot.closeInterface();
    }
}

export const itemNamed = (name: string) => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');

export async function talkAt(ctx: QuestContext, x: number, z: number, name: RegExp, choices: RegExp[] = [], targetTimeoutMs?: number,
    report?: (message: string) => void) {
    await walk(ctx, x, z);
    if (targetTimeoutMs !== undefined) {
        const { sdk } = ctx;
        try {
            await sdk.waitForCondition(state => state.nearbyNpcs.some(npc => name.test(npc.name)), targetTimeoutMs);
        } catch (error) {
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            if (auditEnabled) {
                const state = sdk.getState();
                auditEvent('check', 'quest-dialogue-target', {
                    outcome: 'failed', npc: name.source, target: null, timeoutMs: targetTimeoutMs,
                    before: auditFrame(state),
                    nearbyNpcNames: state?.nearbyNpcs.map(npc => npc.name) ?? [],
                });
            }
            throw new Error(`Could not find ${name}`);
        }
    }
    await talk(ctx, name, choices, undefined, undefined, report);
}

export async function talkToReldo(ctx: QuestContext, choices: RegExp[] = []) {
    const player = ctx.sdk.getState()?.player;
    if (player?.level === 0 && player.worldZ < 3449) {
        // Approach the palace from the east side of the Varrock square walls.
        if (player.worldX >= 3210 && player.worldX <= 3214 && player.worldZ >= 3437) {
            await travel(ctx, 3212, 3437, 0);
        }
        await travel(ctx, 3225, 3437, 0);
        await travel(ctx, 3225, 3449, 0);
        await travel(ctx, 3212, 3455, 0);
    }
    await talkAt(ctx, 3209, 3495, /^reldo$/i, choices, 10_000);
}

export async function buyQuestSupply({ bot, sdk }: QuestContext, shopkeeper: RegExp, name: string, maximum: number) {
    const opened = await bot.openShop(shopkeeper);
    if (!opened.success) throw new Error(opened.message);
    try {
        const item = sdk.getState()?.shop.shopItems.find(i => i.name === name && i.count > 0);
        if (!item || !Number.isFinite(item.buyPrice) || item.buyPrice > maximum) {
            throw new Error(`${name} is unavailable from the NPC shop for ${maximum} coins or less`);
        }
        const bought = await bot.buyFromShop(item, 1);
        if (!bought.success) throw new Error(bought.message);
    } finally {
        await bot.closeShop();
    }
}

export async function equipQuestSword({ bot, sdk }: QuestContext) {
    const sword = sdk.findInventoryItem(/^adamant longsword$/i);
    if (sword) {
        const equipped = await bot.equipItem(sword);
        if (!equipped.success) throw new Error(equipped.message);
    }
}

export async function useTogether({ sdk }: QuestContext, first: RegExp, second: RegExp) {
    const source = sdk.findInventoryItem(first);
    const target = sdk.findInventoryItem(second);
    if (!source || !target) throw new Error(`Missing ${first} or ${second}`);
    const result = await sdk.sendUseItemOnItem(source.slot, target.slot);
    if (!result.success) throw new Error(result.message);
}

export async function lootFromNpc(ctx: QuestContext, item: RegExp, npc: RegExp, x: number, z: number, count = 1,
    { stop = () => false, beforeAttack, itemId, priorityItemId, renewOnAttack, extraItemId }: {
        stop?: () => boolean; beforeAttack?: () => Promise<void>; itemId?: number; priorityItemId?: number;
        /** Collect this stack when the main drop is absent. It never satisfies count. */
        extraItemId?: number;
        /** Bound stalled searches without limiting fights for a rare drop. */
        renewOnAttack?: boolean;
    } = {}) {
    const { bot, sdk } = ctx;
    const matches = (entry: { id: number; name: string }) => itemId === undefined ? item.test(entry.name) : entry.id === itemId;
    const held = () => itemId === undefined ? sdk.countInventoryItems(item)
        : sdk.getInventory().filter(matches).reduce((total, entry) => total + entry.count, 0);
    const complete = () => held() >= count || stop();
    if (complete()) return;
    await walk(ctx, x, z);
    const life = sdk.getState()?.player?.lifeId;
    const takeDrop = async () => {
        const drops = (await sdk.scanGroundItems(10)).filter(entry => entry.reachable !== false);
        const drop = drops.find(entry => entry.id === priorityItemId) ?? drops.find(matches)
            ?? (extraItemId === undefined ? undefined : drops.find(entry => entry.id === extraItemId));
        if (drop) await bot.pickupItem(drop);
        return !!drop;
    };
    const searchLimit = 35;
    let remaining = searchLimit;
    while (remaining-- > 0 && !complete()) {
        const state = sdk.getState();
        if (state?.player && (state.player.isDead || (life !== undefined && state.player.lifeId !== life))) {
            throw new Error(`Player died while looking for ${item}`);
        }
        if (await takeDrop()) {
            if (!complete()) await sdk.waitForTicks(2);
            continue;
        }
        const target = sdk.getNearbyNpcs().filter(i => npc.test(i.name) && i.reachable !== false &&
            i.hp !== 0 && !i.inCombat && i.optionsWithIndex.some(o => /^attack$/i.test(o.text))).sort((a, b) => a.distance - b.distance)[0];
        const fighting = state?.player?.combat.inCombat;
        if (target && !fighting) {
            await beforeAttack?.();
            if (complete()) return;
            const attack = await bot.attack(target);
            if (renewOnAttack && attack.success) remaining = searchLimit;
        }
        if (target || fighting) {
            const approachTick = state?.tick ?? 0;
            await sdk.waitForCondition(next => !!next.player && (next.player.isDead || (life !== undefined && next.player.lifeId !== life) ||
                (next.tick >= approachTick + 2 && !next.player.combat.inCombat)), 40_000).catch(() => null);
        }
        await sdk.waitForTicks(5);
    }
    if (!complete()) await takeDrop();
    if (!complete()) throw new Error(`Could not obtain ${count} × ${item} near ${x}, ${z}`);
}

export async function questLoc({ sdk }: QuestContext, name: RegExp, option?: RegExp) {
    const loc = (await sdk.scanNearbyLocs(10)).filter(l => name.test(l.name)
        && (!option || l.optionsWithIndex.some(o => option.test(o.text)))).sort((a, b) => a.distance - b.distance)[0];
    if (!loc) throw new Error(`Could not find ${name}${option ? ' with ' + option : ''}`);
    return loc;
}

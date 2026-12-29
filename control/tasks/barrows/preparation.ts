import { executionContext, throwIfExecutionAborted } from '../../../sdk/execution-context';
import { itemCount } from '../../../sdk/item-requirements';
import { castCost } from '../../../sdk/magic-training';
import { teleportById } from '../../../sdk/navgrid/teleports';
import type { BotWorldState } from '../../../sdk/types';
import { nextActivityRequirement } from '../../activity-requirements';
import { bankLocations } from '../../bank-locations';
import { activity } from '../../dashboard-task-catalog';
import { taskEnv } from '../../fleet-task';
import { openNearestQuestBank, waitForQuestJournal } from '../quests/shared';
import { advanceBankedRequirement, resumeStartedQuestRequirement } from '../resolve-activity';
import { closeSupplyBank, expeditionReady, loadExpedition, transferBarrowsItem } from '../barrows-supplies';
import type { BarrowsContext } from './context';

const teleport = teleportById('varrock')!;
const east = bankLocations.east;
const near = (s: BotWorldState, x: number, z: number, distance: number) => s.player?.level === 0 &&
    Math.max(Math.abs(s.player.worldX - x), Math.abs(s.player.worldZ - z)) <= distance;
const atHills = (s: BotWorldState) => s.player?.level === 0 && s.player.worldX >= 3520 && s.player.worldX < 3584 &&
    s.player.worldZ >= 3264 && s.player.worldZ < 3328;
const hasEscape = (s: BotWorldState) => s.player?.spellbook !== 'ancient' &&
    (s.skills.find(skill => skill.name === 'Magic')?.level ?? 0) >= teleport.magicLevel! &&
    teleport.runes!.every(r => itemCount(s.inventory, r.obj) >= r.count);

// A managed launch may carry this account's previously observed completion.
// An explicit live entry always wins, including one received after banking.
function managedCompletion() {
    const env = taskEnv();
    return env.RS_PLANNED === '1' && env.RS_ACTIVITY === 'barrows' &&
        env.RS_BARROWS_PRIEST_COMPLETED === '1';
}

function savedPriestCompletion(s: BotWorldState) {
    return s.questJournal?.[8115] === undefined && managedCompletion();
}

function needs(s: BotWorldState) {
    const requirements = activity('barrows').requirements ?? [];
    return savedPriestCompletion(s)
        ? requirements.filter(r => r.type !== 'quest' || r.task !== 'priest-in-peril')
        : requirements;
}

const priestComplete = (s: BotWorldState) => s.questJournal?.[8115] === 'complete' || savedPriestCompletion(s);

function observe({ sdk }: BarrowsContext) {
    const life = sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Barrows travel requires fresh state from the same living player.');
        return s;
    };
}

// Lite's hit bar lasts 400 client cycles, counted on a 20 ms clock even in lockstep.
// Keep the loadout guard intact and wait at the bank for the observed combat flag to clear.
async function settleAtBank(ctx: BarrowsContext) {
    const current = observe(ctx);
    if (!current().player!.combat.inCombat) return;
    const started = performance.now();
    const since = current().tick;
    const hp = current().player!.hp;
    ctx.log('barrows-wait-for-quiet', { since });
    while (current().player!.combat.inCombat) {
        if (performance.now() - started > 30_000 || current().player!.hp < hp)
            throw new Error('Could not confirm a safe Barrows bank checkpoint after combat.');
        await ctx.sdk.waitForTicks(1);
    }
    ctx.log('barrows-quiet', { waitedTicks: current().tick - since });
}

export function readyAtHills(ctx: BarrowsContext): boolean {
    const s = observe(ctx)();
    return atHills(s) && !s.bank.isOpen && hasEscape(s) && expeditionReady(ctx, teleport.runes!) &&
        priestComplete(s) && !nextActivityRequirement(needs(s), s);
}

/** Bank checkpoints own preparation. A started quest keeps its current kit until its own controller resumes. */
export async function prepare(ctx: BarrowsContext) {
    const { log } = ctx;
    const current = observe(ctx);
    function ready(s: BotWorldState, source: 'carried' | 'bank') {
        if (!priestComplete(s) || !hasEscape(s)) throw new Error('Barrows access or return teleport unconfirmed.');
        log('barrows-ready', { source, inventory: s.inventory.map(({ id, count }) => ({ id, count })),
            equipment: s.equipment.map(i => i.id), freeSlots: 28 - s.inventory.length,
            priestSource: savedPriestCompletion(s) ? 'saved' : 'live' });
    }
    if (current().player?.spellbook === 'ancient') throw new Error('Barrows requires the standard spellbook for the return teleport.');
    if (!savedPriestCompletion(current())) await waitForQuestJournal(ctx, 8115, 'available', 12_000);
    if (near(current(), east.x, east.z, 4)) await settleAtBank(ctx);
    const entry = current();
    if (!nextActivityRequirement(needs(entry), entry) && hasEscape(entry) && expeditionReady(ctx, teleport.runes!)) {
        await closeSupplyBank(ctx);
        ready(current(), 'carried');
        return;
    }
    if (atHills(current()) && hasEscape(current())) await escape(ctx);
    await resumeStartedQuestRequirement(ctx, 'priest-in-peril');
    try {
        for (;;) {
            await openNearestQuestBank(ctx);
            await settleAtBank(ctx);
            const bank = current();
            const { worldX: x, worldZ: z } = bank.player!;
            if (!await advanceBankedRequirement(ctx, needs(bank), { x, z })) break;
        }
        await loadExpedition(ctx, teleport.runes!);
    } finally {
        await closeSupplyBank(ctx);
    }
    ready(current(), 'bank');
}

// Never let the travel planner spend the escape runes on an outbound shortcut.
async function arrive(ctx: BarrowsContext, x: number, z: number, tolerance = 3) {
    const current = observe(ctx);
    if (near(current(), x, z, tolerance)) return;
    const result = await ctx.bot.travelTo({ x, z, level: 0 }, { tolerance, allowedTeleports: [] });
    const player = current().player!;
    if (!near(current(), x, z, tolerance))
        throw new Error(`Barrows travel to ${x},${z} stopped at ${player.worldX},${player.worldZ}. ${result.message}`);
}

export async function travel(ctx: BarrowsContext) {
    if (!managedCompletion() || !priestComplete(observe(ctx)())) return travelToHills(ctx);
    const parent = executionContext.getStore();
    return executionContext.run({ ...parent, signal: parent?.signal ?? new AbortController().signal,
        travelCompletions: new Set([...(parent?.travelCompletions ?? []), 8115]) }, () => travelToHills(ctx));
}

async function travelToHills(ctx: BarrowsContext) {
    const { sdk, log } = ctx;
    const current = observe(ctx);
    if (!hasEscape(current())) throw new Error('Missing reserved return teleport.');
    if (atHills(current())) {
        log('barrows-arrived', { source: 'surface-resume' });
        return;
    }
    // The Hollows boat works before In Search of the Myreque. The reverse boat does not.
    log('barrows-to-canifis');
    await arrive(ctx, 3495, 3489);
    log('barrows-to-hollows');
    for (const [x, z] of [[3520, 3514], [3525, 3484], [3523, 3441], [3574, 3453], [3570, 3442],
        [3527, 3424], [3498, 3390], [3498, 3381]] as const) await arrive(ctx, x, z);
    const landed = (s: BotWorldState) => near(s, 3522, 3284, 2);
    for (let attempt = 0; attempt < 3 && !landed(current()); attempt++) {
        const boat = (await sdk.scanNearbyLocs(18)).find(loc => loc.id === 6970 &&
            loc.optionsWithIndex.some(o => o.opIndex === 1 && /^board$/i.test(o.text)));
        if (!boat) throw new Error('The Hollows boat is not visible.');
        const result = await sdk.sendInteractLoc(boat.x, boat.z, boat.id, 1);
        log('barrows-boat', { attempt, boatX: boat.x, boatZ: boat.z, sent: result.success });
        // The animation may close if a ghast attacks. Only the landing confirms passage.
        for (let n = 0; n < 35 && !landed(current()); n++) await sdk.waitForTicks(1);
    }
    if (!landed(current())) throw new Error("Could not confirm arrival at Mort'ton.");
    for (const [x, z] of [[3535, 3280], [3544, 3299], [3565, 3312]] as const) await arrive(ctx, x, z);
    if (!hasEscape(current())) throw new Error('Lost the return teleport while travelling.');
    log('barrows-arrived');
}

/** Escape the collapse immediately. A failed click may be retried only while the spell is still available. */
export async function escape(ctx: BarrowsContext) {
    const { sdk, log } = ctx;
    const current = observe(ctx);
    const { landing, scatter } = teleport;
    const landed = (s: BotWorldState) => near(s, landing.x, landing.z, scatter);
    if (!landed(current()) && !near(current(), east.x, east.z, 4)) {
        const costs = castCost(current(), teleport.id).map(r => ({ ...r, before: itemCount(current().inventory, r.obj) }));
        for (let attempt = 0; attempt < 3 && hasEscape(current()) && !landed(current()); attempt++) {
            if (current().modalOpen || current().dialog.isOpen) await sdk.sendCloseModal();
            const result = await sdk.sendClickComponent(teleport.spellCom!);
            log('barrows-teleport', { attempt, sent: result.success });
            for (let i = 0; i < 12 && !landed(current()); i++) await sdk.waitForTicks(1);
        }
        const usedRunes = costs.every(r => itemCount(current().inventory, r.obj) <= r.before - r.count);
        if (!landed(current()) || !usedRunes) throw new Error('Barrows return teleport and rune consumption were not confirmed.');
    }
    await arrive(ctx, east.x, east.z, 2);
    await settleAtBank(ctx);
    log('barrows-at-bank', { bank: east.name });
}

export async function bankRewards(ctx: BarrowsContext, loot: Map<number, number>) {
    const { sdk, log } = ctx;
    const current = observe(ctx);
    if (!loot.size) throw new Error('No Barrows chest gains to bank.');
    for (const [id, quantity] of loot) {
        if (!Number.isSafeInteger(quantity) || quantity < 1 || itemCount(current().inventory, id) < quantity)
            throw new Error(`Missing confirmed Barrows reward ${id} × ${quantity}.`);
    }
    await openNearestQuestBank(ctx);
    try {
        for (const [id, quantity] of loot) {
            const before = itemCount(sdk.getBankItems(), id);
            const carried = itemCount(current().inventory, id);
            // The shared transfer checks both sides, including a delayed update of the bank row.
            await transferBarrowsItem(ctx, id, 'bank', before + quantity);
            const after = itemCount(sdk.getBankItems(), id);
            if (after !== before + quantity || itemCount(current().inventory, id) !== carried - quantity)
                throw new Error(`Could not verify Barrows reward ${id} × ${quantity}.`);
            log('barrows-deposit', { id, quantity, before, after });
        }
    } finally {
        await closeSupplyBank(ctx);
    }
    log('barrows-banked', { loot: Object.fromEntries(loot) });
}

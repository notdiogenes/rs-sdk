import { countItems } from '../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { carriedMiningPickaxe, eligibleMiningPickaxes } from '../../../sdk/mining-tools';
import type { ScriptContext } from '../../../sdk/runner';
import { defineFleetTask, taskEnv } from '../../fleet-task';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { bankLocations } from '../../bank-locations';
import { reconcileBankLoadout } from '../loadout';
import { advanceStockRequirement } from '../resolve-activity';
import { ensureMiningPickaxe, resolveItemSupply } from '../supply-requirements';
import { recoverQuestLife } from './recover-life';
import { continueDialog, openNearestQuestBank, questLog, questPhase, readQuest, talkAt, travel, waitForQuestJournal } from './shared';

const quest = "Doric's Quest";
const journal = 7336;
const ores = [
    { id: 434, name: 'Clay', count: 6, x: 2986, z: 3240, rocks: [2108, 2109] },
    { id: 436, name: 'Copper ore', count: 4, x: 2978, z: 3247, rocks: [2090, 2091] },
    { id: 440, name: 'Iron ore', count: 2, x: 2972, z: 3239, rocks: [2092, 2093] },
];
type Ore = typeof ores[number];
const held = ({sdk}: ScriptContext, id: number) => countItems(sdk.getInventory(), id);
const missing = (ctx: ScriptContext) => ores.reduce((n, o) => n + Math.max(0, o.count - held(ctx, o.id)), 0);

function record(ctx: ScriptContext, step: string, extra: object = {}) {
    throwIfExecutionAborted();
    const state = ctx.sdk.getState()!;
    auditEvent('milestone', 'doric-checkpoint', { step, tick: state.tick, life: state.player?.lifeId,
        journal: readQuest(ctx, journal), points: state.questPoints, state: auditState(state), ...extra });
}

async function bankKit(ctx: ScriptContext) {
    // The trainer can bank the previous kit and produce usable copper.
    // Read the new bag, bank and tool before choosing any further sources.
    while (await prepareKit(ctx)) {
        await settle(ctx);
        record(ctx, 'trained');
        questPhase('doric-mine-ores', 'Rechecking Doric’s supplies after training');
    }
}

async function prepareKit(ctx: ScriptContext) {
    const { sdk, bot } = ctx;
    // A new life can still carry the combat flag from the lethal hit.
    if (sdk.getState()?.player?.combat?.inCombat) {
        questPhase('doric-safe-bank', 'Waiting for combat to clear before banking');
        await sdk.waitForCondition(s => !!s.player && !s.player.isDead && !s.player.combat?.inCombat, Infinity);
    }
    const tool = carriedMiningPickaxe(sdk.getState()!);
    const keep = (id: number) => id === tool?.id ? 1 : ores.find(o => o.id === id)?.count ?? 0;
    const open = async () => {
        const player = sdk.getState()?.player;
        // Lumbridge deaths leave us west of the toll gate. Use the bank
        // along the way to the mine instead of crossing the desert twice.
        if (player && Math.max(Math.abs(player.worldX - 3222), Math.abs(player.worldZ - 3218)) <= 20) {
            const bank = bankLocations.draynor;
            await travel(ctx, bank.x, bank.z, 3);
        }
        await openNearestQuestBank(ctx);
    };
    try {
        await reconcileBankLoadout(ctx, { retain: keep, keepEquipment: item => item.id === tool?.id,
            freeSlots: missing(ctx) + Number(!tool) }, open);
        if (!sdk.isBankOpen()) await open();
        if (await advanceStockRequirement(ctx, 'mine-iron-bank', 2)) return true;
        const supplies = [];
        for (const ore of ores) {
            const before = held(ctx, ore.id);
            const entry = sdk.getBankItems().find(i => i.id === ore.id);
            const quantity = Math.min(ore.count - before, entry?.count ?? 0);
            if (entry && quantity > 0) {
                const result = await bot.withdrawItem(entry, quantity, { asNote: false });
                if (held(ctx, ore.id) !== before + quantity) throw new Error('Unconfirmed ' + ore.name + ' withdrawal: ' + result.message);
            }
            supplies.push({ ...ore, before, carried: held(ctx, ore.id) });
        }
        auditEvent('check', 'quest-bank-loadout', { outcome: missing(ctx) ? 'shortage' : 'complete', supplies });
        if (!missing(ctx)) return;
        if (!tool) {
            const pick = eligibleMiningPickaxes(sdk.getState()!).find(p => sdk.getBankItems().some(i => i.id === p.id && i.count > 0));
            if (pick) {
                const entry = sdk.getBankItems().find(i => i.id === pick.id)!;
                await bot.withdrawItem(entry, 1, { asNote: false });
                if (!held(ctx, pick.id)) throw new Error('Pickaxe withdrawal unconfirmed');
                auditEvent('check', 'doric-tool', { id: pick.id, source: 'bank' });
            }
        }
    } finally {
        if (sdk.isBankOpen()) await bot.closeBank();
    }
    if (!carriedMiningPickaxe(sdk.getState()!)) await ensureMiningPickaxe(ctx, {
        withdraw: false, continuous: true, onPickaxe: (id, source) => auditEvent('check', 'doric-tool', { id, source }),
    });
}

async function mine(ctx: ScriptContext, ore: Ore) {
    const { bot, sdk } = ctx;
    reportTaskActivity('Mining ' + ore.name.toLowerCase() + ' for Doric');
    // Replacement tools may come from the upper floor of Lumbridge Castle.
    await travel(ctx, ore.x, ore.z, 3, 0);
    let failed: string | undefined;
    while (held(ctx, ore.id) < ore.count) {
        throwIfExecutionAborted();
        if (sdk.getInventory().length === 28) {
            await bankKit(ctx);
            if (held(ctx, ore.id) >= ore.count) return;
            await travel(ctx, ore.x, ore.z, 3, 0);
        }
        const rocks = (await sdk.scanNearbyLocs(12)).filter(loc => ore.rocks.includes(loc.id) &&
            loc.optionsWithIndex.some(o => /^mine$/i.test(o.text)) && loc.reachable !== false);
        const key = (r: typeof rocks[number]) => r.x + ',' + r.z;
        const rock = rocks.sort((a,b) => Number(key(a) === failed) - Number(key(b) === failed) || a.distance - b.distance)[0];
        const before = held(ctx, ore.id);
        if (rock) {
            const result = await bot.mineRock(rock, { timeout: 8500 });
            failed = held(ctx, ore.id) > before ? undefined : key(rock);
            if (failed) auditEvent('setback', 'doric-rock-retry', { rock: failed, reason: result.message, before });
        }
        if (!rock) reportTaskActivity('Waiting for ' + ore.name.toLowerCase() + ' rocks to respawn');
        if (held(ctx, ore.id) < ore.count) await sdk.waitForTicks(held(ctx, ore.id) > before ? 3 : 5);
    }
}

async function gather(ctx: ScriptContext) {
    if (missing(ctx)) await bankKit(ctx);
    for (const ore of ores) {
        if (held(ctx, ore.id) >= ore.count) continue;
        const result = await resolveItemSupply(ctx, { name: ore.name, itemId: ore.id, target: ore.count,
            count: () => held(ctx, ore.id), sources: [{ id: 'doric-mine', acquire: () => mine(ctx, ore) }] });
        if (result.shortage) throw new Error('Could not obtain ' + ore.name);
        questLog('quest-ingredient', { quest, item: ore.count + ' × ' + ore.name });
    }
    if (missing(ctx)) throw new Error('Doric loadout changed before delivery');
}

async function visit(ctx: ScriptContext) {
    await travel(ctx, 2952, 3451, 0);
    await talkAt(ctx, 2952, 3451, /^doric$/i, [/wanted to use your anvils/i, /yes,? i will get you materials/i], 10_000);
}

async function settle(ctx: ScriptContext) {
    const { sdk, bot } = ctx;
    // The engine queues completion between the handover and the last dialogue.
    // Finish the conversation before closing the reward scroll.
    for (;;) {
        if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
        if (sdk.getState()?.modalOpen) await bot.closeInterface();
        const state = await sdk.waitForTicks(2);
        if (!state.modalOpen && !state.dialog.isOpen && !state.dialog.isWaiting) return;
    }
}

async function runDoric(ctx: ScriptContext, originalPoints: number, completed: boolean) {
    const { sdk, bot } = ctx;
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    record(ctx, 'resume');
    if (readQuest(ctx, journal) !== 'complete') {
        if (sdk.getState()?.modalOpen || sdk.getDialog()?.isOpen) await bot.closeInterface();
        if (readQuest(ctx, journal) === 'not-started') {
            questPhase('doric-start', 'Asking Doric about his anvils');
            await visit(ctx);
            if (readQuest(ctx, journal) !== 'in-progress') throw new Error('Doric did not accept the agreement');
            record(ctx, 'accept');
        }
        if (taskEnv().RS_DORIC_STOP === 'accept') return;
        questPhase('doric-mine-ores', 'Preparing six clay, four copper ore and two iron ore');
        await gather(ctx);
        // A Mining level-up can open after the final ore enters inventory.
        await settle(ctx);
        record(ctx, 'gather');
        if (taskEnv().RS_DORIC_STOP === 'gather') return;
        questPhase('doric-deliver', 'Bringing the clay and ore to Doric');
        const before = ores.map(o => held(ctx, o.id));
        await visit(ctx);
        await waitForQuestJournal(ctx, journal, 'complete', 12_000);
        if (ores.some((o, i) => held(ctx, o.id) !== before[i]! - o.count))
            throw new Error('Doric material handover mismatch');
    }
    await settle(ctx);
    const expected = originalPoints + Number(!completed);
    if (sdk.getState()?.questPoints !== expected || readQuest(ctx, journal) !== 'complete')
        throw new Error('Doric journal and quest points disagree');
    record(ctx, 'deliver', { completed, gain: expected - originalPoints });
    questLog(completed ? 'quest-already-complete' : 'quest-complete', { quest, evidence: 'journal', questPoints: expected });
}

export const runFleetTask = defineFleetTask(async ctx => {
    await ctx.sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    const initial = ctx.sdk.getState()!;
    const points = initial.questPoints;
    if (points === undefined) throw new Error('Quest points unavailable');
    await recoverQuestLife(ctx, () => runDoric(ctx, points, initial.questJournal?.[journal] === 'complete'));
}, { printState: false, onDisconnect: 'wait' }, result => {
    auditEvent('failure', 'doric-controller', { reason: result.error?.message,
        state: result.finalState && auditState(result.finalState) });
});

if (import.meta.main && !(await runFleetTask()).success) process.exitCode = 1;

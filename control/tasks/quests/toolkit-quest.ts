import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { coins, supportsQuestKit } from '../../../sdk/item-requirements';
import { advanceItemRequirements } from '../item-providers';
import { defineFleetTask } from '../../fleet-task';
import type { NearbyNpc } from '../../../sdk/types';
import { continueDialog, itemNamed, journalText, openNearestQuestBank, prepareQuestStep, questLog, questPhase, readQuest, waitForQuestJournal, type QuestContext } from './shared';
import { recoverQuestLife } from './recover-life';
import { questFood } from './quest-combat';

// A completed journal can arrive with the reward still open. A final
// conversation may be queued behind it, so observe two quiet ticks.
export async function settleQuestReward(ctx: QuestContext, journal: number) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    for (let attempt = 0; attempt < 8; attempt++) {
        if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
        if (sdk.getState()?.modalOpen) await bot.closeInterface();
        const state = await sdk.waitForTicks(2);
        if (!state.inGame || !state.player || state.player.lifeId !== life || state.player.isDead ||
            state.questJournal?.[journal] !== 'complete') throw new Error('Quest completion state changed during reward cleanup.');
        if (!state.modalOpen && !state.dialog.isOpen && !state.dialog.isWaiting) return;
    }
    throw new Error('Quest reward or dialogue stayed open for journal ' + journal);
}

export async function executeToolkitQuest(ctx: QuestContext, quest: string, journal: number,
    body: (ctx: QuestContext) => Promise<void>, afterComplete?: (ctx: QuestContext) => Promise<void>) {
    await ctx.sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    if (readQuest(ctx, journal) === 'complete') {
        await afterComplete?.(ctx);
        if (ctx.sdk.getState()?.modalInterface === 297) await settleQuestReward(ctx, journal);
        questLog('quest-already-complete', { quest });
        return;
    }
    await ctx.bot.closeInterface();
    await body(ctx);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    await afterComplete?.(ctx);
    await settleQuestReward(ctx, journal);
    questLog('quest-complete', { quest, evidence: 'journal' });
}

export function defineToolkitQuest(quest: string, journal: number, body: (ctx: QuestContext) => Promise<void>,
    timeout: number | null = 1_800_000, afterComplete?: (ctx: QuestContext) => Promise<void>) {
    return defineFleetTask(ctx => executeToolkitQuest(ctx, quest, journal, body, afterComplete),
        { printState: false, timeout: timeout ?? undefined },
        result => questLog('quest-failed', { quest, error: result.error?.message }));
}

// Opt in only when the route can rebuild its state from the journal after a
// new life. Restart at preflight so a late reward can't run the body twice.
export function defineRecoverableToolkitQuest(quest: string, journal: number,
    body: (ctx: QuestContext) => Promise<void>, afterComplete?: (ctx: QuestContext) => Promise<void>) {
    return defineFleetTask(ctx => recoverQuestLife(ctx, () => executeToolkitQuest(ctx, quest, journal, body, afterComplete)),
        { printState: false, onDisconnect: 'wait' },
        result => questLog('quest-failed', { quest, error: result.error?.message }));
}

export function toolkitJournal(ctx: QuestContext, journal: number, title: RegExp): Promise<string> {
    return readQuest(ctx, journal) === 'not-started' ? Promise.resolve('') : journalText(ctx, journal, title);
}

type Supply = { name: string; count: number; id?: number; stackable?: boolean };

export async function toolkitSupplies(ctx: QuestContext, supplies: readonly Supply[], options: {
    keep?: RegExp; bank?: readonly [number, number] | 'nearest'; beforeBank?: () => Promise<void>; spareSlots?: number;
} = {}) {
    const missing = (supply: Supply) => Math.max(0, supply.count - ctx.sdk.getInventory()
        .filter(item => supply.id === undefined ? itemNamed(supply.name).test(item.name) : item.id === supply.id)
        .reduce((sum, item) => sum + item.count, 0));
    const slots = supplies.reduce((total, supply) => total + (supply.stackable
        ? Number(missing(supply) === supply.count) : missing(supply)), options.spareSlots ?? 0);
    await prepareQuestStep(ctx, { ...options, slots, withdraw: supplies,
        async resolveShortage(shortage) {
            // Only dispatch registered, pack-preserving providers. The final
            // inventory check below still covers every required quest item.
            const goals = shortage.flatMap(s => s.id !== undefined && supportsQuestKit(s.id)
                ? [{ itemId: s.id, quantity: s.count, location: 'inventory' as const }] : []);
            if (!goals.length) return;
            const reserveCoins = supplies.find(s => s.id === coins)?.count;
            for (;;) {
                const step = await advanceItemRequirements(ctx, goals, { reserveCoins, protectFood: true });
                // A successful shopping trip closes the bank. The next kind
                // of supply still needs an observed balance before acquisition.
                if (step === 'inspect-bank') await openNearestQuestBank(ctx);
                else if (step !== 'recheck') break;
            }
        },
    });
    const absent = supplies.flatMap(supply => missing(supply) ? [`${missing(supply)} × ${supply.name}`] : []);
    if (absent.length) throw new Error(`Missing quest supplies in the backpack and bank: ${absent.join(', ')}.`);
}

export async function toolkitLoc(ctx: QuestContext, x: number, z: number, ids: readonly number[]) {
    const level = ctx.sdk.getState()?.player?.level;
    const loc = (await ctx.sdk.scanNearbyLocs(12)).find(entry => entry.x === x && entry.z === z &&
        entry.level === level && ids.includes(entry.id));
    if (!loc) throw new Error(`Could not find quest location ${ids.join('/')} at ${x}, ${z}.`);
    return loc;
}

export async function toolkitFight(ctx: QuestContext, target: NearbyNpc, done: () => boolean = () => false,
    { meals = questFood, persistent = false, survival }: {
        meals?: RegExp; persistent?: boolean; survival?: { healAt: number; retreatAt: number; retreat: () => Promise<void> };
    } = {}) {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const end = Date.now() + 90_000;
    const lowHealth = async () => {
        await survival?.retreat();
        throw new Error(`Low health fighting ${target.name}. Bring food before resuming.`);
    };
    while ((persistent || Date.now() < end) && !done()) {
        const state = sdk.getState();
        const player = state?.player;
        if (!player || player.isDead || player.lifeId !== life) throw new Error(`Lost the fight with ${target.name}.`);
        const npc = state?.nearbyNpcs.find(entry => entry.index === target.index && entry.id === target.id);
        if (!npc || npc.hp === 0) return;
        const food = sdk.findInventoryItem(meals);
        if (food && player.hp <= Math.max(player.maxHp * 0.55, survival?.healAt ?? 0)) {
            const eaten = await bot.eatFood(food);
            if (!eaten.success) {
                if (!persistent) throw new Error(eaten.message);
                if (survival && (sdk.getState()?.player?.hp ?? player.hp) <= survival.retreatAt) await lowHealth();
                auditEvent('setback', 'quest-combat-retry-food', { npcId: npc.id, foodId: food.id,
                    message: eaten.message, state: auditFrame(sdk.getState()) });
            }
            if (persistent) {
                await sdk.waitForTicks(3);
                continue;
            }
        } else if (player.hp <= (survival?.retreatAt ?? 3)) {
            await lowHealth();
        }
        if (!player.combat.inCombat) {
            const action = await bot.attack(npc);
            if (!action.success && !done()) {
                if (!persistent || !(action.reason === 'timeout' || action.reason === 'already_in_combat' ||
                    action.reason === 'npc_not_found')) throw new Error(action.message);
                auditEvent('setback', 'quest-combat-retry-engagement', { npcId: npc.id, name: npc.name,
                    reason: action.reason, message: action.message, state: auditFrame(sdk.getState()) });
            }
        }
        await sdk.waitForTicks(2);
    }
    if (!done()) throw new Error(`Timed out fighting ${target.name}.`);
}

import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import type { NearbyNpc } from '../../../sdk/types';
import { itemNamed, journalText, prepareQuestStep, questLog, questPhase, readQuest, waitForQuestJournal, type QuestContext } from './shared';
import { questFood } from './quest-combat';

export async function executeToolkitQuest(ctx: QuestContext, quest: string, journal: number,
    body: (ctx: QuestContext) => Promise<void>, afterComplete?: (ctx: QuestContext) => Promise<void>) {
    await ctx.sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    if (readQuest(ctx, journal) === 'complete') {
        await afterComplete?.(ctx);
        questLog('quest-already-complete', { quest });
        return;
    }
    await ctx.bot.closeInterface();
    await body(ctx);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    await afterComplete?.(ctx);
    questLog('quest-complete', { quest, evidence: 'journal' });
}

export async function runToolkitQuest(quest: string, journal: number, body: (ctx: QuestContext) => Promise<void>,
    timeout: number | null = 1_800_000, afterComplete?: (ctx: QuestContext) => Promise<void>) {
    const result = await runScript(ctx => executeToolkitQuest(ctx, quest, journal, body, afterComplete),
        { printState: false, timeout: timeout ?? undefined });
    if (!result.success) {
        questLog('quest-failed', { quest, error: result.error?.message });
        process.exitCode = 1;
    }
}

export function toolkitJournal(ctx: QuestContext, journal: number, title: RegExp): Promise<string> {
    return readQuest(ctx, journal) === 'not-started' ? Promise.resolve('') : journalText(ctx, journal, title);
}

type Supply = { name: string; count: number; id?: number; stackable?: boolean };

export async function toolkitSupplies(ctx: QuestContext, supplies: readonly Supply[], options: {
    keep?: RegExp; bank?: readonly [number, number]; beforeBank?: () => Promise<void>; spareSlots?: number;
} = {}) {
    const missing = (supply: Supply) => Math.max(0, supply.count - ctx.sdk.getInventory()
        .filter(item => supply.id === undefined ? itemNamed(supply.name).test(item.name) : item.id === supply.id)
        .reduce((sum, item) => sum + item.count, 0));
    const slots = supplies.reduce((total, supply) => total + (supply.stackable
        ? Number(missing(supply) === supply.count) : missing(supply)), options.spareSlots ?? 0);
    await prepareQuestStep(ctx, { ...options, slots, withdraw: supplies });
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

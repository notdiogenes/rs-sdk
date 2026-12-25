import { defineFleetTask } from '../../fleet-task';
import type { ScriptContext } from '../../../sdk/runner';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { resolveItemSupply } from '../supply-sources';
import { questFood } from './quest-combat';
import { prepareQuestStep, changeFloor, equipQuestSword, itemNamed, journalText, lootFromNpc, questLoc, questLog, questPhase, waitForQuestJournal, readQuest, talkAt, walk } from './shared';

const quest = 'Druidic Ritual';
const journal = 7355;
const meats = [
    ['Raw bear meat', 'Enchanted bear', /^bear$/i, 3159, 3233],
    ['Raw rat meat', 'Enchanted rat', /^giant rat$/i, 3206, 3175],
    ['Raw chicken', 'Enchanted chicken', /^chicken$/i, 3228, 3298],
    ['Raw beef', 'Enchanted beef', /^cow$/i, 3243, 3295],
] as const;
const food = new RegExp(`${questFood.source}|^shrimps$`, 'i');
const keep = new RegExp(`^(?:raw (?:bear meat|rat meat|chicken|beef)|enchanted (?:bear|rat|chicken|beef)|adamant longsword)$|${food.source}`, 'i');

export async function druidicRitual(ctx: ScriptContext) {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', 'Preparing for Druidic Ritual');
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }
    const inDungeon = () => (sdk.getState()?.player?.worldZ ?? 0) >= 9700;
    const heal = async () => {
        for (let attempt = 0; attempt < 3; attempt++) {
            const player = sdk.getState()?.player;
            const item = sdk.findInventoryItem(food);
            if (!item || !player || player.isDead || player.hp > Math.max(7, Math.floor(player.maxHp * 0.6))) return;
            if (!(await bot.eatFood(item)).success) return;
        }
    };
    const dungeonExit = async () => {
        if (!inDungeon()) return;
        await heal();
        await walk(ctx, 2884, 9797, 3);
        await changeFloor(ctx, 'up', 2884, 9797);
    };
    const townExit = async () => {
        if ((sdk.getState()?.player?.level ?? 0) === 1) await changeFloor(ctx, 'down', 2898, 3428);
    };
    const kaqemeex = () => talkAt(ctx, 2924, 3486, /^kaqemeex$/i, [/in search of a quest/i, /i will try and help/i]);
    const sanfew = async () => {
        await dungeonExit();
        if (sdk.getState()?.player?.level !== 1) {
            await walk(ctx, 2898, 3428, 2);
            await changeFloor(ctx, 'up', 2898, 3428);
        }
        await talkAt(ctx, 2897, 3426, /^Sanfew$/i, [/sent to help purify/i, /i.ll do that then/i, /i.ll get on with it/i], 3_000);
        await townExit();
    };
    questPhase('druidic-start', 'Speaking to Kaqemeex at the stone circle');
    if (readQuest(ctx, journal) === 'not-started') {
        await dungeonExit();
        await townExit();
        questLog('quest-start', { quest });
        await kaqemeex();
    }
    let text = await journalText(ctx, journal, /^druidic ritual$/i);
    questPhase('druidic-sanfew-briefing', 'Asking Sanfew about the ritual');
    if (/should speak to Sanfew/i.test(text)) {
        await sanfew();
        text = await journalText(ctx, journal, /^druidic ritual$/i);
    }
    if (!/gave them to Sanfew/i.test(text)) {
        const has = (name: string) => !!sdk.findInventoryItem(itemNamed(name));
        const missing = meats.filter(([raw, charged]) => !has(charged) && !has(raw));
        if (missing.length) {
            await dungeonExit();
            await townExit();
            questPhase('druidic-gather-meats', 'Gathering raw meat for Sanfew');
            await prepareQuestStep(ctx, {
                slots: missing.length, keep,
                bank: [2946, 3369], withdraw: missing.map(([name]) => ({ name, count: 1 })),
            });
            let equipped = false;
            for (const [raw, charged, target, x, z] of missing) {
                const supply = await resolveItemSupply(ctx, {
                    name: raw, count: () => Number(has(raw) || has(charged)),
                    sources: [{ id: 'npc-drop', async acquire() {
                        if (!equipped) {
                            await equipQuestSword(ctx);
                            equipped = true;
                        }
                        reportTaskActivity(`Gathering ${raw.toLowerCase()} for Sanfew`);
                        await lootFromNpc(ctx, itemNamed(raw), target, x, z);
                    } }],
                });
                if (supply.shortage) throw new Error(`Could not gather ${raw.toLowerCase()} for Sanfew`);
            }
        }
        questPhase('druidic-enchant-meats', 'Enchanting meat at the Cauldron of Thunder');
        if (meats.some(([, charged]) => !has(charged))) {
            if (!inDungeon()) {
                await townExit();
                await walk(ctx, 2884, 3397, 2);
                await changeFloor(ctx, 'down', 2884, 3397);
            }
            await heal();
            await walk(ctx, 2888, 9831, 1);
            for (let attempt = 0; attempt < 7; attempt++) {
                const cauldron = await questLoc(ctx, /^cauldron of thunder$/i);
                if (cauldron.reachable) break;
                const door = await questLoc(ctx, /door/i, /^open$/i);
                await bot.interactLoc(door, /^open$/i);
                for (let wait = 0; wait < 20 && sdk.getState()?.player?.combat.inCombat; wait++) {
                    await heal();
                    await sdk.waitForTicks(3);
                }
                await sdk.waitForTicks(2);
            }
            for (const [raw, charged] of meats) {
                if (has(charged)) continue;
                await heal();
                const cauldron = await questLoc(ctx, /^cauldron of thunder$/i);
                await bot.useItemOnLoc(itemNamed(raw), cauldron);
                await sdk.waitForCondition(() => has(charged), 12_000);
                questLog('quest-ingredient', { quest, item: charged });
            }
            await dungeonExit();
        }
        questPhase('druidic-deliver-meats', 'Bringing the enchanted meat to Sanfew');
        await sanfew();
    }
    questPhase('druidic-report', 'Reporting back to Kaqemeex');
    await dungeonExit();
    await townExit();
    await kaqemeex();
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}

export const runFleetTask = defineFleetTask(druidicRitual, { printState: false, timeout: 1_200_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();

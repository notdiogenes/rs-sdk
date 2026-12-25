import { ensureWaterContainer } from '../supply-requirements';
import { defineFleetTask } from '../../fleet-task';
import { prepareQuestStep, changeFloor, groundItem, questLog, questPhase, waitForQuestJournal, readQuest, talk, walk } from './shared';
import { collectFlour, lumbridgeMill as mill } from './flour';

// Coordinates and the ingredient sequence are cross-checked against the
// LostHQ 2004 guide and rs2b2t/rs2b0t's cooksassistant quest definition.
const journal = 7333;
const cook = /^cook$/i;
const flour = /^pot of flour$/i;
const egg = /^egg$/i;
const milk = /^bucket of milk$/i;
const bucket = /^bucket$/i;
const cookChoices = [/what.s wrong/i, /yes,? i.ll help/i];
const keep = /^(?:pot of flour|egg|bucket of milk|pot|bucket|grain)$/i;

export const runFleetTask = defineFleetTask(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    questPhase('quest-prepare', "Preparing for Cook's Assistant");
    if (readQuest(ctx, journal) === 'complete') {
        questLog('quest-already-complete', { quest: "Cook's Assistant" });
        return;
    }
    // A previous run may have stopped inside the mill.
    const player = sdk.getState()?.player;
    const atMill = !!player && Math.max(Math.abs(player.worldX - mill.x), Math.abs(player.worldZ - mill.z)) < 10;
    if (atMill && player.level > 0) {
        while ((sdk.getState()?.player?.level ?? 0) > 0) await changeFloor(ctx, 'down', mill.x, mill.z);
    }
    const got = (item: RegExp) => !!sdk.findInventoryItem(item);
    const visitCook = async () => {
        await walk(ctx, 3209, 3215, 4);
        await talk(ctx, cook, cookChoices);
    };
    questPhase('cook-start', 'Speaking to the Lumbridge cook');
    if (readQuest(ctx, journal) === 'not-started') {
        questLog('quest-start', { quest: "Cook's Assistant" });
        await visitCook();
        await sdk.waitForCondition(s => s.questJournal?.[journal] !== 'not-started' && !!s.questJournal?.[journal], 8000);
    }
    if (readQuest(ctx, journal) === 'complete') {
        questLog('quest-complete', { quest: "Cook's Assistant", evidence: 'journal' });
        return;
    }
    questPhase('cook-mill-flour', 'Getting flour at the Lumbridge mill');
    if (!got(flour)) {
        await collectFlour(ctx, slots => prepareQuestStep(ctx, { slots, keep }));
        questLog('quest-ingredient', { item: 'Pot of flour' });
    }
    questPhase('cook-gather-egg', 'Collecting an egg for the cook');
    if (!got(egg)) {
        await prepareQuestStep(ctx, { slots: 1, keep });
        await groundItem(ctx, egg, 3227, 3300);
        questLog('quest-ingredient', { item: 'Egg' });
    }
    questPhase('cook-fetch-milk', 'Milking a cow in Lumbridge');
    if (!got(milk)) {
        await prepareQuestStep(ctx, { slots: Number(!got(bucket)), keep });
        if (!got(bucket)) await ensureWaterContainer(ctx, true);
        await walk(ctx, 3255, 3288, 5);
        const dairy = sdk.findNearbyLoc(/dairy cow/i);
        const cow = sdk.findNearbyNpc(/^(?:dairy )?cow$/i);
        if (dairy) await bot.useItemOnLoc(bucket, dairy);
        else if (cow) await bot.useItemOnNpc(bucket, cow);
        else throw new Error('No cow found inside the Lumbridge cow field');
        await sdk.waitForCondition(() => got(milk), 10_000);
        questLog('quest-ingredient', { item: 'Bucket of milk' });
    }
    questPhase('cook-deliver', 'Bringing the ingredients to the Lumbridge cook');
    await visitCook();
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest: "Cook's Assistant", evidence: 'journal' });
}, { printState: false, timeout: 900_000 }, result => {
    questLog('quest-failed', { quest: "Cook's Assistant", error: result.error?.message });
});

if (import.meta.main) await runFleetTask();

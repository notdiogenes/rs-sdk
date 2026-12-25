import { resolveItemSupply } from '../supply-sources';
import { ensureQuestCoins } from './quest-world-supplies';
import { buyQuestSupply, groundItem, changeFloor, continueDialog, prepareQuestStep, questPhase, talkAt, travel, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitFight, toolkitJournal, toolkitLoc } from './toolkit-quest';

// Plantation, customs and chest route adapted from the Stun Toolkit's q-pirates-treasure.ts.
const journal = 7341;
const rum = /^karamjan rum$/i;
const key = /^chest key$/i;
const keyId = 432;
const note = /^pirate message$/i;
const apronId = 1005;
const spade = /^spade$/i;
const spadeId = 952;
const banana = /^banana$/i;
const keep = /^(karamjan rum|chest key|pirate message|white apron|banana|spade|coins)$/i;
const frank = /^redbeard frank$/i;
const luthas = /^luthas$/i;
const luthasChoices = [/could you offer me employment/i, /the crate isn.t full yet/i, /thank you, i.ll be on my way/i];
const dig = [2999, 3383] as const;

function onIsland(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    return !!player && player.worldX >= 2800 && player.worldX < 2970 && player.worldZ >= 3000 && player.worldZ < 3190;
}

async function disembark(ctx: QuestContext, island: boolean) {
    const { bot, sdk } = ctx;
    if (sdk.getState()?.player?.level !== 1) return;
    const [x, z, id] = island ? [2956, 3144, 2082] : [3031, 3217, 2084];
    await bot.interactLoc(await toolkitLoc(ctx, x, z, [id]));
    await sdk.waitForCondition(state => state.player?.level === 0, 12_000);
}

async function leaveInn(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    if (!player || player.level !== 1 || Math.abs(player.worldX - 3223) > 10 || Math.abs(player.worldZ - 3394) > 6) return;
    await walk(ctx, 3228, 3393, 2);
    await changeFloor(ctx, 'down', 3228, 3393, 2);
}

async function groceryDoor(ctx: QuestContext, entering: boolean) {
    const { bot, sdk } = ctx;
    const inside = () => {
        const p = sdk.getState()?.player;
        return !!p && p.worldX >= 3008 && p.worldX < 3012 && p.worldZ >= 3202 && p.worldZ <= 3208;
    };
    if (inside() === entering) return;
    if (entering) await walk(ctx, 3013, 3204, 1);
    else await walk(ctx, 3011, 3204, 1);
    for (let attempt = 0; attempt < 3; attempt++) {
        const door = await toolkitLoc(ctx, 3012, 3204, [2069, 2070]);
        if (door.id === 2070) await walk(ctx, entering ? 3011 : 3012, 3204, 0);
        else await bot.interactLoc(door);
        if (await sdk.waitForCondition(() => inside() === entering, 3_500).catch(() => null)) return;
        await continueDialog(ctx, [/^no$/i]);
    }
    throw new Error('Could not get through Wydin’s storeroom door.');
}

async function fillBananaCrate(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const held = () => sdk.countInventoryItems(banana);
    for (let i = 0; i < 10; i++) {
        if (!held()) {
            await walk(ctx, 2940, 3155, 3);
            for (let attempt = 0; attempt < 12 && !held(); attempt++) {
                const pick = /^(?:search|pick(?: banana)?)$/i;
                const tree = (await sdk.scanNearbyLocs(12)).find(loc => loc.id >= 2073 && loc.id <= 2077 &&
                    loc.reachable !== false && loc.optionsWithIndex.some(option => pick.test(option.text)));
                if (tree) await bot.interactLoc(tree, pick);
                await sdk.waitForTicks(4);
            }
            if (!held()) throw new Error('No banana picked from the plantation after trying its trees.');
        }
        await travel(ctx, 2942, 3151, 0);
        const before = held();
        const tick = sdk.getState()?.tick ?? 0;
        await bot.useItemOnLoc(banana, await toolkitLoc(ctx, 2943, 3151, [2072]));
        await continueDialog(ctx);
        if (held() === before) {
            if (sdk.getState()?.gameMessages.some(message => message.tick >= tick && /crate is already full/i.test(message.text))) return;
            throw new Error('Luthas’s crate did not accept a banana.');
        }
    }
}

async function speakToLuthas(ctx: QuestContext) {
    await talkAt(ctx, 2939, 3154, luthas, luthasChoices);
    // The pay-and-ship dialogue temporarily closes before offering another job.
    await ctx.sdk.waitForTicks(5);
    await continueDialog(ctx, luthasChoices);
}

async function earnIslandCoins(ctx: QuestContext, amount: number) {
    const held = () => ctx.sdk.countInventoryItems(/^coins$/i);
    if (held() >= amount) return;
    questPhase('pirates-treasure-island-coins', 'Earning coins by filling banana crates for Luthas');
    for (let trip = 0; trip < 3 && held() < amount; trip++) {
        await speakToLuthas(ctx);
        if (held() >= amount) return;
        await speakToLuthas(ctx);
        await fillBananaCrate(ctx);
        await speakToLuthas(ctx);
    }
    if (held() < amount) throw new Error(`Still need ${amount - held()} coins after working at the Karamja plantation.`);
}

async function prepareApron(ctx: QuestContext) {
    const { sdk } = ctx;
    const wearOrCarry = () => Number(sdk.getEquipment().some(item => item.id === apronId) ||
        sdk.getInventory().some(item => item.id === apronId));
    if (wearOrCarry()) return;
    questPhase('pirates-treasure-apron', 'Getting a white apron for Wydin’s storeroom');
    const result = await resolveItemSupply(ctx, {
        name: 'White apron', itemId: apronId, count: wearOrCarry,
        sources: [
            { id: 'bank', acquire: () => prepareQuestStep(ctx, { keep, withdraw: [{ id: apronId, name: 'White apron', count: 1 }] }) },
            { id: 'thessalia', acquire: async () => {
                await ensureQuestCoins(ctx, 10, { keep });
                await walk(ctx, 3204, 3417, 3);
                for (let attempt = 0; attempt < 3 && !wearOrCarry(); attempt++) {
                    try {
                        await buyQuestSupply(ctx, /^thessalia$/i, 'White apron', 10);
                    } catch (error) {
                        if (attempt === 2 || !(error instanceof Error) || !/unavailable from the NPC shop/i.test(error.message)) throw error;
                        await sdk.waitForTicks(100);
                    }
                }
            } },
        ],
    });
    if (result.shortage) throw new Error('A white apron is required to enter Wydin’s storeroom.');
}

async function recoverChestKey(ctx: QuestContext) {
    const count = () => Number(ctx.sdk.getInventory().some(item => item.id === keyId));
    const result = await resolveItemSupply(ctx, {
        name: 'Chest key', itemId: keyId, count,
        sources: [
            { id: 'bank', acquire: () => prepareQuestStep(ctx, {
                keep, withdraw: [{ id: keyId, name: 'Chest key', count: 1 }], beforeBank: () => leaveInn(ctx),
            }) },
            { id: 'redbeard-frank', acquire: async () => {
                try {
                    await talkAt(ctx, 3053, 3250, frank);
                } catch (error) {
                    if (!count()) throw error;
                    await ctx.bot.closeInterface();
                }
            } },
        ],
    });
    if (result.shortage) throw new Error('Could not recover Hector’s chest key.');
}

async function prepareSpade(ctx: QuestContext) {
    const count = () => Number(ctx.sdk.getInventory().some(item => item.id === spadeId));
    const bank = () => prepareQuestStep(ctx, { keep, slots: 3, withdraw: [{ id: spadeId, name: 'Spade', count: 1 }] });
    if (count()) {
        await bank(); // Make room for the treasure even when a spade is already carried.
        return;
    }
    const result = await resolveItemSupply(ctx, {
        name: 'Spade', itemId: spadeId, count,
        sources: [
            { id: 'bank', acquire: bank },
            { id: 'falador-spade', acquire: async () => {
                questPhase('pirates-treasure-spade', 'Picking up a spade near Falador Park');
                await travel(ctx, 2982, 3369, 0);
                await groundItem(ctx, spade, 2981, 3369);
            }, recover: error => error instanceof Error && (error.message.startsWith('Could not travel to 2982, 3369') ||
                error.message === `Could not find ${spade} near 2981, 3369`) },
            { id: 'manor-spade', acquire: () => groundItem(ctx, spade, 3120, 3359) },
        ],
    });
    if (result.shortage) throw new Error('A spade is required to dig up the treasure.');
}

export const runFleetTask = defineToolkitQuest("Pirate's Treasure", journal, async ctx => {
    const { bot, sdk } = ctx;
    const has = (item: RegExp) => !!sdk.findInventoryItem(item);
    const inStore = () => {
        const p = sdk.getState()?.player;
        return !!p && p.worldX >= 3008 && p.worldX < 3012 && p.worldZ >= 3202 && p.worldZ <= 3208;
    };
    const page = () => toolkitJournal(ctx, journal, /^pirate.s treasure$/i);
    let text = await page();
    const rumDelivered = /given the rum to Redbeard Frank/i;
    const crateShipped = /crate has been shipped to Wydin.s store/i;
    const noteRead = /Saradomin points to the X/i;
    if (!noteRead.test(text) && !has(key) && !has(note) && !rumDelivered.test(text) && !has(rum)) {
        questPhase('pirates-treasure-supplies', 'Checking supplies for Port Sarim and Karamja');
        if (!onIsland(ctx) && !inStore()) {
            await prepareQuestStep(ctx, { keep, slots: 2, beforeBank: () => leaveInn(ctx) });
        }
        if (!text) {
            questPhase('pirates-treasure-start', 'Asking Redbeard Frank about treasure');
            await talkAt(ctx, 3053, 3250, frank, [/i.m in search of treasure/i]);
        }
    }

    if (!noteRead.test(text) && !has(note) && !has(key) && !rumDelivered.test(text)) {
        const returnedRum = /I should take it to Redbeard Frank/i.test(text);
        if (!returnedRum && !crateShipped.test(text) && !/access to the back room.*rum is hidden/i.test(text)) {
            questPhase('pirates-treasure-karamja', 'Traveling to the Karamja banana plantation');
            if (!onIsland(ctx)) {
                await ensureQuestCoins(ctx, 60, { keep, beforeBank: () => leaveInn(ctx) });
                await talkAt(ctx, 3028, 3218, /^(captain tobias|seaman lorris|seaman thresnor)$/i, [/^yes please\.$/i]);
                await sdk.waitForCondition(() => onIsland(ctx), 30_000);
            }
            await disembark(ctx, true);
            text = await page();
            if (!/filled it with bananas/i.test(text)) {
                await speakToLuthas(ctx);
                text = await page();
                if (!/hidden my rum in the crate/i.test(text)) {
                    questPhase('pirates-treasure-rum', 'Buying rum from Zambo and packing it into the crate');
                    if (!has(rum)) {
                        await earnIslandCoins(ctx, 30);
                        await speakToLuthas(ctx);
                        for (let attempt = 0; attempt < 3 && !has(rum); attempt++) {
                            await walk(ctx, 2925, 3143, 3);
                            try {
                                await buyQuestSupply(ctx, /^zambo$/i, 'Karamjan rum', 60);
                            } catch (error) {
                                if (attempt === 2 || !(error instanceof Error) || !/unavailable from the NPC shop/i.test(error.message)) throw error;
                                await sdk.waitForTicks(100);
                            }
                        }
                    }
                    await travel(ctx, 2942, 3151, 0);
                    await bot.useItemOnLoc(rum, await toolkitLoc(ctx, 2943, 3151, [2072]));
                    await continueDialog(ctx);
                    if (!(await page()).match(/hidden my rum in the crate/i)) throw new Error('The rum was not packed in Luthas’s crate.');
                }
                questPhase('pirates-treasure-bananas', 'Filling Luthas’s crate with bananas');
                await fillBananaCrate(ctx);
            }
            questPhase('pirates-treasure-ship-crate', 'Having Luthas ship the crate to Port Sarim');
            await speakToLuthas(ctx);
            text = await page();
            if (!crateShipped.test(text)) throw new Error('Luthas did not ship the rum to Port Sarim.');
        }

        if (!returnedRum) {
            if (onIsland(ctx)) {
                await earnIslandCoins(ctx, 30);
                questPhase('pirates-treasure-boat', 'Sailing back to Port Sarim through customs');
                await talkAt(ctx, 2954, 3146, /^customs officer$/i, [/can i journey on this ship/i, /search away/i, /^ok\.$/i]);
                await sdk.waitForCondition(() => !onIsland(ctx), 30_000);
            }
            if ((sdk.getState()?.player?.worldZ ?? 0) < 3230) await disembark(ctx, false);
            questPhase('pirates-treasure-store', 'Collecting the rum from Wydin’s storeroom');
            await prepareApron(ctx);
            if (!/taken a job at Wydin.s store/i.test(text)) {
                await talkAt(ctx, 3014, 3204, /^wydin$/i, [/can i get a job here/i, /no, it.s a complete mess/i]);
            }
            if (!sdk.getEquipment().some(item => item.id === apronId)) {
                const apron = sdk.getInventory().find(item => item.id === apronId);
                if (!apron) throw new Error('A white apron is required to enter Wydin’s storeroom.');
                const action = await bot.equipItem(apron);
                if (!action.success) throw new Error(action.message);
            }
            if (!inStore()) await groceryDoor(ctx, true);
            await walk(ctx, 3009, 3207, 1);
            await bot.interactLoc(await toolkitLoc(ctx, 3009, 3207, [2071]));
            await sdk.waitForCondition(() => has(rum), 10_000);
            await continueDialog(ctx, [/^no$/i]);
        }
        if (inStore()) await groceryDoor(ctx, false);
        questPhase('pirates-treasure-key', 'Exchanging the rum for Hector’s chest key');
        await talkAt(ctx, 3053, 3250, frank, [/ok thanks, i.ll go and get it/i]);
        if (!has(key)) throw new Error('Redbeard Frank did not provide the chest key.');
    }

    if (!noteRead.test(text) && !has(note)) {
        await recoverChestKey(ctx);
        questPhase('pirates-treasure-chest', 'Unlocking Hector’s chest upstairs at the Blue Moon Inn');
        if (sdk.getState()?.player?.level === 0) {
            await walk(ctx, 3226, 3394, 1);
            await changeFloor(ctx, 'up', 3227, 3393, 2);
        }
        await walk(ctx, 3218, 3395, 1);
        await bot.useItemOnLoc(key, await toolkitLoc(ctx, 3218, 3396, [2079]));
        await sdk.waitForCondition(() => has(note), 12_000);
    }
    const message = sdk.findInventoryItem(note);
    if (!noteRead.test(text) && message) {
        questPhase('pirates-treasure-read', 'Reading Hector’s note for the Falador dig spot');
        const action = await sdk.sendUseItem(message.slot, 1);
        if (!action.success) throw new Error(action.message);
        await sdk.waitForCondition(state => !!state.interface?.isOpen, 6_000);
        await bot.closeInterface();
    }

    await leaveInn(ctx);
    await prepareSpade(ctx);
    questPhase('pirates-treasure-dig', 'Digging up the treasure in Falador Park');
    await walk(ctx, ...dig, 0);
    const gardener = sdk.getNearbyNpcs().find(npc => npc.id === 1217 && npc.distance <= 10);
    if (gardener) await toolkitFight(ctx, gardener);
    await walk(ctx, ...dig, 0);
    const diggingTool = sdk.getInventory().find(item => item.id === spadeId);
    if (!diggingTool) throw new Error('A spade is required to dig up the treasure.');
    const dug = await sdk.sendUseItem(diggingTool.slot, 1);
    if (!dug.success) throw new Error(dug.message);
    await continueDialog(ctx);
}, 2_700_000);

if (import.meta.main) await runFleetTask();

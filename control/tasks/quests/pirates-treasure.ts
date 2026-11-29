import { buyQuestSupply, changeFloor, continueDialog, prepareQuestStep, questPhase, talkAt, walk, type QuestContext } from './shared';
import { runToolkitQuest, toolkitFight, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';

// Plantation, customs and chest route adapted from the Stun Toolkit's q-pirates-treasure.ts.
const journal = 7341;
const rum = /^karamjan rum$/i;
const key = /^chest key$/i;
const note = /^pirate message$/i;
const apron = /^white apron$/i;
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

await runToolkitQuest("Pirate's Treasure", journal, async ctx => {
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
            const sent = crateShipped.test(text);
            await toolkitSupplies(ctx, [
                ...(!sent ? [{ name: 'Coins', count: 90, stackable: true }] : []),
                ...(!sdk.findEquipmentItem(apron) ? [{ name: 'White apron', count: 1 }] : []),
                { name: 'Spade', count: 1 },
            ], { keep, spareSlots: 1, beforeBank: () => leaveInn(ctx) });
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
                await talkAt(ctx, 3028, 3218, /^(captain tobias|seaman lorris|seaman thresnor)$/i, [/^yes please\.$/i]);
                await sdk.waitForCondition(() => onIsland(ctx), 30_000);
            }
            await disembark(ctx, true);
            text = await page();
            if (!/filled it with bananas/i.test(text)) {
                await talkAt(ctx, 2939, 3154, luthas, luthasChoices);
                text = await page();
                if (!/hidden my rum in the crate/i.test(text)) {
                    questPhase('pirates-treasure-rum', 'Buying rum from Zambo and packing it into the crate');
                    if (!has(rum)) {
                        await walk(ctx, 2925, 3143, 3);
                        await buyQuestSupply(ctx, /^zambo$/i, 'Karamjan rum', 60);
                    }
                    await walk(ctx, 2943, 3151, 2);
                    await bot.useItemOnLoc(rum, await toolkitLoc(ctx, 2943, 3151, [2072]));
                    await continueDialog(ctx);
                    if (!(await page()).match(/hidden my rum in the crate/i)) throw new Error('The rum was not packed in Luthas’s crate.');
                }
                questPhase('pirates-treasure-bananas', 'Filling Luthas’s crate with bananas');
                for (let i = 0; i < 10; i++) {
                    if (/filled it with bananas/i.test(await page())) break;
                    if (!has(banana)) {
                        await walk(ctx, 2940, 3155, 3);
                        const tree = (await sdk.scanNearbyLocs(12)).find(loc => /banana/i.test(loc.name) &&
                            loc.reachable !== false && loc.optionsWithIndex.some(option => /pick/i.test(option.text)));
                        if (!tree) throw new Error('No reachable banana tree has fruit.');
                        await bot.interactLoc(tree, /pick/i);
                        await sdk.waitForCondition(() => has(banana), 6_000);
                    }
                    await walk(ctx, 2943, 3151, 2);
                    await bot.useItemOnLoc(banana, await toolkitLoc(ctx, 2943, 3151, [2072]));
                    await continueDialog(ctx);
                    if (i === 9 && !/filled it with bananas/i.test(await page())) throw new Error('Luthas’s crate is not yet full.');
                }
            }
            questPhase('pirates-treasure-ship-crate', 'Having Luthas ship the crate to Port Sarim');
            await talkAt(ctx, 2939, 3154, luthas, luthasChoices);
            text = await page();
            if (!crateShipped.test(text)) throw new Error('Luthas did not ship the rum to Port Sarim.');
        }

        if (!returnedRum) {
            if (onIsland(ctx)) {
                questPhase('pirates-treasure-boat', 'Sailing back to Port Sarim through customs');
                await talkAt(ctx, 2954, 3146, /^customs officer$/i, [/can i journey on this ship/i, /search away/i, /^ok\.$/i]);
                await sdk.waitForCondition(() => !onIsland(ctx), 30_000);
            }
            if ((sdk.getState()?.player?.worldZ ?? 0) < 3230) await disembark(ctx, false);
            questPhase('pirates-treasure-store', 'Collecting the rum from Wydin’s storeroom');
            if (!/taken a job at Wydin.s store/i.test(text)) {
                await talkAt(ctx, 3014, 3204, /^wydin$/i, [/can i get a job here/i, /no, it.s a complete mess/i]);
            }
            if (!sdk.findEquipmentItem(apron)) {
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
        if (!has(key)) {
            await prepareQuestStep(ctx, { keep, withdraw: [{ name: 'Chest key', count: 1 }], beforeBank: () => leaveInn(ctx) });
            if (!has(key)) {
                try {
                    await talkAt(ctx, 3053, 3250, frank);
                } catch (error) {
                    if (!has(key)) throw error;
                    await bot.closeInterface();
                }
            }
        }
        if (!has(key)) throw new Error('Could not recover Hector’s chest key.');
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
    await toolkitSupplies(ctx, [{ name: 'Spade', count: 1 }], { keep, spareSlots: 2 });
    questPhase('pirates-treasure-dig', 'Digging up the treasure in Falador Park');
    await walk(ctx, ...dig, 0);
    const gardener = sdk.getNearbyNpcs().find(npc => npc.id === 1217 && npc.distance <= 10);
    if (gardener) await toolkitFight(ctx, gardener);
    await walk(ctx, ...dig, 0);
    const spade = sdk.findInventoryItem(/^spade$/i);
    if (!spade) throw new Error('A spade is required to dig up the treasure.');
    const dug = await sdk.sendUseItem(spade.slot, 1);
    if (!dug.success) throw new Error(dug.message);
    await continueDialog(ctx);
});

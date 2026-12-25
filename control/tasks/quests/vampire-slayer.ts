import { defineFleetTask } from '../../fleet-task';
import { ensureCoins } from '../coin-supply';
import { buyShopSupply } from '../shop-supply';
import { resolveItemSupply } from '../supply-sources';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood, questFoodSupplies, questSkill } from './quest-combat';
import { journalText, prepareQuestStep, changeFloor, equipQuestSword, questLoc, questLog, questPhase, waitForQuestJournal, readQuest, talkAt, travel, walk } from './shared';

const quest = 'Vampire Slayer';
const journal = 7347;
const stake = /^stake$/i;
const hammer = /^hammer$/i;
const beer = /^beer$/i;
const garlic = /^garlic$/i;
const keep = new RegExp(`^(?:stake|hammer|beer|coins|garlic|.* sword|.* longsword)$|${questFood.source}`, 'i');
const countDraynor = { name: 'Count Draynor', hitpoints: 25, incomingHit: 3, meleeLevel: 1, minimumFood: 2 };

export const runFleetTask = defineFleetTask(async ctx => {
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', 'Preparing for Vampire Slayer');
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }
    const leaveCrypt = async () => {
        if ((sdk.getState()?.player?.worldZ ?? 0) >= 9700) {
            await walk(ctx, 3077, 9768, 2);
            await changeFloor(ctx, 'up', 3077, 9768);
        }
    };
    const has = (item: RegExp) => !!sdk.findInventoryItem(item);
    const inCrypt = () => (sdk.getState()?.player?.worldZ ?? 0) >= 9700;
    questPhase('vampire-prepare', 'Preparing to hunt Count Draynor');
    if (readQuest(ctx, journal) === 'not-started') {
        await leaveCrypt();
        questLog('quest-start', { quest });
        await talkAt(ctx, 3098, 3268, /^morgan$/i, [/up for an adventure/i]);
    }
    if (!has(stake) || !has(hammer)) {
        const coinsNeeded = (has(hammer) ? 0 : 8) + (!has(stake) && !has(beer) ? 2 : 0);
        await leaveCrypt();
        questPhase('vampire-gather-gear', 'Gathering a stake and hammer');
        let checkedBank = false;
        const bank = { id: 'bank', unavailable: () => checkedBank ? 'Combined loadout already checked' : undefined,
            acquire: async () => {
                await prepareQuestStep(ctx, {
                    slots: Number(!has(hammer)) + Number(!has(stake) && !has(beer)) + Number(coinsNeeded > 0 && !has(/^coins$/i)),
                    keep, withdraw: [{ name: 'Hammer', id: 2347, count: 1 }, { name: 'Stake', count: 1 }, { name: 'Coins', count: coinsNeeded }],
                });
                checkedBank = true;
            } };
        await resolveItemSupply(ctx, { name: 'Hammer', itemId: 2347, count: () => Number(has(hammer)), sources: [
            bank, { id: 'varrock-general-store', acquire: async () => {
                await buyShopSupply(ctx, { id: 'varrock-general-store', npc: /^shop (?:keeper|assistant)$/i, tile: [3218, 3415], itemId: 2347 },
                    () => Number(!has(hammer)), { maxUnitPrice: 8, fund: target => ensureCoins(ctx, target, { keep }) });
            } },
        ] });
        const stakeSupply = await resolveItemSupply(ctx, { name: 'Stake', count: () => Number(has(stake)), sources: [
            bank, { id: 'dr-harlow', acquire: async () => {
                if (!has(beer)) await ensureCoins(ctx, 2, { keep, slots: 1 + Number(!has(/^coins$/i)) });
                await walk(ctx, 3277, 3490, 3);
                if (!has(beer)) await talkAt(ctx, 3277, 3490, /^bartender$/i, [/i.ll have a beer please/i]);
                if (!has(beer)) throw new Error('The Jolly Boar bartender did not provide beer');
                for (let attempt = 0; attempt < 2 && !has(stake); attempt++) {
                    await talkAt(ctx, 3277, 3492, /^dr\.? harlow$/i, [/morgan needs your help/i, /^ok mate/i]);
                }
                if (has(stake)) {
                    questLog('quest-ingredient', { quest, item: 'Stake' });
                    // Read at the end of dialogue, before travelling. A missing
                    // journal page must not turn a successful supply into a retry.
                    await journalText(ctx, journal, /^vampire slayer$/i).catch(() => undefined);
                }
            } },
        ] });
        if (stakeSupply.shortage) throw new Error('Dr Harlow did not provide a stake');
    }
    await equipQuestSword(ctx);
    const sword = !sdk.findEquipmentItem(/sword$/i) && sdk.findInventoryItem(/^bronze sword$/i);
    if (sword) await bot.equipItem(sword);
    if (!has(garlic)) {
        await leaveCrypt();
        questPhase('vampire-gather-garlic', 'Collecting garlic from Morgan’s cupboard');
        await prepareQuestStep(ctx, { slots: 1, keep });
        await travel(ctx, 3097, 3268, 0, 1);
        for (let attempt = 0; attempt < 4 && !has(garlic); attempt++) {
            const cupboard = (await sdk.scanNearbyLocs(5)).find(loc => loc.id === 2612 || loc.id === 2613);
            if (cupboard) await bot.interactLoc(cupboard, cupboard.id === 2612 ? /^open$/i : /^search$/i);
            await sdk.waitForTicks(3);
        }
        if (!has(garlic)) throw new Error('Could not collect garlic from Morgan’s cupboard');
        await changeFloor(ctx, 'down', 3100, 3266, 1);
    }
    const defence = questSkill(ctx, 'Defence');
    const foodNeeded = countDraynor.minimumFood + (defence < 35 ? 4 : defence < 60 ? 2 : 0);
    if (sdk.countInventoryItems(questFood) < foodNeeded) {
        await leaveCrypt();
        await prepareQuestStep(ctx, {
            keep, slots: foodNeeded - sdk.countInventoryItems(questFood),
            withdraw: questFoodSupplies.map(({ name }) => ({ name, count: foodNeeded })),
        });
    }
    const plan = planQuestFight(ctx, countDraynor);
    if (!inCrypt()) {
        questPhase('vampire-enter-crypt', "Entering Count Draynor's crypt");
        await walk(ctx, 3115, 3357, 2);
        await changeFloor(ctx, 'down', 3115, 3357);
        await walk(ctx, 3077, 9774, 2);
    }
    questPhase('vampire-fight', 'Fighting Count Draynor');
    for (let attempt = 0; attempt < 10 && readQuest(ctx, journal) !== 'complete'; attempt++) {
        const state = sdk.getState();
        const count = state && availableQuestTarget(state, 757);
        if (count) {
            await fightQuestNpc(ctx, count, countDraynor, plan, {
                retreat: leaveCrypt, won: () => readQuest(ctx, journal) === 'complete',
            });
            await sdk.waitForCondition(s => s.questJournal?.[journal] === 'complete', 4000).catch(() => null);
        } else {
            const closed = await questLoc(ctx, /coffin/i, /^open$/i).catch(() => null);
            if (closed) await bot.interactLoc(closed, /^open$/i);
            await sdk.waitForTicks(5);
        }
    }
    await waitForQuestJournal(ctx, journal, 'complete', 6000);
    questPhase('vampire-exit', "Leaving Count Draynor's crypt");
    await bot.closeInterface();
    await leaveCrypt();
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 1_200_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();

import { auditEnabled, auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { defineFleetTask } from '../../fleet-task';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { prepareQuestStep, buyQuestSupply, changeFloor, continueDialog, equipQuestSword, groundItem, journalText, questLog, questPhase, waitForQuestJournal, readQuest, talkAt, walk, type QuestContext } from './shared';

const quest = "Witch's House";
const journal = 7351;
const keep = /^(?:leather gloves|cheese|door key|magnet|diary|key|ball|adamant longsword|coins)$/i;

async function locById({ sdk }: QuestContext, id: number) {
    const loc = (await sdk.scanNearbyLocs(10)).find(candidate => candidate.id === id);
    if (!loc) throw new Error(`Witch's House location ${id} was not in view`);
    return loc;
}

export const runFleetTask = defineFleetTask(async ctx => {
    const { bot, sdk } = ctx;
    reportTaskActivity("Preparing for the Witch's House quest");
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', "Checking the Witch's House quest journal");
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', "Preparing to enter the Witch's House");
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }
    const has = (id: number) => sdk.getInventory().find(item => item.id === id);
    const boy = () => talkAt(ctx, 2928, 3456, /^boy$/i, [/what.s the matter/i, /i.ll see what i can do/i]);
    const descendDiary = async () => { if ((sdk.getState()?.player?.level ?? 0) === 1) await changeFloor(ctx, 'down', 2906, 3470); };
    const openCellarGate = async () => {
        const gate = (await sdk.scanNearbyLocs(6)).find(loc => (loc.id === 2865 || loc.id === 2866)
            && loc.optionsWithIndex.some(option => /^open$/i.test(option.text)));
        if (gate) {
            await bot.interactLoc(gate, /^open$/i);
            await sdk.waitForTicks(3);
        }
    };
    const exitCellar = async () => {
        if ((sdk.getState()?.player?.worldZ ?? 0) >= 9800) {
            if ((sdk.getState()?.player?.worldX ?? 0) < 2903) {
                await walk(ctx, 2901, 9873, 0);
                await openCellarGate();
            }
            await walk(ctx, 2907, 9876, 2); await changeFloor(ctx, 'up', 2907, 9876);
        }
    };
    await exitCellar();
    await descendDiary();
    questPhase('witch-meet-boy', "Checking on the boy outside the Witch's House");
    if (readQuest(ctx, journal) === 'not-started') { questLog('quest-start', { quest }); await boy(); }
    const textAtStart = has(2407) ? '' : await journalText(ctx, journal, /^witch.s house$/i);
    const defeated = /shapeshifter.*dead/i.test(textAtStart);
    if (defeated && !has(2407)) {
        reportTaskActivity("Looking for the boy's ball after the fight");
        const nearbyBall = sdk.getInventory().length < 28
            ? (await sdk.scanGroundItems(8)).find(item => item.id === 2407 && item.reachable === true) : undefined;
        if (nearbyBall) await bot.pickupItem(nearbyBall);
        if (!has(2407)) await prepareQuestStep(ctx, { slots: 1, keep, withdraw: [{ name: 'Ball', count: 1 }], bank: [2946, 3369] });
    }
    if (has(2407)) {
        reportTaskActivity('Returning the ball to the boy');
        await boy();
    } else {
        let text = textAtStart;
        const unlocked = () => /unlock the back door|shapeshifter.*dead/i.test(text);
        questPhase('witch-gather-supplies', "Gathering supplies for the Witch's House");
        if (!unlocked() && !has(2410) && /i have found a magnet/i.test(text)) {
            await prepareQuestStep(ctx, { slots: 1, keep, withdraw: [{ name: 'Magnet', count: 1 }], bank: [2946, 3369] });
        }
        const needsGloves = !unlocked() && !has(2410) && !has(1059) && !sdk.getEquipment().some(i => i.id === 1059);
        const needsCheese = !unlocked() && !has(1985);
        const coins = (needsGloves ? 12 : 0) + (needsCheese ? 8 : 0);
        const frontKey = Number(!has(2409));
        const supplies = frontKey + Number(needsGloves) + Number(needsCheese) + Number(!unlocked() && !has(2410));
        const gardenSlots = frontKey + Number(!defeated && !has(2408)) + Number(!defeated && !has(2411)) + 1;
        await prepareQuestStep(ctx, {
            slots: Math.max(supplies, gardenSlots) + Number(coins > 0 && !sdk.findInventoryItem(/^coins$/i)), keep,
            withdraw: coins ? [{ name: 'Coins', count: coins }] : [], bank: [2946, 3369],
        });
        if (!unlocked()) {
            if (needsGloves) {
                await walk(ctx, 3204, 3417, 3);
                await buyQuestSupply(ctx, /^thessalia$/i, 'Leather gloves', 12);
            }
            if (needsCheese) {
                await walk(ctx, 3014, 3204, 3);
                await buyQuestSupply(ctx, /^wydin$/i, 'Cheese', 8);
            }
        }
        const enterHouse = async () => {
            await walk(ctx, 2899, 3474, 1);
            if (!has(2409)) {
                await bot.interactLoc(await locById(ctx, 2867), 1);
                await continueDialog(ctx);
                if (!has(2409)) throw new Error('Could not find the key under the pot');
            }
            await bot.useItemOnLoc(has(2409)!, await locById(ctx, 2861));
            await walk(ctx, 2904, 3472, 1);
        };
        questPhase('witch-enter-house', "Entering the Witch's House");
        await enterHouse();
        if (!unlocked()) {
            questPhase('witch-get-magnet');
            if (!has(2410)) {
                reportTaskActivity('Searching the cellar for the magnet');
                if (!sdk.getEquipment().some(i => i.id === 1059)) await bot.equipItem(/^leather gloves$/i);
                await walk(ctx, 2907, 3476, 2);
                await changeFloor(ctx, 'down', 2907, 3476);
                await walk(ctx, 2903, 9873, 0);
                await openCellarGate();
                await walk(ctx, 2899, 9873, 1);
                for (let attempt = 0; attempt < 6 && !has(2410); attempt++) {
                    const cupboard = (await sdk.scanNearbyLocs(6)).find(loc => loc.id === 2868 || loc.id === 2869);
                    if (cupboard) {
                        await bot.interactLoc(cupboard, cupboard.id === 2868 ? /^open$/i : /^search$/i);
                        if (cupboard.id === 2869) await continueDialog(ctx);
                    }
                    await sdk.waitForTicks(3);
                }
                if (!has(2410)) throw new Error('The cupboard did not yield a magnet');
                await exitCellar();
            }
            questPhase('witch-unlock-garden', 'Using the mouse to unlock the garden door');
            await walk(ctx, 2902, 3466, 1);
            await bot.useItemOnLoc(/^cheese$/i, await locById(ctx, 2870));
            await continueDialog(ctx);
            const mouse = sdk.getNearbyNpcs().find(n => n.id === 901);
            if (!mouse) throw new Error('The mouse did not appear at the mouse hole');
            await bot.useItemOnNpc(/^magnet$/i, mouse);
            await continueDialog(ctx);
            text = await journalText(ctx, journal, /^witch.s house$/i);
            if (!unlocked()) throw new Error('The journal did not confirm the garden door was unlocked');
        }
        if (!defeated) {
            questPhase('witch-read-diary', "Reading the witch's diary before entering the garden");
            if (!has(2408)) {
                await walk(ctx, 2906, 3469, 2); await changeFloor(ctx, 'up', 2906, 3469);
                await groundItem(ctx, /^diary$/i, 2900, 3473);
                await descendDiary();
            }
            const diary = has(2408);
            if (!diary) throw new Error('Missing the Witch’s diary');
            await sdk.sendUseItem(diary.slot, diary.optionsWithIndex?.find(o => /^read$/i.test(o.text))?.opIndex ?? 1);
            await sdk.waitForTicks(2);
            await bot.closeInterface();
            await equipQuestSword(ctx);
        }

        const caught = () => {
            const p = sdk.getState()?.player;
            return !!p && p.worldX >= 2927 && p.worldX <= 2931 && p.worldZ >= 3454 && p.worldZ <= 3457;
        };
        const garden = async () => {
            await walk(ctx, 2902, 3466, 1);
            await bot.interactLoc(await locById(ctx, 2862), /^open$/i);
            await walk(ctx, 2901, 3465, 0);
        };
        const gardenState = () => {
            const witch = sdk.getNearbyNpcs().find(npc => npc.name.toLowerCase() === 'witch');
            return { ...auditFrame(sdk.getState()), witch: witch && { id: witch.id, x: witch.x, z: witch.z } };
        };
        const gardenRoute = async (points: Array<[number, number]>) => {
            for (const [x,z] of points) {
                if (caught()) throw new Error('The witch spotted A Pirate in the garden');
                const before = auditEnabled ? gardenState() : undefined;
                const began = performance.now();
                let arrived = false;
                try {
                    await walk(ctx, x, z, 0);
                    arrived = true;
                } finally {
                    if (auditEnabled) auditEvent('check', 'garden-leg', {
                        outcome: arrived && !caught() ? 'complete' : 'failed', destination: { x, z },
                        elapsedMs: Math.round(performance.now() - began), before, after: gardenState(),
                    });
                }
            }
        };
        for (let attempt=0; attempt<5 && !has(2407); attempt++) {
            try {
                if (caught()) {
                    reportTaskActivity("Returning to the Witch's House to try the garden again");
                    await enterHouse();
                }
                questPhase('garden-crossing', { strategy: 'direct-waypoints' }, "Crossing the witch's garden toward the shed");
                auditEvent('milestone', 'garden-attempt', { attempt: attempt + 1, strategy: 'direct-waypoints' });
                await garden();
                await gardenRoute([[2901,3460],[2933,3460],[2933,3466]]);
                if (!defeated && !has(2411)) {
                    reportTaskActivity('Checking the garden fountain for the shed key');
                    await gardenRoute([[2912,3466],[2912,3467],[2911,3469]]);
                    await bot.interactLoc(await locById(ctx, 2864), /^check$/i);
                    await continueDialog(ctx);
                    if (!has(2411)) throw new Error('The fountain did not yield the shed key');
                    await gardenRoute([[2912,3467],[2912,3466],[2933,3466]]);
                }
                await gardenRoute([[2933,3463]]);
                auditEvent('milestone', 'garden-crossed', { attempt: attempt + 1, strategy: 'direct-waypoints' });
                questPhase('shed-fight', defeated ? "Recovering the boy's ball from the shed" : "Fighting the Witch's experiment in the shed");
                const shed = await locById(ctx, 2863);
                if (defeated) await bot.interactLoc(shed, /^open$/i);
                else await bot.useItemOnLoc(has(2411)!, shed);
                for (let fight=0; fight<28 && !has(2407); fight++) {
                    const player = sdk.getState()?.player;
                    if (player?.isDead || (player?.hp ?? 0) < 20) throw new Error('Too little Hitpoints to continue the experiment fight');
                    const npc = sdk.getNearbyNpcs().find(candidate => candidate.id >= 897 && candidate.id <= 900);
                    if (npc && !defeated && !player?.combat.inCombat) await bot.attack(npc);
                    else if (!npc) {
                        const ball = (await sdk.scanGroundItems(10)).find(item => item.id === 2407);
                        if (ball) await bot.pickupItem(ball);
                        await continueDialog(ctx);
                    }
                    await sdk.waitForTicks(4);
                }
                if (!has(2407)) throw new Error('The experiment fight did not yield the boy’s ball');
            } catch (error) {
                if (!caught()) throw error;
                questPhase('garden-crossing', "Preparing to retry the crossing through the witch's garden");
                auditEvent('setback', 'witch-caught', { attempt: attempt + 1, strategy: 'direct-waypoints', after: auditFrame(sdk.getState()) });
                if (attempt === 4) throw error;
                questLog('quest-retry', { quest, reason: 'Witch spotted the bot' });
            }
        }
        reportTaskActivity('Returning the ball to the boy');
        await boy();
    }
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 1_200_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();

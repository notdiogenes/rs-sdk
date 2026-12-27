// Walking route adapted from rs-stun-toolkit q-waterfall.ts. See STUN-LICENSE.md.
import { continueDialog, prepareQuestStep, questPhase, readQuest, talkAt, type QuestContext } from './shared';
import { defineRecoverableToolkitQuest, settleQuestReward, toolkitJournal } from './toolkit-quest';
import { journalEvidence } from '../../quest-progress';
import { routeActions } from './route-actions';

const journal = 7350;
const rope = { name: 'Rope', id: 954, count: 1 };
const pillars = [[2562,9910], [2562,9912], [2562,9914], [2569,9914], [2569,9912], [2569,9910]] as const;
const runes = [556,557,555].map((id,i) => ({ name: ['Air','Earth','Water'][i] + ' rune', id, count: 6, stackable: true }));
const pebble = { id: 294, name: "Glarial's pebble", count: 1 };
const relics = [{ id: 295, name: "Glarial's amulet", count: 1 }, { id: 296, name: "Glarial's urn", count: 1 }];
const protectedItems = [292,293,294,295,296,298,385];

async function waterfall(ctx: QuestContext, restockedInFalls = false): Promise<void> {
    const { sdk, bot } = ctx;
    const { player, count, slot, loc, kit, confirm } = routeActions(ctx);
    const x = () => player().worldX, z = () => player().worldZ;
    const falls = () => z() >= 9860 && z() < 9930 && x() >= 2555 && x() < 2620;
    const raft = async () => {
        await loc(1987, 2509, 3493, () => z() === 3481 && Math.abs(x()-2512) < 3, {stand:[2510,3494]});
        await sdk.waitForTicks(6);
        await continueDialog(ctx);
    };
    const page = await toolkitJournal(ctx, journal, /^waterfall quest/i);
    // A different activity can bank the tomb rewards. Check before repeating
    // any dungeon work, but never try to bank from the raft or the ledge.
    const stages = journalEvidence(journal, page);
    const onRiver = Math.abs(x() - 2512) <= 4 && z() >= 3460 && z() <= 3482;
    if (z() < 6400 && !onRiver && stages.includes('book') && (!count(295) || !count(296))) {
        questPhase('waterfall-recover', 'Check the bank for Glarial’s quest items');
        if (stages.includes('tomb')) {
            await prepareQuestStep(ctx, { bank: 'nearest', withdraw: relics });
        }
        if ((!count(295) || !count(296)) && !count(pebble.id)) {
            await prepareQuestStep(ctx, { bank: 'nearest', withdraw: [pebble] });
        }
    }
    if (!falls() && z() < 6400 && !count(292) && !count(294) && !count(295) && !count(296)
        && !/pebble|inside the tomb|chalice/i.test(page)) {
        questPhase('waterfall-hudon', 'Find Hudon and research Baxtorian');
        if (readQuest(ctx,journal) === 'not-started') {
            await kit([rope], protectedItems, 7, true);
            await talkAt(ctx,2522,3498,/^almera$/i,[/how can i help/i]);
            await confirm('Almera', () => readQuest(ctx,journal) === 'in-progress');
        }
        if (!/I found Hudon/i.test(page)) {
            if (Math.abs(x()-2512)>3 || Math.abs(z()-3481)>5) await raft();
            await loc(1996,2512,3468,() => z()<3420,{stand:[2512,3477]});
        }
        await loc(1737,2516,3424,() => player().level===1,{stand:[2516,3423]});
        await loc(1989,2520,3426,() => count(292)>0,{stand:[2519,3426]});
        const read = await sdk.sendUseItem(slot(292));
        if (!read.success) throw new Error(read.message);
        await confirm('Baxtorian book', () => Boolean(sdk.getState()?.modalOpen));
        await bot.closeInterface();
        await loc(1736,2516,3425,() => player().level===0);
    }
    if (!falls() && (!count(295) || !count(296))) {
        if (z()<9800 && !count(294)) {
            questPhase('waterfall-golrie', 'Recover the pebble from Golrie');
            await loc(1754,2533,3155,() => z()>9500,{stand:[2534,3155]});
            if (z()<9576) {
                await loc(1990,2548,9565,() => count(293)>0,{stand:[2548,9566]});
                await loc(1991,2515,9575,() => z()>=9576,{item:293,stand:[2515,9574]});
            }
            await talkAt(ctx,2515,9580,/^golrie$/i);
            await confirm('Glarial pebble',() => count(294)>0);
        }
        if (z()>9500 && z()<9600) {
            await loc(1991,2515,9575,() => z()<9576,{stand:[2515,9576]});
            await loc(1757,2533,9555,() => z()<6400,{stand:[2533,9556]});
        }
        questPhase('waterfall-tomb', 'Retrieve the amulet and urn from Glarial’s tomb');
        if (z()<6400) {
            await kit([rope], protectedItems, 5, true);
            await loc(1992,2558,3444,() => z()>9800,{item:294,stand:[2559,3443]});
        }
        if (!count(295)) {
            await loc([1994,1995],2530,9844,() => count(295)>0 ||
                Boolean(sdk.getState()?.nearbyLocs.some(l=>l.id===1995 && l.x===2530 && l.z===9844)));
            await loc(1995,2530,9844,() => count(295)>0);
        }
        await loc(1993,2542,9811,() => count(296)>0,{stand:[2543,9812]});
    }
    if (z()>=9800 && z()<9860 && x()<2560)
        await loc(1757,2556,9844,() => z()<6400,{stand:[2557,9844]});
    if (!falls()) {
        questPhase('waterfall-crossing', 'Retrieve pillar runes and cross the falls');
        if (Math.abs(x()-2512)>4 || z()<3460 || z()>3482) {
            await kit(stages.includes('floor') ? [rope] : [rope,...runes],protectedItems,7);
            await raft();
        }
        await loc(1996,2512,3468,() => z()<=3469,{item:954,stand:[2512,3477]});
        await loc(2020,2512,3465,() => z()<=3463,{item:954,stand:[2513,3468]});
        await loc(2010,2511,3464,falls);
    }
    if (x()<2600) {
        questPhase('waterfall-pillars', 'Open Baxtorian’s doors and place the runes');
        if (z()<9902) {
            await loc(1999,2589,9888,() => count(298)>0,{stand:[2589,9887]});
            await loc(2002,2568,9893,() => z()>=9894,{item:298});
            await loc(2002,2566,9901,() => stages.includes('floor') ? x()>=2600 : z()>=9902,{item:298});
        }
    }
    // A previously raised floor sends the player straight to the chalice
    // room when unlocking the inner door. Observe that landing before
    // attempting any pillar actions.
    if (x()<2600) {
        for (const [px,pz] of pillars) {
            for (const {id} of runes) {
                if (!count(id)) {
                    // The journal does not expose the individual pillar flags.
                    // Never guess that an unvisited placement is settled or
                    // use the amulet as a destructive test. Return to shore,
                    // rebuild the supported kit and read the journal again.
                    if (restockedInFalls) throw new Error('Pillar rune supply remained insufficient after restocking.');
                    questPhase('waterfall-rune-recovery', 'Return to the bank for the missing pillar runes');
                    await leaveFalls(ctx, false);
                    return waterfall(ctx, true);
                }
                const before = count(id);
                const tick = sdk.getState()!.tick;
                await loc(2004,px,pz,() => count(id)<before || !!sdk.getState()?.gameMessages.some(m =>
                    m.tick>tick && /remember putting that type of rune/i.test(m.text)),{item:id});
            }
        }
        await loc(2006,2565,9916,() => x()>=2600,{item:295,stand:[2565,9915]});
    }
    questPhase('waterfall-treasure', 'Return the ashes to the chalice');
    await loc(2014,2603,9910,() => readQuest(ctx,journal)==='complete',{item:296,stand:[2603,9912]});
}

// The raised room is a separate map. The south door still requires the key
// on the return trip. Only resume an interrupted exit on this quest's tiles.
async function leaveFalls(ctx: QuestContext, rewardSettled = true) {
    const { player, loc, count, confirm } = routeActions(ctx);
    const x = () => player().worldX, z = () => player().worldZ;
    const ledge = () => x() === 2511 && z() === 3463;
    const raised = () => x() >= 2600 && x() <= 2608 && z() >= 9901 && z() <= 9918;
    const dungeon = () => x() >= 2560 && x() <= 2592 && z() >= 9861 && z() <= 9918;
    if (player().level !== 0 || !(raised() || dungeon() || ledge())) return;
    if (rewardSettled) await settleQuestReward(ctx, journal);
    questPhase('waterfall-exit', 'Leave Baxtorian Falls and return to the riverbank');
    // An automatic door interaction during travel can change rooms before
    // the walk finishes. Walk locally and let the controller use the key.
    async function keyedDoor(dx: number, dz: number, crossed: () => boolean) {
        if (!count(298)) throw new Error('The exit requires the Baxtorian key.');
        const walk = await ctx.sdk.sendWalk(dx, dz + 1);
        if (!walk.success) throw new Error(walk.message);
        await confirm('Baxtorian doorway', () => crossed() || (x() === dx && z() === dz + 1));
        await loc(2002, dx, dz, crossed, {item: 298});
    }
    if (raised()) await keyedDoor(2604, 9900, dungeon);
    if (dungeon()) {
        if (z() >= 9902) await keyedDoor(2566, 9901, () => z() < 9902);
        if (z() >= 9894) await keyedDoor(2568, 9893, () => z() < 9894);
        await loc(2000,2575,9861,ledge,{stand:[2575,9863]});
    }
    // The barrel is on a bridge tile above the ledge in m39_54.
    if (!ledge()) throw new Error('Expected the Baxtorian Falls ledge.');
    await ctx.sdk.waitForTicks(2);
    const ride = await ctx.sdk.sendInteractLoc(2512, 3463, 2022, 1);
    if (!ride.success) throw new Error(ride.message);
    await confirm('Waterfall riverbank', () => x() === 2527 && z() === 3413);
    // The client may retain its last-hit combat window after the barrel
    // lands on shore. Wait for the real observation (client cycles and game
    // ticks advance at different rates in accelerated tests). Do not relax
    // the shared bank guard.
    await confirm('Safe Waterfall riverbank', () => !player().combat.inCombat, 400);
}

export const runFleetTask = defineRecoverableToolkitQuest('Waterfall Quest', journal, waterfall, leaveFalls);
if (import.meta.main) await runFleetTask();

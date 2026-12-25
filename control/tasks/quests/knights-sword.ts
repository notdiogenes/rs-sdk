import { carriedMiningPickaxe, ensureMiningPickaxe } from '../supply-requirements';
import { changeFloor, continueDialog, prepareQuestStep, questPhase, talkAt, talkToReldo, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';

// Route and portrait recovery adapted from the Stun Toolkit's q-knights-sword.ts.
const journal = 7346;
const pie = { name: 'Redberry pie', count: 1 };
const bars = { name: 'Iron bar', count: 2 };
const portrait = { name: 'Portrait', id: 666, count: 1 };
const sword = { name: 'Blurite sword', id: 667, count: 1 };
const keep = /^(redberry pie|iron bar|blurite ore|portrait|blurite sword|.* pickaxe)$/i;
const squire = (ctx: QuestContext, choices: RegExp[] = []) => talkAt(ctx, 2977, 3342, /^squire$/i, choices);
const thurgo = (ctx: QuestContext, choices: RegExp[] = []) => talkAt(ctx, 3001, 3144, /^thurgo$/i, choices);

function castleFloor({ sdk }: QuestContext) {
    const player = sdk.getState()?.player;
    return player && player.worldX >= 2945 && player.worldX <= 2991 && player.worldZ >= 3328 && player.worldZ <= 3350
        ? player.level : 0;
}

async function leaveCastle(ctx: QuestContext) {
    if (castleFloor(ctx) === 2) {
        await walk(ctx, 2984, 3337, 2);
        await changeFloor(ctx, 'down', 2984, 3337, 2);
    }
    if (castleFloor(ctx) === 1) {
        await walk(ctx, 2954, 3338, 2);
        await changeFloor(ctx, 'down', 2954, 3338, 2);
    }
}

async function leaveDungeon(ctx: QuestContext) {
    const z = ctx.sdk.getState()?.player?.worldZ ?? 0;
    if (z < 9500 || z > 9610) return;
    await walk(ctx, 3008, 9551, 2);
    await changeFloor(ctx, 'up', 3008, 9550, 2);
}

async function findPortrait(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    if (!castleFloor(ctx)) {
        await walk(ctx, 2956, 3339, 2);
        await changeFloor(ctx, 'up', 2954, 3338, 2);
    }
    if (castleFloor(ctx) === 1) {
        await walk(ctx, 2984, 3336, 1);
        await changeFloor(ctx, 'up', 2984, 3337, 2);
    }
    for (let attempt = 0; attempt < 20; attempt++) {
        const x = attempt % 2 ? 2984 : 2985;
        await walk(ctx, x, 3335, 0);
        const vyvin = sdk.findNearbyNpc(/^sir vyvin$/i);
        if (vyvin && Math.max(Math.abs(vyvin.x - x), Math.abs(vyvin.z - 3335)) <= 1) {
            await sdk.waitForTicks(3);
            continue;
        }
        let cupboard = await toolkitLoc(ctx, 2984, 3336, [2271, 2272]);
        if (cupboard.id === 2271) {
            await bot.interactLoc(cupboard, /^open$/i);
            await sdk.waitForTicks(2);
            cupboard = await toolkitLoc(ctx, 2984, 3336, [2271, 2272]);
        }
        if (cupboard.id !== 2272) continue;
        await bot.interactLoc(cupboard, /^search$/i);
        await continueDialog(ctx);
        if (sdk.getInventory().some(item => item.id === portrait.id)) return;
    }
    throw new Error("Could not take the portrait from Sir Vyvin's cupboard.");
}

export const runFleetTask = defineToolkitQuest("The Knight's Sword", journal, async ctx => {
    const { bot, sdk } = ctx;
    const has = (id: number) => sdk.getInventory().some(item => item.id === id);
    const surface = async () => { await leaveDungeon(ctx); await leaveCastle(ctx); };
    const supplies = { keep, bank: [2946, 3368], beforeBank: surface } as const;
    const page = await toolkitJournal(ctx, journal, /^the knight.s sword$/i);
    if (/return it to the Squire for my reward/i.test(page)) {
        if (sdk.getEquipment().some(item => item.id === sword.id)) {
            await prepareQuestStep(ctx, { ...supplies, slots: 1 });
            const action = await bot.unequipItem(/^blurite sword$/i);
            if (!action.success) throw new Error(action.message);
        }
        await toolkitSupplies(ctx, [sword], supplies);
    }
    if (!has(sword.id)) {
        const hasMaterialsStage = /he will need two Iron Bars/i.test(page);
        const canFindPortrait = /portrait of Sir Vyvin.s father/i.test(page);
        if (!hasMaterialsStage && !canFindPortrait) {
            await surface();
            if (!page) {
                questPhase('knights-sword-start', 'Offering to replace the Squire’s sword in Falador');
                await squire(ctx, [/and how is life as a squire/i, /i can make a new sword/i,
                    /so would these dwarves make another one/i, /ok, i.ll give it a go/i]);
            }
            if (!page || /suggests I speak to Reldo/i.test(page)) {
                questPhase('knights-sword-reldo', 'Asking Reldo about Imcando dwarves');
                await talkToReldo(ctx, [/what do you know about the imcando dwarves/i]);
            }
            if (!page || /suggests I speak to Reldo|love redberry pies/i.test(page)) {
                questPhase('knights-sword-pie', 'Bringing a redberry pie to Thurgo');
                await toolkitSupplies(ctx, [pie], supplies);
                await thurgo(ctx, [/would you like (?:a|some) redberry pie/i]);
            }
            if (!/needs a picture of the sword/i.test(page)) {
                questPhase('knights-sword-thurgo', 'Asking Thurgo what he needs to remake the sword');
                await thurgo(ctx);
            }
            questPhase('knights-sword-portrait-hint', 'Asking the Squire where to find the portrait');
            await squire(ctx);
        }

        if (!hasMaterialsStage && !has(portrait.id)) {
            questPhase('knights-sword-portrait', 'Looking for the portrait in Sir Vyvin’s cupboard');
            await leaveDungeon(ctx);
            await prepareQuestStep(ctx, { ...supplies, slots: 1 });
            await findPortrait(ctx);
        }
        await leaveCastle(ctx);
        await toolkitSupplies(ctx, [bars], supplies);
        if (!has(668)) {
            if ((sdk.getSkill('Mining')?.baseLevel ?? 0) < 10) throw new Error('Mining 10 is needed for blurite ore.');
            if (!carriedMiningPickaxe(sdk.getState()!)) {
                await ensureMiningPickaxe(ctx, {
                    withdraw: (items, slots, any, visit) => prepareQuestStep(ctx, {
                        ...supplies, slots, withdraw: items, withdrawAny: any, ...visit,
                    }),
                    beforeTravel: surface,
                });
            }
            questPhase('knights-sword-blurite', 'Mining blurite ore in the Asgarnian Ice Dungeon');
            await prepareQuestStep(ctx, { ...supplies, slots: 1 });
            if ((sdk.getState()?.player?.worldZ ?? 0) < 9000) {
                await walk(ctx, 3008, 3151, 1);
                await changeFloor(ctx, 'down', 3008, 3150, 2);
            }
            await walk(ctx, 3048, 9566, 2);
            for (let attempt = 0; attempt < 18 && !has(668); attempt++) {
                const rock = (await sdk.scanNearbyLocs(12)).find(loc => loc.id === 2110 && loc.reachable !== false);
                if (rock) await bot.mineRock(rock, { timeout: 8500 });
                else await sdk.waitForTicks(4);
            }
            if (!has(668)) throw new Error('The blurite ore was not collected.');
        }

        await leaveDungeon(ctx);
        questPhase('knights-sword-forge', 'Giving Thurgo the portrait and materials for the sword');
        if (!hasMaterialsStage) await thurgo(ctx);
        await thurgo(ctx);
        if (!has(sword.id)) throw new Error('Thurgo did not hand over the blurite sword.');
    }

    await surface();
    questPhase('knights-sword-hand-in', 'Returning the replacement sword to the Squire');
    await squire(ctx);
});

if (import.meta.main) await runFleetTask();

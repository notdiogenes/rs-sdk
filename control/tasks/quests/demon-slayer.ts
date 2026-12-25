import { ensureQuestCoins, fillQuestWater } from './quest-world-supplies';
import { changeFloor, continueDialog, lootFromNpc, prepareQuestStep, questPhase, readQuest, talk, talkAt, travel, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitFight, toolkitJournal, toolkitLoc } from './toolkit-quest';
import { leaveWizardsTower } from './wizards-tower';

// Keys, Silverlight and the Delrith encounter adapted from the Stun Toolkit's q-demon-slayer.ts.
const journal = 7334;
const silverlight = /^silverlight$/i;
const keep = /^(key|silverlight|bones|bucket|bucket of water|coins|.* sword|.* longsword)$/i;
const palaceStairs = [3202, 3497] as const;
const sewerExit = [3237, 9858] as const;
const drain = [3225, 3495] as const;
const manhole = [3237, 3458] as const;
async function prysin(ctx: QuestContext, choices: RegExp[] = []) {
    const p = ctx.sdk.getState()?.player;
    if (p && Math.max(Math.abs(p.worldX - 3204), Math.abs(p.worldZ - 3473)) > 9) {
        await travel(ctx, 3212, 3463, 0);
    }
    await travel(ctx, 3205, 3472, 0);
    await talk(ctx, /^sir prysin$/i, choices, 48);
}

function inSewer({ sdk }: QuestContext) {
    const p = sdk.getState()?.player;
    return !!p && p.worldX >= 3210 && p.worldX <= 3265 && p.worldZ >= 9840 && p.worldZ <= 9910;
}

function palaceFloor({ sdk }: QuestContext) {
    const p = sdk.getState()?.player;
    return p && Math.abs(p.worldX - palaceStairs[0]) <= 10 && Math.abs(p.worldZ - palaceStairs[1]) <= 9 ? p.level : 0;
}

async function leavePalace(ctx: QuestContext) {
    for (let floor = palaceFloor(ctx); floor > 0; floor--) {
        await walk(ctx, ...palaceStairs, 3);
        await changeFloor(ctx, 'down', ...palaceStairs, 2);
    }
}

async function leaveSewer(ctx: QuestContext) {
    if (!inSewer(ctx)) return;
    await walk(ctx, ...sewerExit, 2);
    await changeFloor(ctx, 'up', ...sewerExit, 2);
}

async function takeSewerKey(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    if (!inSewer(ctx)) {
        await prepareQuestStep(ctx, { keep, withdraw: [{ name: 'Bucket of water', id: 1929, count: 1 }] });
        await fillQuestWater(ctx, { bucketOnly: true, fountain: [3238, 3434] });
        await walk(ctx, ...drain, 2);
        const tick = sdk.getState()?.tick ?? 0;
        await bot.useItemOnLoc(/^bucket of water$/i, await toolkitLoc(ctx, ...drain, [2843]));
        await sdk.waitForCondition(state => state.gameMessages.some(msg => msg.tick >= tick && /washed the key down/i.test(msg.text)), 8_000);
        await walk(ctx, 3237, 3459, 1);
        for (let attempt = 0; attempt < 3 && !inSewer(ctx); attempt++) {
            const cover = await toolkitLoc(ctx, ...manhole, [881, 882]);
            await bot.interactLoc(cover);
            await sdk.waitForTicks(2);
        }
        if (!inSewer(ctx)) throw new Error('Could not climb down the Varrock sewer manhole.');
    }
    await walk(ctx, 3225, 9897, 2);
    const key = (await sdk.scanGroundItems(9)).find(item => item.id === 2401);
    if (!key) throw new Error('The sewer key was not at the drain outlet. Leave the sewer and flush it again.');
    await bot.pickupItem(key);
    await sdk.waitForCondition(state => state.inventory.some(item => item.id === 2401), 8_000);
    await leaveSewer(ctx);
}

export const runFleetTask = defineToolkitQuest('Demon Slayer', journal, async ctx => {
    const { bot, sdk } = ctx;
    const has = (id: number) => sdk.getInventory().some(item => item.id === id);
    const hasSword = () => has(2402) || !!sdk.findEquipmentItem(silverlight);
    const surface = async () => { await leaveSewer(ctx); await leavePalace(ctx); await leaveWizardsTower(ctx); };
    const page = () => toolkitJournal(ctx, journal, /^demon slayer$/i);
    if ((sdk.getState()?.player?.combatLevel ?? 0) < 41) {
        throw new Error('Demon Slayer needs combat level 41 for this route past the dark wizards.');
    }

    if (readQuest(ctx, journal) === 'not-started') {
        await surface();
        questPhase('demon-slayer-aris', 'Hearing Gypsy Aris’s warning in Varrock');
        await ensureQuestCoins(ctx, 1, { keep });
        await walk(ctx, 3203, 3424);
        await talk(ctx, /^gypsy(?: aris)?$/i, [/^ok, here you go\.$/i, /^very interesting/i,
            /^who.s delrith/i, /^okay, where is he/i, /i.ll do my best to stop the demon/i, /where can i find silverlight/i, /what is the magical incantation/i], 40);
    }

    let text = await page();
    if (!hasSword() && /destroy Delrith using Silverlight/i.test(text)) {
        await surface();
        questPhase('demon-slayer-recover-silverlight', 'Recovering Silverlight for the fight with Delrith');
        await prepareQuestStep(ctx, { keep, withdraw: [{ name: 'Silverlight', id: 2402, count: 1 }] });
        if (!hasSword()) await prysin(ctx, [/^no, i.m afraid i.ve lost silverlight\.$/i]);
        if (!hasSword()) throw new Error('Could not recover Silverlight from the bank or Sir Prysin.');
    }

    if (!hasSword()) {
        if (/ask Sir Prysin.*where it is/i.test(text)) {
            await surface();
            questPhase('demon-slayer-prysin', 'Asking Sir Prysin how to get Silverlight');
            await prysin(ctx, [/gypsy aris said i should come/i, /^i need to find silverlight/i, /^well, the gypsy.s crystal ball/i,
                /^and why is this a problem/i, /^where does the wizard live/i, /^well i.d better go key hunting/i]);
            text = await page();
        }
        const keys = [2399, 2400, 2401];
        if (!inSewer(ctx) && keys.some(id => !has(id)) && /I have (?:all 3 keys|the [123](?:st|nd|rd) Key)/i.test(text)) {
            await prepareQuestStep(ctx, { keep, beforeBank: surface, withdraw: keys.map(id => ({ name: 'Key', id, count: 1 })) });
        }
        if (!has(2401)) {
            await leavePalace(ctx);
            await leaveWizardsTower(ctx);
            questPhase('demon-slayer-sewer-key', 'Flushing the palace drain and collecting the sewer key');
            await takeSewerKey(ctx);
        } else await leaveSewer(ctx);

        if (!has(2400)) {
            await leaveWizardsTower(ctx);
            questPhase('demon-slayer-rovin-key', 'Getting Captain Rovin’s key upstairs in Varrock Palace');
            await prepareQuestStep(ctx, { keep, slots: 1, beforeBank: surface });
            if (palaceFloor(ctx) === 0) {
                const player = sdk.getState()?.player;
                if (player && player.worldZ < 3463) await travel(ctx, 3212, 3463, 0);
                await travel(ctx, 3203, 3495, 0);
            }
            for (let floor = palaceFloor(ctx); floor < 2; floor++) {
                await walk(ctx, ...palaceStairs, 3);
                await changeFloor(ctx, 'up', ...palaceStairs, 2);
            }
            await talkAt(ctx, 3204, 3496, /^captain rovin$/i, [/yes i know, but this is important/i, /there.s a demon who wants to invade/i], 10_000);
            await sdk.waitForCondition(() => has(2400), 8_000);
        }
        if (!has(2399)) {
            await leavePalace(ctx);
            questPhase('demon-slayer-traiborn-key', 'Bringing bones to Wizard Traiborn for the third key');
            const bonesNeeded = Number(/Traiborn needs (\d+) more bones/i.exec(text)?.[1] ?? 25);
            if (bonesNeeded > 0) {
                const bones = /^bones$/i;
                const held = () => sdk.countInventoryItems(bones);
                await prepareQuestStep(ctx, { keep: /^(?:key|silverlight|bones|.* sword|.* longsword)$/i,
                    slots: Math.max(0, bonesNeeded - held()),
                    beforeBank: surface, withdraw: [{ name: 'Bones', count: bonesNeeded }] });
                if (held() < bonesNeeded) {
                    questPhase('demon-slayer-collect-bones', 'Collecting chicken bones for Wizard Traiborn');
                    await surface();
                    const sword = sdk.findInventoryItem(/sword$/i);
                    if (sword && !sdk.findEquipmentItem(/sword$/i)) await bot.equipItem(sword);
                    while (held() < bonesNeeded) {
                        const batch = Math.min(held() + 6, bonesNeeded);
                        await lootFromNpc(ctx, bones, /^chicken$/i, 3230, 3298, batch);
                    }
                }
            }
            const p = sdk.getState()?.player;
            if (p?.level !== 1 || Math.abs(p.worldX - 3107) > 12 || Math.abs(p.worldZ - 3160) > 10) {
                await leaveWizardsTower(ctx);
                await walk(ctx, 3105, 3160, 2);
                await changeFloor(ctx, 'up', 3103, 3159, 2);
            }
            for (let attempt = 0; attempt < 3 && !has(2399); attempt++) {
                const carriedBones = sdk.countInventoryItems(/^bones$/i);
                await talkAt(ctx, 3112, 3162, /^(?:wizard )?traiborn$/i, [/i need to get a key given to you by sir prysin/i,
                    /well, have you got any keys knocking around/i, /i.ll get the bones for you/i], 10_000);
                // Traiborn takes one bone per tick before starting the key dialogue.
                await sdk.waitForCondition(() => has(2399) || !!sdk.getDialog()?.isOpen,
                    7_000 + carriedBones * 600).catch(() => null);
                if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
                if (!has(2399)) await sdk.waitForCondition(() => has(2399), 5_000).catch(() => null);
            }
            if (!has(2399)) throw new Error('Wizard Traiborn did not give his key.');
        }

        await surface();
        questPhase('demon-slayer-silverlight', 'Exchanging the three keys for Silverlight');
        await prysin(ctx);
        await sdk.waitForCondition(hasSword, 10_000);
    }

    await surface();
    if (!sdk.findEquipmentItem(silverlight)) {
        const equipped = await bot.equipItem(silverlight);
        if (!equipped.success) throw new Error(equipped.message);
    }
    questPhase('demon-slayer-delrith', 'Weakening Delrith with Silverlight at the stone circle');
    await walk(ctx, 3227, 3371, 2);
    const target = sdk.getNearbyNpcs().find(npc => npc.id === 879);
    if (!sdk.getDialog()?.isOpen && target) await toolkitFight(ctx, target, () => !!sdk.getDialog()?.isOpen);
    await sdk.waitForCondition(state => state.dialog.isOpen || state.questJournal?.[journal] === 'complete', 15_000);
    questPhase('demon-slayer-incantation', 'Reciting the incantation to banish Delrith');
    await continueDialog(ctx, [/^carlem aber camerinthum purchai gabindo$/i]);
}, 2_700_000);

if (import.meta.main) await runFleetTask();

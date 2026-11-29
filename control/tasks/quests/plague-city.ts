import { changeFloor, continueDialog, groundItem, prepareQuestStep, questPhase, talk, talkAt, useTogether, walk, type QuestContext } from './shared';
import { runToolkitQuest, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';

// Sewer and rescue route adapted from the Stun Toolkit's q-plague-city.ts.
const journal = 7372;
const mud = [2566, 3331] as const;
const pipe = [2530, 9701] as const;
const houseDoor = [2533, 3272] as const;
const elenaGate = [2539, 9672] as const;
const bravekDoor = [2530, 3314] as const;
const bank = [2656, 3283] as const;
const water = /^bucket of water$/i;
const mask = /^gas mask$/i;
const keep = /^(dwellberries|rope|spade|bucket of water|chocolaty milk|snape grass|hangover cure|gas mask|picture|book|a scruffy note|warrant|a small key|a magic scroll)$/i;
const getPage = (ctx: QuestContext) => toolkitJournal(ctx, journal, /^plague city$/i);
const hasItem = ({ sdk }: QuestContext, id: number) => sdk.getInventory().some(item => item.id === id);

function inArea(ctx: QuestContext, x0: number, x1: number, z0: number, z1: number) {
    const p = ctx.sdk.getState()?.player;
    return !!p && p.worldX >= x0 && p.worldX <= x1 && p.worldZ >= z0 && p.worldZ <= z1;
}

const inSewer = (ctx: QuestContext) => inArea(ctx, 2500, 2575, 9690, 9760);
const inBasement = (ctx: QuestContext) => inArea(ctx, 2528, 2550, 9660, 9689);
const inWest = (ctx: QuestContext) => inArea(ctx, 2490, 2557, 3260, 3340);
const inHouse = (ctx: QuestContext) => inArea(ctx, 2530, 2540, 3265, 3271);
const inRehnisons = (ctx: QuestContext) => inArea(ctx, 2525, 2536, 3329, 3336);
const inBravek = (ctx: QuestContext) => inArea(ctx, 2530, 2540, 3310, 3318);
const walkPlague = (ctx: QuestContext, x: number, z: number, tolerance = 4) => walk(ctx, x, z, tolerance, null);

function stage(text: string) {
    const steps = [
        [/talk to Edmond again/i, 28], [/get into the Plague House and find Elena/i, 27],
        [/bring Bravek the Hangover Cure/i, 26], [/clearance from either the Head Mourner/i, 24],
        [/need to get access to the Plague House/i, 23], [/Milli may have seen/i, 22],
        [/he thinks Elena was staying/i, 20], [/old family friend named Jethick/i, 10],
        [/tied a rope to the sewer grill/i, 9], [/find a way out of the sewers/i, 8],
        [/need to dig a tunnel/i, 7], [/to soften the ground/i, 3], [/need to talk to Edmond about getting into West Ardougne/i, 2], [/Dwellberries/i, 1],
    ] as const;
    const found = steps.find(([pattern]) => pattern.test(text));
    if (found) return found[1];
    if (!text) return 0;
    throw new Error('Could not determine the current Plague City stage from the quest journal.');
}

async function interact(ctx: QuestContext, x: number, z: number, ids: readonly number[], choices: RegExp[] = []) {
    await ctx.bot.interactLoc(await toolkitLoc(ctx, x, z, ids));
    await continueDialog(ctx, choices);
}

async function cross(ctx: QuestContext, loc: readonly [number, number], ids: readonly number[], arrived: () => boolean,
    stand: readonly [number, number] = loc) {
    if (arrived()) return;
    await walkPlague(ctx, ...stand, 1);
    for (let attempt = 0; attempt < 4 && !arrived(); attempt++) {
        await interact(ctx, ...loc, ids);
        if (await ctx.sdk.waitForCondition(arrived, 4000).catch(() => null)) return;
    }
    if (arrived()) return;
    throw new Error(`Could not cross the Plague City passage at ${loc.join(', ')}.`);
}

async function accessBravek(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const clerkChoices = [/^i need permission to enter a plague house\.$/i, /^this is urgent though!$/i];
    await walkPlague(ctx, 2529, 3317, 0);
    for (let attempt = 0; attempt < 3 && !inBravek(ctx); attempt++) {
        const opened = await bot.talkTo(/^clerk$/i);
        if (!opened.success && !sdk.getDialog()?.isOpen) throw new Error(opened.message);
        for (let page = 0; page < 20 && sdk.getDialog()?.isOpen; page++) {
            const dialog = sdk.getDialog()!;
            if ([dialog.text, ...(dialog.allComponents ?? []).map(component => component.text)].some(line => /really needs to speak to you/i.test(line ?? ''))) {
                await sdk.waitForCondition(state => !!state.player && state.nearbyNpcs.some(npc => npc.id === 711 &&
                    Math.max(Math.abs(npc.x - state.player!.worldX), Math.abs(npc.z - state.player!.worldZ)) <= 7), 30_000);
            }
            if (!dialog.options.length) await sdk.sendClickDialog(0);
            else {
                const choice = [/^click here to continue$/i, ...clerkChoices].find(pattern => dialog.options.some(option => pattern.test(option.text)));
                if (!choice) throw new Error('The clerk offered an unexpected dialogue choice.');
                const clicked = await sdk.clickDialogByText(choice);
                if (!clicked.success) throw new Error(clicked.message);
            }
            await sdk.waitForTicks(2);
        }
        await walkPlague(ctx, 2529, 3314, 0);
        await interact(ctx, ...bravekDoor, [2528]);
        if (inBravek(ctx)) return;
        await walkPlague(ctx, 2529, 3317, 0);
    }
    if (!inBravek(ctx)) throw new Error('The clerk did not admit the bot to Bravek’s office.');
}

await runToolkitQuest('Plague City', journal, async ctx => {
    const { bot, sdk } = ctx;
    const supplies = { keep, bank, walkTimeout: null } as const;
    const edmond = (choices: RegExp[] = []) => talkAt(ctx, 2568, 3334, /^edmond$/i, choices);
    const present = (id: number) => hasItem(ctx, id);
    const refresh = async () => stage(await getPage(ctx));
    let progress = await refresh();

    if (progress < 10 && !inWest(ctx) && !inSewer(ctx)) {
        questPhase('plague-city-supplies', 'Preparing the gas mask, tunnel supplies and hangover cure');
        await toolkitSupplies(ctx, [
            ...(progress < 2 ? [{ name: 'Dwellberries', count: 1 }] : []),
            ...(progress < 9 ? [{ name: 'Rope', count: 1 }] : []),
            { name: 'Spade', count: 1 },
            ...(progress < 7 ? [{ name: 'Bucket of water', count: 4 }] : []),
            ...(!present(1504) ? [{ name: 'Chocolaty milk', count: 1 }, { name: 'Snape grass', count: 1 }] : []),
        ], { ...supplies, spareSlots: 2 });
        if (!present(1504)) {
            await useTogether(ctx, /^chocolaty milk$/i, /^snape grass$/i);
            await sdk.waitForCondition(() => present(1504), 8_000);
        }
        if (!progress) {
            questPhase('plague-city-start', 'Speaking with Edmond about his missing daughter');
            await edmond([/what.s happened to her/i, /can i help find her/i]);
            progress = await refresh();
        }
        if (progress < 2) await talkAt(ctx, 2573, 3333, /^alrena$/i, []);
        if (progress < 3) await edmond();
        progress = await refresh();
        if (progress < 7) {
            questPhase('plague-city-water', 'Softening the mud in Edmond’s garden');
            await walkPlague(ctx, ...mud, 2);
            for (let attempt = 0; attempt < 4 && progress < 7; attempt++) {
                await bot.useItemOnLoc(water, await toolkitLoc(ctx, ...mud, [2531, 2532]));
                await continueDialog(ctx);
                progress = await refresh();
            }
            if (progress < 7) throw new Error('The journal did not confirm that the mud is soft enough to dig.');
        }
    }

    if (progress < 28 && !inWest(ctx) && !inBasement(ctx)) {
        if (!inSewer(ctx)) {
            if (progress < 20 && !present(1510)) await groundItem(ctx, /^picture$/i, 2576, 3334);
            questPhase('plague-city-dig', 'Digging into the sewer from Edmond’s garden');
            await toolkitSupplies(ctx, [{ name: 'Spade', count: 1 }], supplies);
            await walkPlague(ctx, ...mud, 2);
            await bot.useItemOnLoc(/^spade$/i, await toolkitLoc(ctx, ...mud, [2531, 2532]));
            await continueDialog(ctx);
            await sdk.waitForCondition(() => inSewer(ctx), 10_000);
        }
        progress = await refresh();
        if (progress < 9) {
            questPhase('plague-city-rope', 'Tying the rope to the sewer grill');
            await walkPlague(ctx, ...pipe, 2);
            await bot.useItemOnLoc(/^rope$/i, await toolkitLoc(ctx, ...pipe, [2541]));
            await continueDialog(ctx);
            progress = await refresh();
            if (progress < 9) throw new Error('The rope was not attached to the sewer grill.');
        }
        if (progress === 9) {
            questPhase('plague-city-open-grill', 'Getting Edmond to pull the grill off the sewer pipe');
            await talkAt(ctx, 2535, 9719, /^edmond$/i, []);
        }
        if (!sdk.findEquipmentItem(mask)) {
            const equipped = await bot.equipItem(mask);
            if (!equipped.success) throw new Error(`Equip Alrena’s gas mask to enter West Ardougne. ${equipped.message}`);
        }
        questPhase('plague-city-enter-west', 'Climbing through the sewer pipe into West Ardougne');
        await cross(ctx, pipe, [2541], () => inWest(ctx));
        progress = await refresh();
    }

    if (progress <= 20) {
        questPhase('plague-city-jethick', 'Showing Elena’s picture to Jethick and returning the borrowed book');
        if (progress < 20) await talkAt(ctx, 2540, 3305, /^jethick$/i, [/i.m looking for a woman from east ardougne/i]);
        await cross(ctx, [2531, 3328], [2537], () => inRehnisons(ctx), [2531, 3327]);
        await talk(ctx, /^(ted|martha)(?: rehnison)?$/i, []);
        progress = await refresh();
    }
    if (progress === 22) {
        questPhase('plague-city-milli', 'Asking Milli upstairs where Elena was taken');
        if (!inRehnisons(ctx)) await cross(ctx, [2531, 3328], [2537], () => inRehnisons(ctx), [2531, 3327]);
        if (sdk.getState()?.player?.level === 0) {
            await walkPlague(ctx, 2527, 3332, 2);
            await changeFloor(ctx, 'up', 2527, 3332, 2);
        }
        await talk(ctx, /^milli(?: rehnison)?$/i, []);
        progress = await refresh();
    }
    if (inRehnisons(ctx) && sdk.getState()?.player?.level === 1) {
        await walkPlague(ctx, 2527, 3332, 2);
        await changeFloor(ctx, 'down', 2527, 3332, 2);
    }
    if (progress === 23) {
        questPhase('plague-city-mourner', 'Asking the mourner about permission to enter the plague house');
        await walkPlague(ctx, 2533, 3273, 0);
        await interact(ctx, ...houseDoor, [2535], [/i fear not a mere plague/i]);
        progress = await refresh();
    }
    if (progress < 27 || (progress === 27 && !inBasement(ctx) && !present(1503))) {
        questPhase('plague-city-warrant', 'Getting the plague house warrant from Bravek');
        if (progress < 26) await accessBravek(ctx);
        else await cross(ctx, bravekDoor, [2528], () => inBravek(ctx), [2529, 3314]);
        if (progress < 26) await talkAt(ctx, 2536, 3314, /^bravek$/i, [/this is really important though/i, /do you know what is in the cure/i]);
        if (progress < 27 && !present(1504) && sdk.findInventoryItem(/^chocolaty milk$/i) && sdk.findInventoryItem(/^snape grass$/i)) {
            await useTogether(ctx, /^chocolaty milk$/i, /^snape grass$/i);
            await sdk.waitForCondition(() => present(1504), 8_000);
        }
        if (progress < 27 && !present(1504) && !present(1503)) throw new Error('Bring a Hangover cure made from Chocolaty milk and Snape grass for Bravek.');
        if (!present(1503)) await talkAt(ctx, 2536, 3314, /^bravek$/i, [/they won.t listen to me/i]);
        await sdk.waitForCondition(() => present(1503), 8_000);
        progress = await refresh();
    }
    if (inBravek(ctx)) await cross(ctx, bravekDoor, [2528], () => !inBravek(ctx));

    if (progress < 28) {
        questPhase('plague-city-rescue', 'Finding the cellar key and freeing Elena');
        if (!inBasement(ctx)) {
            if (!present(1503)) throw new Error('Bravek’s warrant is missing.');
            await cross(ctx, houseDoor, [2535], () => inHouse(ctx), [2533, 3273]);
            if (!present(1507)) {
                await walkPlague(ctx, 2534, 3268, 1);
                await interact(ctx, 2534, 3268, [2530]);
                await sdk.waitForCondition(() => present(1507), 8_000);
            }
            await cross(ctx, [2536, 3268], [2522], () => inBasement(ctx));
        }
        await cross(ctx, elenaGate, [2526], () => (sdk.getState()?.player?.worldX ?? 0) >= 2540, [2538, 9672]);
        await talkAt(ctx, 2541, 9672, /^elena$/i, []);
        if (await refresh() < 28) throw new Error('The journal did not confirm that Elena was freed.');
    }

    questPhase('plague-city-return', 'Returning through the sewer to report Elena’s escape to Edmond');
    if (inBasement(ctx)) {
        await cross(ctx, elenaGate, [2526], () => (sdk.getState()?.player?.worldX ?? 0) <= 2539, [2540, 9672]);
        await cross(ctx, [2536, 9671], [2523], () => !inBasement(ctx));
    }
    if (inHouse(ctx)) await cross(ctx, houseDoor, [2535], () => !inHouse(ctx), [2533, 3271]);
    if (inWest(ctx)) await cross(ctx, [2529, 3303], [2543, 2544], () => inSewer(ctx), [2530, 3303]);
    if (inSewer(ctx)) await cross(ctx, [2561, 9738], [2533], () => !inSewer(ctx));
    await prepareQuestStep(ctx, { ...supplies, slots: 1 });
    await edmond();
    const reward = await sdk.waitForCondition(state => state.inventory.some(item => item.id === 1505), 10_000);
    const scroll = reward.inventory.find(item => item.id === 1505)!;
    questPhase('plague-city-scroll', 'Reading Edmond’s scroll to learn Ardougne Teleport');
    await bot.closeInterface();
    const read = await sdk.sendUseItem(scroll.slot, 1);
    if (!read.success) throw new Error(read.message);
    await continueDialog(ctx);
    await sdk.waitForCondition(state => !state.inventory.some(item => item.id === 1505), 10_000);
});

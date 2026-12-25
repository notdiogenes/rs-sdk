import { resolveItemSupply } from '../supply-sources';
import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { freeRunes, RUNE } from '../../../sdk/navgrid/teleports';
import type { GroundItem } from '../../../sdk/types';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { buyQuestSupply, changeFloor, continueDialog, groundItem, itemNamed, prepareQuestStep, questPhase, talk, talkAt, travel, useTogether, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitJournal, toolkitLoc } from './toolkit-quest';

// Sewer and rescue route adapted from the Stun Toolkit's q-plague-city.ts.
const journal = 7372;
const mud = [2566, 3331] as const;
const edmondGarden = [2568, 3334] as const;
const edmondHouseInterior = [2571, 3333] as const;
const edmond = /^edmond$/i;
const alrenaWest = [2573, 3333] as const;
const alrenaEast = [2575, 3333] as const;
const pipe = [2530, 9701] as const;
const houseDoor = [2533, 3272] as const;
const elenaGate = [2539, 9672] as const;
const bravekDoor = [2530, 3314] as const;
const rehnisonStairLanding = [2527, 3331] as const;
const bank = [2656, 3283] as const;
const gnomeLadder = [2466, 3495] as const;
const strongholdGate = [2459, 3383] as const;
const grandTreeDoor = [2466, 3492] as const;
const snapeGrass = 231;
const snapeGrassRespawnTicks = 30;
const snapeGrassScanTicks = 2;
const snapeGrassReportTicks = 150;
const northSnapeSpawns = [[2907, 3295], [2906, 3297]] as const;
const southSnapeSpawn = [2917, 3274] as const;
const southSnapeStand = [2916, 3274] as const;
const telekineticGrab = 1168;
const water = /^bucket of water$/i;
const mask = /^gas mask$/i;
const keep = /^(coins|dwellberries|rope|spade|bucket(?: of (?:water|milk))?|chocolate dust|chocolaty milk|snape grass|hangover cure|gas mask|picture|book|a scruffy note|warrant|a small key|a magic scroll)$/i;
const supplies = { keep, bank } as const;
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
const inBravek = (ctx: QuestContext) =>
    ctx.sdk.getState()?.player?.level === 0 && inArea(ctx, 2530, 2540, 3310, 3318);
const onGnomeFloor = (ctx: QuestContext) => ctx.sdk.getState()?.player?.level === 1 && inArea(ctx, 2444, 2485, 3485, 3520);
const inStronghold = (ctx: QuestContext) => inArea(ctx, 2370, 2510, 3385, 3520);
const inGrandTree = (ctx: QuestContext) => inArea(ctx, 2459, 2471, 3493, 3505);

async function collectSpade(ctx: QuestContext) {
    const spade = /^spade$/i;
    if (ctx.sdk.findInventoryItem(spade)) return;
    const spawns = [
        { name: 'Alrena’s garden', x: 2574, z: 3331 },
        { name: 'Falador', x: 2981, z: 3369 },
        { name: 'Draynor Manor', x: 3120, z: 3359 },
    ];
    const result = await resolveItemSupply(ctx, {
        name: 'Spade', itemId: 952, count: () => Number(!!ctx.sdk.findInventoryItem(spade)),
        sources: spawns.map(({ name, x, z }) => ({
            id: 'spade-spawn-' + x + '-' + z,
            async acquire() {
                questPhase('plague-city-find-spade', `Looking for a spade at ${name}`);
                await travel(ctx, x, z, 3);
                await groundItem(ctx, spade, x, z);
            },
            recover: (error: unknown) => error instanceof Error && error.message === `Could not find ${spade} near ${x}, ${z}`,
        })),
    });
    if (!result.shortage) return;
    throw new Error('No spade was available in the bank or at the garden, Falador, and Draynor Manor spawns.');
}

export async function collectSnapeGrass(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const acquired = () => hasItem(ctx, snapeGrass);
    if (acquired()) return;

    const lifeId = sdk.getState()?.player?.lifeId;
    const currentTick = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== lifeId) {
            throw new Error('Lost the active player while gathering snape grass.');
        }
        return state.tick;
    };
    const search = async (spawns: readonly (readonly [number, number])[], tryPickup: (item: GroundItem) => Promise<void>,
        maxTicks = Infinity, canCollect = () => true) => {
        const start = currentTick();
        let nextReport = start + snapeGrassReportTicks;
        while (!acquired() && canCollect()) {
            const candidates = (await sdk.scanGroundItems(4))
                .filter(item => item.id === snapeGrass && spawns.some(([x, z]) => item.x === x && item.z === z))
                .sort((a, b) => a.distance - b.distance);
            const item = candidates[0];
            if (item) await tryPickup(item);
            if (acquired()) return true;
            const now = currentTick();
            if (now - start >= maxTicks) break;
            if (now >= nextReport) {
                reportTaskActivity('Waiting for snape grass to respawn');
                auditEvent('check', 'plague-city-snape-search', { outcome: 'waiting', spawns, elapsedTicks: now - start });
                nextReport = now + snapeGrassReportTicks;
            }
            await sdk.waitForTicks(snapeGrassScanTicks);
            currentTick();
        }
        return acquired();
    };

    const pickUp = async (item: GroundItem) => {
        const picked = await bot.pickupItem(item);
        if (picked.reason === 'inventory_full') throw new Error(picked.message);
        auditEvent(picked.success ? 'milestone' : 'setback', picked.success ? 'quest-ground-item-picked' : 'quest-ground-item-failed',
            { id: item.id, item: item.name, x: item.x, z: item.z, message: picked.message, reason: picked.reason });
    };
    const canCast = () => {
        const inventory = sdk.getInventory();
        return (sdk.getSkill('Magic')?.level ?? 0) >= 33 && inventory.some(item => item.id === RUNE.law && item.count > 0) &&
            (inventory.some(item => item.id === RUNE.air && item.count > 0) ||
                freeRunes(sdk.getEquipment().map(item => item.id)).has(RUNE.air));
    };
    questPhase('plague-city-pick-snape-grass', 'Gathering snape grass by the Crafting Guild');
    await travel(ctx, ...northSnapeSpawns[0], 0);
    if (await search(northSnapeSpawns, pickUp, canCast() ? 10 * snapeGrassRespawnTicks : Infinity)) return;

    if (canCast()) {
        questPhase('plague-city-telegrab-snape-grass', 'Checking the southern snape grass spawn with Telekinetic Grab');
        const [x, z] = southSnapeStand;
        const approached = await bot.travelTo({ x, z, level: 0 }, { tolerance: 0 });
        if (!approached.success) {
            auditEvent('setback', 'plague-city-snape-south-approach', { x, z, message: approached.message, reason: approached.reason });
        } else if (await search([southSnapeSpawn], async item => {
            const cast = await sdk.sendSpellOnGroundItem(item.x, item.z, item.id, telekineticGrab);
            if (cast.success) {
                try {
                    await sdk.waitForCondition(acquired, 5_000, { expectedTimeout: true });
                } catch (error) {
                    if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
                }
            }
        }, 3 * snapeGrassRespawnTicks, canCast)) return;
        questPhase('plague-city-pick-snape-grass', 'Returning to the northern snape grass spawns');
        await travel(ctx, ...northSnapeSpawns[0], 0);
    }
    await search(northSnapeSpawns, pickUp);
}

async function makeHangoverCure(ctx: QuestContext) {
    const { sdk } = ctx;
    const milk = sdk.findInventoryItem(/^chocolaty milk$/i);
    const grass = sdk.getInventory().find(item => item.id === snapeGrass);
    if (!milk || !grass) throw new Error('Chocolaty milk and unnoted snape grass are required for the Hangover cure.');
    const mixed = await sdk.sendUseItemOnItem(milk.slot, grass.slot);
    if (!mixed.success) throw new Error(mixed.message);
    await sdk.waitForCondition(() => hasItem(ctx, 1504), 8_000);
}

async function prepareSupplies(ctx: QuestContext, progress: number) {
    const { bot, sdk } = ctx;
    const held = (name: string) => sdk.countInventoryItems(itemNamed(name));
    const needsInput = () => !held('Hangover cure') && !held('Chocolaty milk');
    const berriesNeeded = progress < 2 ? 1 : 0;
    const ropeNeeded = progress < 9 ? 1 : 0;
    const waterNeeded = progress < 7 ? 4 : 0;
    const requested = [
        { name: 'Dwellberries', count: berriesNeeded },
        { name: 'Rope', count: ropeNeeded },
        { name: 'Spade', count: 1 },
        { name: 'Bucket of water', count: waterNeeded },
        { name: 'Chocolaty milk', count: Number(!held('Hangover cure')) },
        { name: 'Snape grass', id: snapeGrass, count: Number(!held('Hangover cure')) },
    ].filter(item => item.count > 0);
    const leaveStronghold = async () => {
        if (onGnomeFloor(ctx)) {
            await walk(ctx, ...gnomeLadder, 1);
            await changeFloor(ctx, 'down', ...gnomeLadder, 1);
        }
        if (inGrandTree(ctx)) await cross(ctx, grandTreeDoor, [1968], () => !inGrandTree(ctx), [2466, 3493]);
        if (inStronghold(ctx)) await cross(ctx, strongholdGate, [190], () => !inStronghold(ctx), [2461, 3385]);
    };
    await leaveStronghold();
    await prepareQuestStep(ctx, { ...supplies, slots: 2 + requested.reduce((n, item) => n + Math.max(0, item.count - held(item.name)), 0),
        withdraw: requested });

    const emptyBucketsNeeded = () => Math.max(0, waterNeeded - held('Bucket of water') - held('Bucket'));
    const gnomeGoods = [
        { name: 'Dwellberries', count: berriesNeeded },
        { name: 'Bucket of milk', count: Number(needsInput()) },
        { name: 'Chocolate dust', count: Number(needsInput()) },
    ].filter(item => held(item.name) < item.count);
    const ropeMissing = held('Rope') < ropeNeeded;
    if (ropeMissing || emptyBucketsNeeded() || gnomeGoods.length) {
        await prepareQuestStep(ctx, { ...supplies, withdraw: [{ name: 'Coins', count: 100 }] });
        if (!held('Coins')) throw new Error('Coins are required to buy the missing Plague City supplies.');
    }
    if (!held('Hangover cure') && !hasItem(ctx, snapeGrass)) await collectSnapeGrass(ctx);
    if (ropeMissing || emptyBucketsNeeded()) {
        questPhase('plague-city-shop-catherby', 'Buying rope and buckets from Arhein in Catherby');
        await travel(ctx, 2803, 3430, 3);
        const arhein = /^arhein$/i;
        if (ropeMissing) await buyQuestSupply(ctx, arhein, 'Rope', 50);
        const buckets = emptyBucketsNeeded();
        for (let i = 0; i < buckets; i++) await buyQuestSupply(ctx, arhein, 'Bucket', 10);
    }
    if (gnomeGoods.length) {
        questPhase('plague-city-shop-gnome', 'Buying Dwellberries and hangover cure ingredients from Hudo');
        if (!inStronghold(ctx)) await travel(ctx, 2461, 3381);
        await cross(ctx, strongholdGate, [190], () => inStronghold(ctx), [2461, 3381], [/sorry, i.m a bit busy/i]);
        await cross(ctx, grandTreeDoor, [1968], () => inGrandTree(ctx), [2466, 3491]);
        await walk(ctx, ...gnomeLadder, 2);
        await changeFloor(ctx, 'up', ...gnomeLadder, 1);
        await walk(ctx, 2450, 3509, 3);
        for (const { name } of gnomeGoods) await buyQuestSupply(ctx, /^hudo$/i, name, 20);
        await leaveStronghold();
    }
    if (held('Bucket of water') < waterNeeded) {
        questPhase('plague-city-fill-buckets', 'Filling buckets at the Ardougne fountain');
        await travel(ctx, 2629, 3311, 2);
        const fountain = await toolkitLoc(ctx, 2629, 3311, [879]);
        const count = waterNeeded - held('Bucket of water');
        for (let i = 0; i < count; i++) {
            const before = held('Bucket of water');
            await bot.useItemOnLoc(/^bucket$/i, fountain);
            await sdk.waitForCondition(() => held('Bucket of water') > before, 8_000);
        }
    }
    await collectSpade(ctx);
    if (needsInput()) {
        await useTogether(ctx, /^bucket of milk$/i, /^chocolate dust$/i);
        await sdk.waitForCondition(() => held('Chocolaty milk') > 0, 8_000);
        await bot.closeInterface();
    }
    if (!held('Hangover cure')) {
        await makeHangoverCure(ctx);
        await bot.closeInterface();
    }
}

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
    stand: readonly [number, number] = loc, choices: RegExp[] = []) {
    const { bot, sdk } = ctx;
    if (arrived()) return;
    await walk(ctx, ...stand, 1);
    for (let attempt = 0; attempt < 4 && !arrived(); attempt++) {
        if (!sdk.getDialog()?.isOpen) await bot.interactLoc(await toolkitLoc(ctx, ...loc, ids));
        try {
            await continueDialog(ctx, choices);
        } catch (error) {
            if (!await sdk.waitForCondition(arrived, 4000).catch(() => null)) throw error;
            await bot.closeInterface();
            return;
        }
        // Scripted doors can open a conversation after the first interaction settles.
        await sdk.waitForCondition(() => arrived() || sdk.getDialog()?.isOpen === true, 4000).catch(() => null);
    }
    if (arrived()) return;
    throw new Error(`Could not cross the Plague City passage at ${loc.join(', ')}.`);
}

export async function leaveRehnisonUpperFloor(ctx: QuestContext) {
    if (inRehnisons(ctx) && ctx.sdk.getState()?.player?.level === 1) {
        await travel(ctx, ...rehnisonStairLanding, 0);
    }
}

export async function crossBravekDoor(ctx: QuestContext, entering: boolean) {
    const { bot, sdk } = ctx;
    const [inside, z] = bravekDoor;
    const outside = inside - 1;
    const arrived = () => {
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.level !== 0) return false;
        return entering ? inBravek(ctx) : p.worldX === outside && p.worldZ === z;
    };
    if (arrived()) return true;
    await walk(ctx, entering ? outside : inside, z, 0);
    for (let attempt = 0; attempt < 4 && !arrived(); attempt++) {
        const locs = await sdk.scanNearbyLocs(12);
        if (arrived()) return true;
        // The west-facing door shifts one tile west for three ticks while open.
        const door = locs.find(loc => loc.level === 0 && loc.z === z && loc.id === 2528 && loc.x === inside);
        const open = locs.some(loc => loc.level === 0 && loc.z === z && loc.id === 2529 && loc.x === outside);
        if (open) {
            await bot.walkTo(entering ? inside : outside, z, 0);
        } else if (door) {
            await bot.interactLoc(door, /^open$/i);
            try {
                await sdk.waitForCondition(() => arrived() || sdk.getDialog()?.isOpen === true, 4000);
            } catch (error) {
                if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            }
            if (arrived()) return true;
            if (sdk.getDialog()?.isOpen) {
                await continueDialog(ctx);
                return arrived();
            }
        }
        if (!arrived()) await sdk.waitForTicks(1);
    }
    return arrived();
}

async function accessBravek(ctx: QuestContext) {
    if (inBravek(ctx)) return;
    const { bot, sdk } = ctx;
    const clerkChoices = [/^i need permission to enter a plague house\.$/i, /^this is urgent though!$/i];
    await walk(ctx, 2529, 3317, 0);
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
        if (await crossBravekDoor(ctx, true)) return;
        await walk(ctx, 2529, 3317, 0);
    }
    if (!inBravek(ctx)) throw new Error('The clerk did not admit the bot to Bravek’s office.');
}

export async function crossElenaCell(ctx: QuestContext, entering: boolean) {
    const { sdk } = ctx;
    const [outside, z] = elenaGate;
    const inside = outside + 1;
    const stand = entering ? outside : inside;
    const to = entering ? inside : outside;
    const player = () => sdk.getState()?.player;
    const atStand = () => {
        const p = player();
        return !!p && !p.isDead && p.level === 0 && p.worldX === stand && p.worldZ === z;
    };
    const arrived = () => {
        const p = player();
        return !!p && !p.isDead && p.level === 0 && inBasement(ctx) && (p.worldX >= inside) === entering;
    };
    const confirm = async (predicate: () => boolean) => {
        try {
            await sdk.waitForCondition(predicate, 4000);
            return true;
        } catch (error) {
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            return false;
        }
    };
    for (let attempt = 0; attempt < 4; attempt++) {
        if (arrived()) return;
        if (!atStand()) {
            // Both approach tiles are adjacent to the gate. The generic walker
            // tries to open it before reaching the stand, so use local movement.
            const step = await sdk.sendWalk(stand, z, false);
            if (!step.success || !await confirm(atStand)) continue;
        }
        const locs = await sdk.scanNearbyLocs(12);
        const open = locs.some(loc => loc.id === 2527 && loc.level === 0 && loc.x === inside && loc.z === z);
        const shut = locs.some(loc => loc.id === 2526 && loc.level === 0 && loc.x === outside && loc.z === z);
        if (open) {
            await sdk.sendWalk(to, z, false);
        } else if (shut && entering) {
            const key = sdk.findInventoryItem(/^a small key$/i);
            if (!key) throw new Error('The small key from the plague house barrel is missing.');
            await sdk.sendUseItemOnLoc(key.slot, outside, z, 2526);
        } else if (shut) {
            await sdk.sendInteractLoc(outside, z, 2526, 1);
        } else {
            await sdk.waitForTicks(1);
            continue;
        }
        if (await confirm(arrived)) return;
    }
    throw new Error(entering ? 'Could not unlock and enter Elena’s cell.' : 'Could not leave Elena’s cell.');
}

async function talkToSurfaceResident(ctx: QuestContext, name: string, first: readonly [number, number],
    alternate: readonly [number, number], choices: RegExp[] = []) {
    const { bot, sdk } = ctx;
    const npc = itemNamed(name);
    let message = `${name} was not observed`;
    // Exact destinations let travel route through the door when the resident
    // is close across a wall. Check the first side again if they moved.
    for (const [x, z] of [first, alternate, first]) {
        await travel(ctx, x, z, 0);
        const target = sdk.findNearbyNpc(npc);
        if (target && target.reachable !== false) {
            const conversation = await bot.talkTo(target);
            if (conversation.success || sdk.getDialog()?.isOpen) {
                auditEvent('milestone', 'quest-dialogue', { npc: npc.source });
                await continueDialog(ctx, choices);
                return;
            }
            message = conversation.message;
        } else {
            message = target ? `${name} was visible but unreachable from the approach tile` : `${name} was not observed`;
        }
        auditEvent('setback', `plague-city-${name.toLowerCase()}-approach`, {
            approach: { x, z }, message, state: auditFrame(sdk.getState()),
            target: target && { index: target.index, x: target.x, z: target.z, reachable: target.reachable },
        });
    }
    throw new Error(`Could not talk to ${name} after checking both approaches: ${message}`);
}

export function talkToSurfaceEdmond(ctx: QuestContext, choices: RegExp[] = []) {
    return talkToSurfaceResident(ctx, 'Edmond', edmondGarden, edmondHouseInterior, choices);
}

export async function collectAlrenaGasMask(ctx: QuestContext) {
    // Door (2574, 3333) leads between these two rooms.
    await talkToSurfaceResident(ctx, 'Alrena', alrenaWest, alrenaEast);
    await ctx.sdk.waitForCondition(state => state.inventory.some(item => item.id === 1506), 8_000);
    await continueDialog(ctx);
}

async function plagueCity(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const present = (id: number) => hasItem(ctx, id);
    const refresh = async () => stage(await getPage(ctx));
    let progress = await refresh();

    if (progress < 10 && !inWest(ctx) && !inSewer(ctx)) {
        questPhase('plague-city-supplies', 'Preparing the gas mask, tunnel supplies and hangover cure');
        await prepareSupplies(ctx, progress);
        if (!progress) {
            questPhase('plague-city-start', 'Speaking with Edmond about his missing daughter');
            await talkToSurfaceEdmond(ctx, [/what.s happened to her/i, /can i help find her/i]);
            progress = await refresh();
        }
        if (progress < 2) {
            questPhase('plague-city-gas-mask', 'Giving Alrena the Dwellberries and waiting for the gas mask');
            await collectAlrenaGasMask(ctx);
            progress = await refresh();
            if (progress < 2) throw new Error('The journal did not confirm that Alrena supplied the gas mask.');
        }
        if (progress < 3) {
            questPhase('plague-city-dig-instructions', 'Speaking to Edmond about softening the soil');
            for (let attempt = 0; attempt < 2 && progress < 3; attempt++) {
                await talkToSurfaceEdmond(ctx);
                progress = await refresh();
            }
            if (progress < 3) throw new Error('The journal still says to speak to Edmond before pouring water.');
        }
        if (progress < 7) {
            questPhase('plague-city-water', 'Softening the mud in Edmond’s garden');
            await walk(ctx, ...mud, 2);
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
            if (!present(952)) {
                await prepareQuestStep(ctx, { ...supplies, withdraw: [{ name: 'Spade', id: 952, count: 1 }] });
                await collectSpade(ctx);
            }
            await walk(ctx, ...mud, 2);
            await bot.useItemOnLoc(/^spade$/i, await toolkitLoc(ctx, ...mud, [2531, 2532]));
            await continueDialog(ctx);
            await sdk.waitForCondition(() => inSewer(ctx), 10_000);
        }
        progress = await refresh();
        if (progress < 9) {
            questPhase('plague-city-rope', 'Tying the rope to the sewer grill');
            await walk(ctx, ...pipe, 2);
            await bot.useItemOnLoc(/^rope$/i, await toolkitLoc(ctx, ...pipe, [2541]));
            await continueDialog(ctx);
            progress = await refresh();
            if (progress < 9) throw new Error('The rope was not attached to the sewer grill.');
        }
        if (progress === 9) {
            questPhase('plague-city-open-grill', 'Getting Edmond to pull the grill off the sewer pipe');
            await talkAt(ctx, 2535, 9719, edmond);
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
        if (sdk.getState()?.player?.level === 0) await travel(ctx, ...rehnisonStairLanding, 0, 1);
        await talkAt(ctx, 2531, 3330, /^milli rehnison$/i, [], 8_000);
        progress = await refresh();
    }
    await leaveRehnisonUpperFloor(ctx);
    if (progress === 23) {
        questPhase('plague-city-mourner', 'Asking the mourner about permission to enter the plague house');
        await walk(ctx, 2533, 3273, 0);
        await interact(ctx, ...houseDoor, [2535], [/i fear not a mere plague/i]);
        progress = await refresh();
    }
    if (progress < 27 || (progress === 27 && !inBasement(ctx) && !present(1503))) {
        questPhase('plague-city-warrant', 'Getting the plague house warrant from Bravek');
        if (progress < 26) await accessBravek(ctx);
        else if (!await crossBravekDoor(ctx, true)) throw new Error('Could not enter Bravek’s office through its door.');
        if (progress < 26) await talkAt(ctx, 2536, 3314, /^bravek$/i, [/this is really important though/i, /do you know what is in the cure/i]);
        if (progress < 27 && !present(1504) && sdk.findInventoryItem(/^chocolaty milk$/i) && present(snapeGrass)) {
            await makeHangoverCure(ctx);
        }
        if (progress < 27 && !present(1504) && !present(1503)) throw new Error('Bring a Hangover cure made from Chocolaty milk and Snape grass for Bravek.');
        if (!present(1503)) await talkAt(ctx, 2536, 3314, /^bravek$/i, [/they won.t listen to me/i]);
        await sdk.waitForCondition(() => present(1503), 8_000);
        progress = await refresh();
    }
    if (inBravek(ctx) && !await crossBravekDoor(ctx, false)) throw new Error('Could not leave Bravek’s office through its door.');

    if (progress < 28) {
        questPhase('plague-city-rescue', 'Finding the cellar key and freeing Elena');
        if (!inBasement(ctx)) {
            if (!present(1503)) throw new Error('Bravek’s warrant is missing.');
            await cross(ctx, houseDoor, [2535], () => inHouse(ctx), [2533, 3273]);
            if (!present(1507)) {
                await walk(ctx, 2534, 3268, 1);
                await interact(ctx, 2534, 3268, [2530]);
                await sdk.waitForCondition(() => present(1507), 8_000);
            }
            await cross(ctx, [2536, 3268], [2522], () => inBasement(ctx));
        }
        questPhase('plague-city-unlock-cell', 'Unlocking Elena’s gate with the cellar key');
        await crossElenaCell(ctx, true);
        await talkAt(ctx, 2541, 9672, /^elena$/i, [], 8_000);
        if (await refresh() < 28) throw new Error('The journal did not confirm that Elena was freed.');
    }

    questPhase('plague-city-return', 'Returning through the sewer to report Elena’s escape to Edmond');
    if (inBasement(ctx)) {
        await crossElenaCell(ctx, false);
        await cross(ctx, [2536, 9671], [2523], () => !inBasement(ctx));
    }
    if (inHouse(ctx)) await cross(ctx, houseDoor, [2535], () => !inHouse(ctx), [2533, 3271]);
    if (inWest(ctx)) await cross(ctx, [2529, 3303], [2543, 2544], () => inSewer(ctx), [2530, 3303]);
    if (inSewer(ctx)) await cross(ctx, [2561, 9738], [2533], () => !inSewer(ctx));
    await prepareQuestStep(ctx, { ...supplies, slots: 1 });
    await talkToSurfaceEdmond(ctx);
    const reward = await sdk.waitForCondition(state => state.inventory.some(item => item.id === 1505), 10_000);
    const scroll = reward.inventory.find(item => item.id === 1505)!;
    questPhase('plague-city-scroll', 'Reading Edmond’s scroll to learn Ardougne Teleport');
    await bot.closeInterface();
    const read = await sdk.sendUseItem(scroll.slot, 1);
    if (!read.success) throw new Error(read.message);
    await continueDialog(ctx);
    await sdk.waitForCondition(state => !state.inventory.some(item => item.id === 1505), 10_000);
}

export const runFleetTask = defineToolkitQuest('Plague City', journal, plagueCity, null);

if (import.meta.main) await runFleetTask();

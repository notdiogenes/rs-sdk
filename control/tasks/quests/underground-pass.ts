import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { resolveItemSupply } from '../supply-sources';
import { changeFloor, continueDialog, journalText, questPhase, readQuest, talk, talkAt, travel, waitForQuestJournal, walk, type QuestContext } from './shared';
import { questSkill, withQuestProtection } from './quest-combat';
import { defineToolkitQuest, toolkitFight } from './toolkit-quest';
import { equip, kit, meleeWeapon, prepareUndergroundPass } from './underground-pass-supplies';
import {
    at, cavernWalk, cityGate, cross, crossGrid, effect, emptyFoodContainers, exactWalk, food, held, inGridPit, loc, makeRoom, onComponent, position,
    othainianBridgeEdge, recoverHealth, requireEffect, restAwayFromOthainian, shortWalk, travelOutOfWestArdougne, waitForEffect, worn,
    type Effect, type Location, type Tile,
} from './underground-pass-route';

const journal = 9927;
const biohazardJournal = 7352;
const title = /^Underground Pass$/i;
const wetArrow = 598;
const fireArrow = 942;
const cloth = 1485;
const railing = 1486;
const horn = 1487;
const cat = 1491;
const doll = 1492;
const dove = 1496;
const shadow = 1500;
const brew = 1501;
const ashes = 1502;
const robeTop = 1035;
const robeBottom = 1033;
const gauntlets = 1495;
const noThanks = /^not to worry, probably just litter\.$/i;
const caveStart: Tile = [2494, 9716];
const caveExit: Location = [2496, 9713, 3214];
const bridgeStart: Tile = [2446, 9721];
const bridgeLanding: Tile = [2442, 9716];
const upperWell: Location = [2416, 9674, 3264];
const sealsWell: Location = [2373, 9718, 3305];
const finalAltar: Location = [2136, 4647, 3359];
const orbs = [
    { id: 1481, loc: [2382, 9668, 3339] as Location },
    { id: 1482, tile: [2386, 9677] as Tile },
    { id: 1483, tile: [2385, 9685] as Tile },
    { id: 1484, tile: [2416, 9698] as Tile },
];

const area = {
    firstWell: /after destroying four orbs/i,
    cavern: /after 'feeding' crests and a horn/i,
    nilhoof: /I have met some dwarfs/i,
    doll: /after distracting the witch/i,
    defeated: /I must report back to the king/i,
};
const components = {
    blood: /smear some of its fluids onto the doll/i,
    ashes: /rubbed some of the ash into the doll/i,
    shadow: /the doll now has Iban's shadow/i,
    dove: /imbued it with Iban's conscience/i,
};

function phase(ctx: QuestContext, id: string, label: string) {
    questPhase(`upass-${id}`, { state: auditFrame(ctx.sdk.getState()) }, label);
}

function inUpperPass(ctx: QuestContext) {
    const p = position(ctx);
    return inGridPit(ctx) || onComponent(ctx, 0, [2417, 9673]) ||
        p.level === 0 && p.worldX >= 2432 && p.worldX < 2500 && p.worldZ >= 9620 && p.worldZ < 9730;
}

function inOuterPass(ctx: QuestContext) {
    const p = position(ctx);
    return p.level === 0 && p.worldX >= 2368 && p.worldX < 2500 && p.worldZ >= 9555 && p.worldZ < 9750;
}

function inSpiderCavern(ctx: QuestContext) {
    const p = position(ctx);
    return p.level === 0 && p.worldX >= 2304 && p.worldX < 2368 && p.worldZ >= 9856 && p.worldZ < 9920;
}

async function text(ctx: QuestContext) {
    const p = position(ctx);
    if (p.combat.inCombat && inSpiderCavern(ctx)) {
        await cavernWalk(ctx, [2113, 4729]);
    } else if (p.combat.inCombat && p.level === 1 && p.worldX <= 2140 && p.worldZ < 4581) {
        await cavernWalk(ctx, [2136, 4577]);
        await waitForEffect(ctx, () => !position(ctx).combat.inCombat, 8_000);
    }
    return journalText(ctx, journal, title);
}

async function confirm(ctx: QuestContext, expected: RegExp, explanation: string) {
    await ctx.sdk.waitForTicks(2);
    requireEffect(expected.test(await text(ctx)), explanation);
}

async function talkKing(ctx: QuestContext) {
    if (position(ctx).level === 0) {
        await travelOutOfWestArdougne(ctx, 2570, 3295, 3);
        await changeFloor(ctx, 'up', 2571, 3295, 3);
    }
    await talkAt(ctx, 2578, 3293, /^king lathas$/i, [], 12_000);
}

async function enterPass(ctx: QuestContext) {
    if (position(ctx).worldZ > 6400) return;
    if (position(ctx).level === 1) await changeFloor(ctx, 'down', 2571, 3295, 5);
    await cityGate(ctx, true);
    const current = await text(ctx);
    if (/he can be found by a cave entrance/i.test(current) && !/I have met Koftik/i.test(current)) {
        await talkAt(ctx, 2436, 3315, /^Koftik$/i, [/I'll take my chances/i], 12_000);
        await confirm(ctx, /I have met Koftik/i, 'Koftik did not agree to meet at the bridge.');
    }
    await travel(ctx, 2436, 3314, 2);
    requireEffect(await loc(ctx, 'cave-entrance', [2433, 3313, 3213], () => at(ctx, caveStart)),
        'The cave entrance did not take the player into the pass.');
}

async function combine(ctx: QuestContext, first: number, second: number, done: Effect) {
    for (let attempt = 0; attempt < 3 && !done(); attempt++) {
        const a = held(ctx, first);
        const b = held(ctx, second);
        requireEffect(a && b, `Underground Pass needs inventory items ${first} and ${second}.`);
        if (await effect(ctx, 'combine-items', { first, second }, () => ctx.sdk.sendUseItemOnItem(a.slot, b.slot), done)) return true;
    }
    return done();
}

async function pickup(ctx: QuestContext, id: number, tile: Tile, radius = 1) {
    if (held(ctx, id)) return;
    await makeRoom(ctx, 1);
    await walk(ctx, ...tile, radius + 1);
    for (let attempt = 0; attempt < 24 && !held(ctx, id); attempt++) {
        const target = (await ctx.sdk.scanGroundItems(Math.max(8, radius + 2))).find(item => item.id === id &&
            Math.max(Math.abs(item.x - tile[0]), Math.abs(item.z - tile[1])) <= radius);
        if (target && await effect(ctx, 'pickup', { id, x: target.x, z: target.z },
            () => ctx.bot.pickupItem(target), () => !!held(ctx, id), { timeout: 2_400 })) return;
        await ctx.sdk.waitForTicks(5);
    }
    requireEffect(held(ctx, id), `Quest item ${id} did not become available near ${tile.join(', ')}.`);
}

async function climbRock(ctx: QuestContext, from: Tile, x: number, z: number, to: Tile) {
    for (let tries = 0; tries < 15; tries++) {
        if (await cross(ctx, 'climb-rock', { loc: [x, z, 3309], from, to, damage: 3 })) return;
    }
    throw new Error(`The rock crossing at ${x}, ${z} did not succeed.`);
}

async function reachBridge(ctx: QuestContext) {
    if (onComponent(ctx, 0, caveStart)) await climbRock(ctx, [2479, 9721], 2478, 9721, [2477, 9721]);
    if (onComponent(ctx, 0, [2477, 9721])) await climbRock(ctx, [2468, 9723], 2467, 9723, [2466, 9723]);
    if (onComponent(ctx, 0, [2466, 9723])) await climbRock(ctx, [2460, 9721], 2460, 9720, [2460, 9719]);
    if (position(ctx).worldX >= 2455) await exactWalk(ctx, [2459, 9717]);
    await exactWalk(ctx, bridgeStart);
}

async function drawbridge(ctx: QuestContext) {
    phase(ctx, 'drawbridge', 'Lowering the drawbridge');
    if (onComponent(ctx, 0, bridgeLanding)) return;
    await reachBridge(ctx);
    const firingTiles: readonly Tile[] = [bridgeStart, [2446, 9722], [2448, 9723], [2449, 9725]];
    let approach = 0;
    for (let attempt = 0; attempt < 15; attempt++) {
        if (onComponent(ctx, 0, bridgeLanding)) return;
        if (!worn(ctx, fireArrow)) {
            if (!held(ctx, wetArrow) && !held(ctx, fireArrow)) {
                if (!held(ctx, cloth)) await talkAt(ctx, 2449, 9716, /^Koftik$/i, [noThanks], 12_000);
                requireEffect(await combine(ctx, kit.arrows, cloth, () => !!held(ctx, wetArrow)), 'Could not wrap a bronze arrow.');
            }
            if (!held(ctx, fireArrow)) {
                requireEffect(await combine(ctx, wetArrow, kit.tinderbox, () => !!held(ctx, fireArrow)), 'Could not light the wrapped arrow.');
            }
            await equip(ctx, fireArrow);
        }
        await equip(ctx, kit.bow);
        await exactWalk(ctx, firingTiles[approach]!);
        const shotTick = ctx.sdk.getState()!.tick;
        const reaction = (pattern: RegExp) => ctx.sdk.getState()!.gameMessages.some(message => message.tick > shotTick &&
            message.type === 0 && pattern.test(message.text));
        const rejected = () => reaction(/can't reach that|can't get a clear shot/i);
        if (await loc(ctx, 'fire-at-bridge', [2443, 9718, 3340], () => at(ctx, bridgeLanding),
            { timeout: 40_000, settled: () => rejected() || reaction(/arrow just misses the rope/i) })) return;
        if (worn(ctx, fireArrow)) {
            approach++;
            requireEffect(approach < firingTiles.length, 'The guide rope could not be reached from the firing approaches.');
        }
    }
    throw new Error('The bridge stayed raised after 15 attempts.');
}

export async function retreatForSwampRope(ctx: QuestContext) {
    if (held(ctx, kit.rope)) return;
    const backAcrossBridge = onComponent(ctx, 0, bridgeLanding);
    const returnCrossings = [
        { from: [2460, 9719], obstacle: [2460, 9720], to: [2460, 9721] },
        { from: [2466, 9723], obstacle: [2467, 9723], to: [2468, 9723] },
        { from: [2477, 9721], obstacle: [2478, 9721], to: [2479, 9721] },
    ] as const;
    if (!backAcrossBridge && !onComponent(ctx, 0, caveStart) &&
        !returnCrossings.some(({ from }) => onComponent(ctx, 0, from))) return;

    phase(ctx, 'swamp-resupply', 'Leaving the pass to replace the lost rope');
    if (backAcrossBridge) {
        await exactWalk(ctx, [2439, 9715]);
        requireEffect(await loc(ctx, 'return-drawbridge', [2436, 9716, 3241], () => at(ctx, [2447, 9716], 0)),
            'The drawbridge lever did not return the player to the entrance side.');
    }
    for (const { from, obstacle, to } of returnCrossings) {
        if (onComponent(ctx, 0, from)) await climbRock(ctx, from, obstacle[0], obstacle[1], to);
    }
    await exactWalk(ctx, caveStart);
    requireEffect(await loc(ctx, 'leave-to-resupply', caveExit, () => position(ctx).worldZ < 4000),
        'Could not leave the Underground Pass to replace the lost rope.');
    await travelOutOfWestArdougne(ctx, 2563, 3304, 0);
}

async function reachUpperWell(ctx: QuestContext) {
    if (onComponent(ctx, 0, [2417, 9673])) return;
    if (!inGridPit(ctx)) {
        for (let attempt = 0; attempt < 12; attempt++) {
            if (onComponent(ctx, 0, [2466, 9699]) || onComponent(ctx, 0, [2483, 9679]) ||
                onComponent(ctx, 0, [2477, 9677])) break;
            if (position(ctx).worldZ < 9660) {
                if (onComponent(ctx, 0, [2485, 9649])) await climbRock(ctx, [2480, 9629], 2479, 9629, [2478, 9629]);
                if (onComponent(ctx, 0, [2478, 9629])) await climbRock(ctx, [2468, 9646], 2467, 9646, [2466, 9646]);
                if (onComponent(ctx, 0, [2466, 9646])) await climbRock(ctx, [2457, 9633], 2456, 9633, [2455, 9633]);
                if (onComponent(ctx, 0, [2455, 9633])) await climbRock(ctx, [2456, 9647], 2455, 9647, [2454, 9647]);
                if (onComponent(ctx, 0, [2454, 9647])) await climbRock(ctx, [2449, 9650], 2448, 9650, [2447, 9650]);
                await exactWalk(ctx, [2444, 9651]);
                requireEffect(await loc(ctx, 'climb-swamp-pit', [2443, 9651, 3265], () => at(ctx, [2482, 9715])),
                    'Could not climb the swamp pit.');
            }
            if (!onComponent(ctx, 0, bridgeLanding)) await drawbridge(ctx);
            if (!held(ctx, kit.plank)) await pickup(ctx, kit.plank, [2435, 9726]);
            await exactWalk(ctx, [2462, 9699]);
            await recoverHealth(ctx, Math.ceil(position(ctx).maxHp * 0.24) + 4);
            requireEffect(held(ctx, kit.rope), 'The swamp crossing used the last rope. Resupply and resume.');
            if (await loc(ctx, 'swamp-rope', [2460, 9699, 2276], () => at(ctx, [2466, 9699]),
                { item: kit.rope, dialogs: [], settled: () => position(ctx).worldZ < 9660 })) break;
        }
        if (onComponent(ctx, 0, [2466, 9699])) await climbRock(ctx, [2491, 9692], 2491, 9691, [2491, 9690]);
        if (onComponent(ctx, 0, [2483, 9679])) await climbRock(ctx, [2483, 9679], 2482, 9679, [2481, 9679]);
    }
    phase(ctx, 'trap-grid', 'Crossing the trap grid');
    await crossGrid(ctx);
    await exactWalk(ctx, [2466, 9674]);
    requireEffect(await loc(ctx, 'portcullis', [2466, 9672, 3337], () => onComponent(ctx, 0, [2417, 9673])),
        'The portcullis did not land on the west side.');
}

async function firstWell(ctx: QuestContext, orbsDestroyed: boolean) {
    await reachUpperWell(ctx);
    const healForTrapCorridor = () => recoverHealth(ctx, Math.min(position(ctx).maxHp, 47), { waitForRegeneration: true });
    const burnCarriedOrbs = async () => {
        await exactWalk(ctx, [2454, 9681]);
        for (const { id } of orbs) {
            if (!held(ctx, id)) continue;
            requireEffect(await loc(ctx, 'burn-orb', [2454, 9682, 3294], () => !held(ctx, id), { item: id }),
                `The furnace did not destroy orb ${id}.`);
            await ctx.sdk.waitForTicks(5);
        }
    };
    const descend = async () => {
        if (!orbsDestroyed) await healForTrapCorridor();
        await walk(ctx, 2417, 9673, 1);
        const tick = ctx.sdk.getState()!.tick;
        return loc(ctx, 'descend-first-well', upperWell, () => at(ctx, [2423, 9660]), {
            settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                /mystical force seems to blast you out/i.test(message.text)),
        });
    };
    if (orbsDestroyed) {
        requireEffect(await descend(), 'The unlocked first well did not return to the mud tunnel.');
        return;
    }
    phase(ctx, 'orbs', 'Collecting and destroying the four orbs');
    if (at(ctx, [2454, 9681]) && orbs.some(orb => held(ctx, orb.id))) {
        await burnCarriedOrbs();
        if (await descend()) {
            await confirm(ctx, area.firstWell, 'The journal did not record the descent through the well.');
            return;
        }
    }
    await healForTrapCorridor();
    for (const orb of orbs) {
        if (!held(ctx, orb.id) && orb.loc) {
            await makeRoom(ctx, 1);
            await exactWalk(ctx, [2383, 9668]);
            for (let attempt = 0; attempt < 14 && !held(ctx, orb.id); attempt++) {
                await recoverHealth(ctx, 12);
                const tick = ctx.sdk.getState()!.tick;
                await loc(ctx, 'disarm-orb-trap', orb.loc, () => !!held(ctx, orb.id), {
                    dialogs: [/yes, I'll give it a go/i],
                    settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                        /hear it resetting|activating the trap/i.test(message.text)),
                });
                if (ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick && /hear it resetting/i.test(message.text))) break;
                if (!held(ctx, orb.id)) await exactWalk(ctx, [2383, 9668]);
            }
        } else if (!held(ctx, orb.id) && orb.tile) {
            await healForTrapCorridor();
            if (orb.id === 1484 && held(ctx, kit.plank) && position(ctx).worldZ < 9689) {
                await exactWalk(ctx, [2416, 9688]);
                requireEffect(await loc(ctx, 'cover-orb-spring-trap', [2416, 9689, 3230],
                    () => at(ctx, [2416, 9690]), { item: kit.plank }), 'The plank did not get across the trap.');
                await ctx.sdk.waitForTicks(3);
            }
            await pickup(ctx, orb.id, orb.tile);
        }
    }

    await healForTrapCorridor();
    await burnCarriedOrbs();
    requireEffect(await descend(), 'The first well remained sealed.');
    await confirm(ctx, area.firstWell, 'The journal did not record the descent through the well.');
}

export async function fightPassNpc(ctx: QuestContext, npcId: number, tile: Tile, drops: readonly number[], won: Effect = () => false) {
    const weapon = meleeWeapon(ctx);
    requireEffect(weapon, 'The Underground Pass melee weapon is missing.');
    await equip(ctx, weapon.id);
    const { sdk } = ctx;
    const life = position(ctx).lifeId;
    let attempts = 0;
    let respawnPolls = 0;
    const hasDrops = () => drops.length > 0 && drops.every(id => !!held(ctx, id));
    while (attempts < 5 && !won() && !hasDrops()) {
        requireEffect(position(ctx).lifeId === life, `Player died while pursuing NPC ${npcId}.`);
        await makeRoom(ctx, drops.filter(id => !held(ctx, id)).length);
        const onGround = (await sdk.scanGroundItems(12)).find(entry => drops.includes(entry.id) && !held(ctx, entry.id));
        if (onGround) {
            attempts++;
            await pickup(ctx, onGround.id, [onGround.x, onGround.z]);
            continue;
        }
        const target = sdk.getNearbyNpcs().filter(npc => npc.id === npcId && npc.hp !== 0 && npc.reachable !== false)
            .sort((a, b) => Number(a.inCombat) - Number(b.inCombat) || a.distance - b.distance)[0];
        if (!target) {
            if (respawnPolls++ % 4 === 0) {
                questPhase('upass-wait-for-opponent', { npcId, tile, attempts, state: auditFrame(sdk.getState()) },
                    npcId === 988 ? 'Waiting for Sir Jerro to respawn' : 'Waiting for an Underground Pass opponent to respawn');
            }
            if (position(ctx).combat?.inCombat) await recoverHealth(ctx, Math.min(position(ctx).maxHp, 25));
            await sdk.waitForTicks(25);
            continue;
        }
        respawnPolls = 0;
        attempts++;
        const hpBefore = position(ctx).hp;
        await recoverHealth(ctx, Math.min(position(ctx).maxHp, npcId === 1002 ? 10 : 25));
        if (position(ctx).hp > hpBefore) await sdk.waitForTicks(3);
        await withQuestProtection(ctx, ['protect_from_melee'], () => toolkitFight(ctx, target, won, { meals: food, persistent: true }));
        await sdk.waitForTicks(5);
        for (const id of drops) {
            if (held(ctx, id)) continue;
            const ground = (await sdk.scanGroundItems(12)).find(item => item.id === id);
            if (ground) await pickup(ctx, id, [ground.x, ground.z]);
        }
    }
    requireEffect(won() || hasDrops(), `Could not obtain the quest effect from NPC ${npcId} at ${tile.join(', ')}.`);
}

async function middlePass(ctx: QuestContext, sealsOffered: boolean) {
    phase(ctx, 'unicorn', 'Opening the way past the unicorn cage');
    const afterBoulder = () => onComponent(ctx, 0, [2376, 9610]);
    const afterTunnel = () => onComponent(ctx, 0, [2371, 9666]);
    if (!afterBoulder() && !afterTunnel()) {
        if (onComponent(ctx, 0, [2423, 9660])) {
            const meals = () => ctx.sdk.getInventory().filter(item => food.test(item.name)).length;
            if (meals() < 6) {
                await makeRoom(ctx, 4);
                const before = meals();
                const tick = ctx.sdk.getState()!.tick;
                await loc(ctx, 'search-food-crate', [2417, 9658, 3360], () => meals() > before, {
                    settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                        /but you find nothing/i.test(message.text)),
                });
            }
            const inCell = () => onComponent(ctx, 0, [2393, 9654]);
            await exactWalk(ctx, [2393, 9655]);
            for (let attempt = 0; attempt < 12 && !inCell(); attempt++) {
                const tick = ctx.sdk.getState()!.tick;
                await loc(ctx, 'pick-mud-cell-lock', [2393, 9655, 3266], inCell, {
                    timeout: 5_000, settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                        /fail to pick the lock/i.test(message.text)),
                });
            }
            requireEffect(inCell(), 'Could not pick the lock on the cell to the mud tunnel.');
        }
        if (onComponent(ctx, 0, [2393, 9654])) {
            await exactWalk(ctx, [2393, 9651]);
            requireEffect(await loc(ctx, 'dig-through-mud', [2393, 9650, 3216], () => at(ctx, [2392, 9646]),
                { item: kit.spade }), 'The spade did not open the mud tunnel.');
        }
        if (onComponent(ctx, 0, [2392, 9646])) {
            const acrossLedge = () => onComponent(ctx, 0, [2374, 9638]);
            await exactWalk(ctx, [2375, 9644]);
            for (let attempt = 0; attempt < 10 && !acrossLedge(); attempt++) {
                await recoverHealth(ctx, 9);
                const tick = ctx.sdk.getState()!.tick;
                await loc(ctx, 'rat-pit-ledge', [2374, 9644, 3238], acrossLedge, {
                    settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                        /fall in to the rat pit/i.test(message.text)),
                });
                if (!acrossLedge()) await ctx.sdk.waitForTicks(3);
            }
            requireEffect(acrossLedge(), 'Could not cross the upper ledge by the rat pit.');
        }
        for (const gate of [
            { from: [2380, 9619], loc: [2380, 9619, 3268], to: [2381, 9619] },
            { from: [2403, 9620], loc: [2404, 9620, 3268], to: [2405, 9620] },
        ] as const) {
            if (!onComponent(ctx, 0, gate.from)) continue;
            await exactWalk(ctx, gate.from);
            const across = () => onComponent(ctx, 0, gate.to);
            for (let attempt = 0; attempt < 12 && !across(); attempt++) {
                const tick = ctx.sdk.getState()!.tick;
                await loc(ctx, 'pick-rat-pit-gate', gate.loc, across, {
                    timeout: 5_000, settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick &&
                        /fail to pick the lock|Thieving level of 50/i.test(message.text)),
                });
            }
            requireEffect(across(), 'Unable to pass the rat-pit gate. This route needs 50 Thieving.');
        }
        if (onComponent(ctx, 0, [2419, 9605])) {
            await exactWalk(ctx, [2419, 9605]);
            requireEffect(await loc(ctx, 'unicorn-cage-pipe', [2417, 9605, 3237], () => at(ctx, [2412, 9605]) || afterBoulder(),
                { timeout: 15_000 }), 'The pipe did not lead to the unicorn cage.');
            await ctx.sdk.waitForTicks(3);
        }
    }
    if (!afterBoulder() && !afterTunnel()) {
        if (at(ctx, [2412, 9605])) await shortWalk(ctx, [2411, 9605]);
        if (!held(ctx, railing)) {
            await makeRoom(ctx, 1);
            await exactWalk(ctx, [2397, 9606]);
            requireEffect(await loc(ctx, 'search-unicorn-cage', [2397, 9605, 3267], () => !!held(ctx, railing), { op: 2 }),
                'The unicorn cage did not provide the railing.');
        }
        await exactWalk(ctx, [2398, 9595]);
        const boulder = ctx.sdk.getNearbyNpcs().find(npc => npc.id === 986);
        const bar = held(ctx, railing);
        requireEffect(boulder && bar, 'The boulder or railing is missing.');
        requireEffect(await effect(ctx, 'move-unicorn-boulder', { npc: boulder.id, item: bar.id },
            () => ctx.sdk.sendUseItemOnNpc(bar.slot, boulder.index), afterBoulder, { dialogs: [] }),
            'The boulder did not move into the unicorn cage.');
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }
    if (!afterTunnel()) {
        if (!sealsOffered && !held(ctx, horn)) {
            await makeRoom(ctx, 1);
            await exactWalk(ctx, [2370, 9603]);
            requireEffect(await loc(ctx, 'recover-unicorn-horn', [2371, 9603, 3308], () => !!held(ctx, horn), { dialogs: [] }),
                'The destroyed cage did not yield the horn.');
        }
        await exactWalk(ctx, [2376, 9610]);
        requireEffect(await loc(ctx, 'unicorn-tunnel', [2376, 9611, 3218], afterTunnel), 'The unicorn tunnel did not lead to the paladins.');
    }
    const mainDoor: Location = [2368, 9717, 3220];
    const entered = () => position(ctx).level === 1;
    await walk(ctx, 2370, 9717, 1);
    const attemptDoor = async () => {
        const tick = ctx.sdk.getState()!.tick;
        return loc(ctx, 'cavern-door', mainDoor, entered, {
            settled: () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick && /the door is locked/i.test(message.text)),
        });
    };
    if (await attemptDoor()) return;
    phase(ctx, 'paladin-crests', 'Collecting the paladin crests and opening the cavern');
    const paladins: readonly [number, Tile, number][] = [
        [988, [2424, 9721], 1488], [989, [2422, 9718], 1489], [990, [2426, 9718], 1490],
    ];
    const meals = () => ctx.sdk.getInventory().filter(item => food.test(item.name)).length;
    const prayerPoints = () => ctx.sdk.getPrayerState()?.prayerPoints ?? 0;
    if (paladins.some(([, , badge]) => !held(ctx, badge)) && (meals() < 6 || prayerPoints() < 15)) {
        await walk(ctx, 2424, 9721, 3);
        const jerro = ctx.sdk.getNearbyNpcs().find(npc => npc.id === 988 && npc.hp !== 0 && npc.reachable !== false);
        if (jerro && !position(ctx).combat.inCombat) {
            await makeRoom(ctx, 7);
            const before = meals();
            await talkAt(ctx, 2424, 9721, /^Sir Jerro$/i, [], 12_000);
            auditEvent('check', 'upass-jerro-supplies', { before, meals: meals(), state: auditFrame(ctx.sdk.getState()) });
        }
    }
    for (const [id, tile, badge] of paladins) {
        if (held(ctx, badge)) continue;
        await walk(ctx, ...tile, 3);
        if (prayerPoints() < 15) {
            const potion = [143, 141, 139, 2434].map(item => held(ctx, item)).find(Boolean);
            if (potion && (await ctx.bot.eatFood(potion)).success) await ctx.sdk.waitForTicks(2);
        }
        if (meals() < 4 && !position(ctx).combat.inCombat) {
            await recoverHealth(ctx, Math.min(position(ctx).maxHp, 65), { waitForRegeneration: true });
        }
        await fightPassNpc(ctx, id, tile, [badge]);
    }
    // A prior run may already have offered the horn. The other offerings are safe to repeat.
    await exactWalk(ctx, [2375, 9719]);
    for (const id of [horn, ...paladins.map(([, , badge]) => badge)]) {
        if (!held(ctx, id)) continue;
        requireEffect(await loc(ctx, 'feed-blood-well', sealsWell, () => !held(ctx, id), { item: id }),
            `The blood well did not take item ${id}.`);
        await ctx.sdk.waitForTicks(3);
    }
    requireEffect(await attemptDoor(), 'The cavern door is still locked after the available offerings.');
    await confirm(ctx, area.cavern, 'The journal did not record entering the lower cavern.');
}

async function dwarfCamp(ctx: QuestContext) {
    if (position(ctx).level === 0 && position(ctx).worldZ >= 9792 && position(ctx).worldZ < 9856) return;
    await cavernWalk(ctx, [2150, 4546]);
    requireEffect(await loc(ctx, 'dwarf-camp-tunnel', [2150, 4545, 3222], () => position(ctx).level === 0, { dialogs: [] }),
        'Could not descend to the dwarf camp.');
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
}

async function witch(ctx: QuestContext) {
    phase(ctx, 'witch', 'Recovering the witch’s cat and Iban’s doll');
    const door: Location = [2158, 4566, 3270];
    const inside = () => {
        const p = position(ctx);
        return p.level === 1 && p.worldX >= 2154 && p.worldX <= 2157 && p.worldZ >= 4564 && p.worldZ <= 4567;
    };
    const approach = async () => {
        await cavernWalk(ctx, [2156, 4570]);
        await shortWalk(ctx, [2159, 4566]);
        await shortWalk(ctx, [2158, 4566]);
    };
    if (!inside()) {
        await approach();
        const tick = ctx.sdk.getState()!.tick;
        const distracted = () => ctx.sdk.getState()!.gameMessages.some(m => m.tick > tick &&
            /witch.*(?:talking to her cat|playing with her other cat|takes the cat inside)/i.test(m.text));
        if (!await loc(ctx, 'check-witch-door', door, distracted, { op: 2, timeout: 4_000 })) {
            if (!held(ctx, cat)) {
                await makeRoom(ctx, 1);
                await cavernWalk(ctx, [2131, 4602]);
                const target = ctx.sdk.getNearbyNpcs().find(npc => npc.id === 993);
                requireEffect(target, 'The witch’s cat is missing from its platform.');
                requireEffect(await effect(ctx, 'pick-up-cat', { npc: 993 }, () => ctx.sdk.sendInteractNpc(target.index),
                    () => !!held(ctx, cat)), 'The cat did not enter the backpack.');
            }
            await approach();
            requireEffect(await loc(ctx, 'return-cat', door, () => !held(ctx, cat), { item: cat }), 'The witch did not take the cat.');
            await waitForEffect(ctx, distracted, 7_000);
            await shortWalk(ctx, [2158, 4566]);
        }
        requireEffect(await loc(ctx, 'open-witch-door', door, () => position(ctx).worldX <= 2157, { dialogs: [] }),
            'The witch’s door did not open.');
        await ctx.sdk.waitForTicks(3);
    }
    await makeRoom(ctx, 4);
    await shortWalk(ctx, [2157, 4565]);
    const chest: Location = [2157, 4564, 3272];
    const open = (await ctx.sdk.scanNearbyLocs(8)).some(entry => entry.x === chest[0] && entry.z === chest[1] && entry.id === 3273);
    requireEffect(await loc(ctx, 'search-witch-chest', [chest[0], chest[1], open ? 3273 : chest[2]],
        () => !!held(ctx, doll), { dialogs: [], timeout: 12_000 }), 'The witch’s chest did not provide the doll.');
    await confirm(ctx, area.doll, 'The journal did not record the doll.');
    await leaveWitchHouse(ctx);
}

async function leaveWitchHouse(ctx: QuestContext) {
    const p = position(ctx);
    const threshold: Tile = [2158, 4566];
    const inHouse = p.level === 1 && p.worldX >= 2154 && p.worldX <= 2157 && p.worldZ >= 4564 && p.worldZ <= 4567;
    if (!inHouse && !at(ctx, threshold, 1)) return;

    const through = () => at(ctx, threshold, 1);
    if (!through()) {
        await shortWalk(ctx, [2157, 4566]);
        for (let attempt = 0; attempt < 4 && !through(); attempt++) {
            if (await loc(ctx, 'leave-witch-house', [2158, 4566, 3270], through, { dialogs: [], timeout: 3_000 })) break;
            await ctx.sdk.sendWalk(...threshold, false);
            await waitForEffect(ctx, through, 2_000);
        }
        requireEffect(through(), 'Could not cross the witch’s doorway.');
    }

    // Leave the door's two tiles before the general walker can reopen it from outside.
    await shortWalk(ctx, [2159, 4566]);
    await shortWalk(ctx, [2156, 4570]);
    auditEvent('milestone', 'upass-witch-door-clear', { state: auditFrame(ctx.sdk.getState()) });
}

async function applyToDoll(ctx: QuestContext, id: number, pattern: RegExp) {
    requireEffect(await combine(ctx, id, doll, () => !held(ctx, id)), `Item ${id} did not transfer to the doll.`);
    await confirm(ctx, pattern, `The journal did not record the transfer of item ${id} to the doll.`);
}

async function dollAshes(ctx: QuestContext) {
    await dwarfCamp(ctx);
    if (!held(ctx, ashes)) {
        await makeRoom(ctx, 1);
        const tomb: Location = [2356, 9800, 3353];
        const light = () => loc(ctx, 'light-iban-tomb', tomb, () => !!held(ctx, ashes), { item: kit.tinderbox, timeout: 4_000 });
        await walk(ctx, 2355, 9801, 1);
        if (!await light()) {
            if (!held(ctx, brew)) {
                if (!held(ctx, kit.bucket)) await pickup(ctx, kit.bucket, [2309, 9801], 2);
                await walk(ctx, 2327, 9799, 2);
                requireEffect(await loc(ctx, 'fill-dwarf-brew', [2327, 9799, 3344],
                    () => !!held(ctx, brew), { item: kit.bucket }), 'The dwarf barrel did not fill the bucket.');
            }
            await walk(ctx, 2355, 9801, 1);
            requireEffect(await loc(ctx, 'pour-dwarf-brew', tomb, () => !held(ctx, brew), { item: brew }), 'The tomb did not take the brew.');
            await ctx.sdk.waitForTicks(3);
            requireEffect(await light(), 'Lighting the tomb did not yield Iban’s ashes.');
        }
    }
    await applyToDoll(ctx, ashes, components.ashes);
}

async function dollBlood(ctx: QuestContext) {
    if (!inSpiderCavern(ctx)) {
        await cavernWalk(ctx, [2113, 4729]);
        requireEffect(await loc(ctx, 'spider-tunnel', [2112, 4729, 3222], () => position(ctx).level === 0, { dialogs: [] }),
            'Could not descend to Kalrag.');
    }
    const atKalrag: Tile = [2356, 9911];
    await boostCavernAttack(ctx, 997);
    await walk(ctx, ...atKalrag, 3);
    const tick = ctx.sdk.getState()!.tick;
    const won = () => ctx.sdk.getState()!.gameMessages.some(message => message.tick > tick && /it smells horrific/i.test(message.text));
    await fightPassNpc(ctx, 997, atKalrag, [], won);
    await cavernWalk(ctx, [2113, 4729]);
    await confirm(ctx, components.blood, 'The journal did not record Kalrag’s blood.');
}

async function dollDove(ctx: QuestContext) {
    if (!held(ctx, dove)) {
        await makeRoom(ctx, 1);
        await cavernWalk(ctx, [2133, 4702]);
        if (held(ctx, gauntlets) || worn(ctx, gauntlets)) await equip(ctx, gauntlets);
        else await recoverHealth(ctx, 12);
        requireEffect(await loc(ctx, 'search-soulless-cage', [2134, 4702, 3351], () => !!held(ctx, dove)),
            'The Soulless cage did not yield Iban’s dove.');
        await ctx.sdk.waitForTicks(4);
    }
    await applyToDoll(ctx, dove, components.dove);
}

async function dollShadow(ctx: QuestContext) {
    if (!held(ctx, shadow)) {
        const demons: readonly [number, Tile, number][] = [
            [998, [2122, 4562], 1497], [999, [2134, 4565], 1498], [1000, [2132, 4554], 1499],
        ];
        for (const [id, tile, amulet] of demons) {
            if (held(ctx, amulet)) continue;
            await prepareCavernFight(ctx);
            await makeRoom(ctx, 1);
            await cavernWalk(ctx, tile);
            await boostCavernAttack(ctx, id);
            await fightPassNpc(ctx, id, tile, [amulet]);
        }
        await cavernWalk(ctx, [2136, 4577]);
        requireEffect(await loc(ctx, 'open-shadow-chest', [2136, 4578, 3274], () => !!held(ctx, shadow)),
            'The demon amulets did not open the shadow chest.');
    }
    await applyToDoll(ctx, shadow, components.shadow);
}

async function buyOrAcceptCampFood(ctx: QuestContext) {
    const { sdk } = ctx;
    const name = /^Kamen$/i;
    const approaches: readonly Tile[] = [[2326, 9800], [2326, 9801], [2325, 9800], [2325, 9799], [2325, 9801]];
    const doorAt = () => sdk.getState()?.nearbyLocs.find(door =>
        door.level === 0 && door.x === 2325 && door.z === 9800 &&
        door.optionsWithIndex.some(option => /^open$/i.test(option.text)));
    const life = position(ctx).lifeId;
    let rounds = 0;
    while (position(ctx).lifeId === life) {
        if (rounds++ % 5 === 0) questPhase('upass-wait-for-kamen', 'Finding a reachable approach to Kamen');
        for (const approach of approaches) {
            const door = doorAt();
            if (door?.reachable) {
                const option = door.optionsWithIndex.find(option => /^open$/i.test(option.text))!;
                await loc(ctx, 'open-kamen-door', [door.x, door.z, door.id], () => !doorAt(), { op: option.opIndex });
            }
            try {
                await exactWalk(ctx, approach);
            } catch (error) {
                if (!(error instanceof Error) || !error.message.startsWith('Could not reach ')) throw error;
                continue;
            }
            if (!sdk.getNearbyNpcs().some(npc => npc.id === 996 && npc.reachable !== false)) continue;
            try {
                await talk(ctx, name, [/^okay then\.$/i]);
                return;
            } catch (error) {
                if (!(error instanceof Error) || !/not reachable|Could not find Kamen/i.test(error.message)) throw error;
            }
        }
        await sdk.waitForTicks(5);
    }
    throw new Error('The active player changed while waiting to reach Kamen.');
}

function campMealCount({ sdk }: QuestContext) {
    return sdk.getInventory().filter(item => food.test(item.name)).length;
}

async function prepareCavernFight(ctx: QuestContext) {
    const minHp = Math.min(position(ctx).maxHp - 5, 83);
    if (campMealCount(ctx) < 8 || position(ctx).hp < minHp - 10) {
        await replenishCampFood(ctx, { meals: 11, minHp });
    }
}

async function boostCavernAttack(ctx: QuestContext, id: number) {
    const { sdk, bot } = ctx;
    const attack = sdk.getSkill('Attack');
    if (!attack || attack.level >= attack.baseLevel + 5) return;
    const potion = sdk.findInventoryItem(/^super attack\([1-4]\)$/i) ??
        sdk.findInventoryItem(/^attack potion\([1-4]\)$/i);
    if (!potion) return;
    const result = await bot.eatFood(potion);
    // The stat update can arrive before the potion script releases movement.
    if (result.success) await sdk.waitForTicks(5);
    auditEvent('check', 'upass-cavern-attack-boost', { id, message: result.message,
        before: attack.level, after: sdk.getSkill('Attack')?.level });
}

async function replenishCampFood(ctx: QuestContext, { meals = 8, minHp = 9 } = {}) {
    await dwarfCamp(ctx);
    questPhase('upass-camp-food', 'Replenishing food in the dwarf camp');
    while (true) {
        const supplies = ctx.sdk.getInventory().filter(item => !food.test(item.name) && !emptyFoodContainers.has(item.id));
        const target = Math.min(meals, 28 - supplies.length);
        requireEffect(target >= 3, 'Need three backpack slots for food from Kamen.');
        if (campMealCount(ctx) >= target) {
            if (position(ctx).hp >= minHp) return;
            await recoverHealth(ctx, minHp, { waitForRegeneration: true });
            continue;
        }
        await recoverHealth(ctx, 9, { waitForRegeneration: true });
        await makeRoom(ctx, 3);
        const previous = campMealCount(ctx);
        const { count: currentMeals } = await resolveItemSupply(ctx, {
            name: 'Underground Pass camp food', target: previous + 1, count: () => campMealCount(ctx),
            sources: [{ id: 'kamen-camp-food', acquire: () => buyOrAcceptCampFood(ctx) }],
        });
        auditEvent(currentMeals > previous ? 'milestone' : 'setback', 'upass-camp-food', { previous, currentMeals });
        requireEffect(currentMeals > previous, 'Kamen did not provide the expected food.');
    }
}

async function prepareDoll(ctx: QuestContext) {
    phase(ctx, 'doll', 'Completing the Doll of Iban');
    let current = await text(ctx);
    if (!area.nilhoof.test(current) || !held(ctx, doll) && area.doll.test(current)) {
        await dwarfCamp(ctx);
        await makeRoom(ctx, area.doll.test(current) ? 2 : 3);
        await talkAt(ctx, 2315, 9806, /^Nilhoof$/i, [], 12_000);
        await confirm(ctx, area.nilhoof, 'The journal did not record meeting Nilhoof.');
        current = await text(ctx);
    }
    if (!area.doll.test(current)) await witch(ctx);
    await leaveWitchHouse(ctx);
    if ((!held(ctx, gauntlets) && !worn(ctx, gauntlets) && !components.dove.test(current)) ||
        (!held(ctx, kit.tinderbox) && !components.ashes.test(current))) {
        await dwarfCamp(ctx);
        await makeRoom(ctx, Number(!held(ctx, kit.tinderbox)) + Number(!held(ctx, gauntlets) && !worn(ctx, gauntlets)));
        await talkAt(ctx, 2323, 9804, /^Klank$/i, [/take care Klank/i], 12_000);
    }
    if (!components.ashes.test(current)) await dollAshes(ctx);
    if (!components.blood.test(current)) {
        await prepareCavernFight(ctx);
        await dollBlood(ctx);
    }
    if (!components.dove.test(current)) await dollDove(ctx);
    if (!components.shadow.test(current)) await dollShadow(ctx);
    await confirm(ctx, /I have completed the doll/i, 'The journal did not confirm all four contributions to the doll.');
}

async function reachIbanWell(ctx: QuestContext) {
    const east: Tile = [2142, 4646];
    const west: Tile = [2135, 4646];
    const wellSide: Tile = [2135, 4647];

    if (position(ctx).worldX > west[0]) {
        await shortWalk(ctx, east);
        for (let attempt = 0; attempt < 8 && !at(ctx, west); attempt++) {
            await recoverHealth(ctx, position(ctx).maxHp, { waitForRegeneration: true });
            // Run through the bolt area and return to the nearer edge on a stalled crossing.
            const before = auditFrame(ctx.sdk.getState());
            const start = ctx.sdk.getState()!.tick;
            const reserve = Math.ceil(position(ctx).maxHp * 0.7);
            let lastX = position(ctx).worldX;
            let stalled = 0;
            await ctx.sdk.sendWalk(...west, true);
            while (!at(ctx, west) && ctx.sdk.getState()!.tick - start < 10) {
                await ctx.sdk.waitForTicks(1);
                const { worldX, hp } = position(ctx);
                stalled = worldX < lastX ? 0 : stalled + 1;
                if (worldX >= 2139 && (hp < reserve || stalled >= 3)) break;
                if (worldX > lastX || stalled === 2) await ctx.sdk.sendWalk(...west, true);
                lastX = worldX;
            }
            const crossed = at(ctx, west);
            auditEvent(crossed ? 'check' : 'setback', 'upass-iban-bolt-crossing', {
                attempt: attempt + 1, observed: crossed, before, after: auditFrame(ctx.sdk.getState()),
            });
            if (crossed) break;
            // Finish toward the nearest safe edge if a late bolt stops the run.
            const safe = position(ctx).worldX <= 2138 ? west : east;
            await ctx.sdk.sendWalk(...safe, true);
            requireEffect(await waitForEffect(ctx, () => at(ctx, safe), 3_000), 'Could not reach the safe edge of Iban’s bolt area.');
            auditEvent('milestone', 'upass-iban-safe-edge', { state: auditFrame(ctx.sdk.getState()) });
        }
    }
    requireEffect(position(ctx).worldX <= west[0], 'Could not cross Iban’s bolt area from the east edge.');
    await shortWalk(ctx, wellSide);
    await recoverHealth(ctx, position(ctx).maxHp, { waitForRegeneration: true });
    await makeRoom(ctx, 2);
}

async function defeatIban(ctx: QuestContext) {
    phase(ctx, 'iban', 'Taking the completed doll to Iban’s temple');
    const inside = () => onComponent(ctx, 1, [2142, 4647]);
    if (!inside()) {
        if (campMealCount(ctx) < 3 && position(ctx).hp < position(ctx).maxHp) await replenishCampFood(ctx);
        const disciples: Tile = [2150, 4648];
        await cavernWalk(ctx, disciples);
        if ((!held(ctx, robeTop) && !worn(ctx, robeTop)) || (!held(ctx, robeBottom) && !worn(ctx, robeBottom))) {
            await fightPassNpc(ctx, 1002, disciples, [robeTop, robeBottom]);
        }
        await equip(ctx, robeTop);
        await equip(ctx, robeBottom);
        const slots = ctx.sdk.getEquipment().filter(item => item.id !== robeTop && item.id !== robeBottom);
        await makeRoom(ctx, slots.length + 2);
        for (const slot of slots) {
            const result = await ctx.bot.unequipItem(slot);
            requireEffect(!worn(ctx, slot.id), result.message);
        }
        await exactWalk(ctx, [2145, 4647]);
        await recoverHealth(ctx, position(ctx).maxHp, { waitForRegeneration: true });
        requireEffect(await loc(ctx, 'enter-iban-temple', [2143, 4647, 3334], inside, { timeout: 12_000 }),
            'Iban’s temple did not admit the player wearing only the Zamorak robes.');
    }
    await reachIbanWell(ctx);
    requireEffect(await loc(ctx, 'throw-doll-into-well', finalAltar, () => at(ctx, [2482, 9607]), { item: doll, timeout: 20_000 }),
        'Iban’s temple did not register the doll and the escape landing.');
    requireEffect(held(ctx, 1409), 'Iban’s staff was not observed after the ritual.');
    await confirm(ctx, area.defeated, 'The journal did not record Iban’s defeat.');
}

async function finishQuest(ctx: QuestContext) {
    phase(ctx, 'report-to-lathas', 'Reporting Iban’s defeat to King Lathas');
    if (position(ctx).worldZ > 9000) {
        if (position(ctx).worldZ < 9650) {
            await walk(ctx, 2443, 9607, 2);
            await talkAt(ctx, 2443, 9607, /^Koftik$/i, [], 12_000);
            requireEffect(await waitForEffect(ctx, () => at(ctx, [2481, 9717]), 10_000), 'Koftik did not lead the player to the cave entrance.');
        }
        await walk(ctx, 2494, 9716, 2);
        requireEffect(await loc(ctx, 'leave-underground-pass', caveExit, () => position(ctx).worldZ < 4000),
            'Could not leave the Underground Pass.');
    }
    const points = ctx.sdk.getState()?.questPoints;
    requireEffect(points !== undefined, 'Quest point count unavailable.');
    await cityGate(ctx, false);
    await talkKing(ctx);
    requireEffect(await waitForEffect(ctx, () => readQuest(ctx, journal) === 'complete' &&
        (ctx.sdk.getState()?.questPoints ?? 0) >= points + 5, 12_000), 'The completed journal and five quest points were not both observed.');
    await ctx.bot.closeInterface();
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    await ctx.bot.closeInterface();
}

/** Revisit the unlocked cavern using the route from the completed quest. */
export async function reachCompletedPassCavern(ctx: QuestContext) {
    requireEffect(readQuest(ctx, journal) === 'complete', 'The Underground Pass journal must be complete.');
    if (position(ctx).worldZ < 4000) await enterPass(ctx);
    if (inUpperPass(ctx)) await firstWell(ctx, true);
    if (inOuterPass(ctx)) await middlePass(ctx, true);
}

async function undergroundPass(ctx: QuestContext) {
    if (at(ctx, othainianBridgeEdge, 1) && position(ctx).hp < 30) await restAwayFromOthainian(ctx);
    phase(ctx, 'preflight', 'Checking Underground Pass requirements');
    await waitForQuestJournal(ctx, biohazardJournal, 'available', 12_000);
    requireEffect(readQuest(ctx, biohazardJournal) === 'complete', 'Underground Pass requires Biohazard.');
    requireEffect(questSkill(ctx, 'Ranged') >= 25, 'Underground Pass requires 25 Ranged.');
    let current = await text(ctx);
    if (area.defeated.test(current)) {
        await finishQuest(ctx);
        return;
    }
    if (!area.cavern.test(current) || position(ctx).worldZ < 4000 || inOuterPass(ctx)) {
        requireEffect(questSkill(ctx, 'Thieving') >= 50, 'This Underground Pass route requires 50 Thieving for the rat-pit gates.');
    }
    await retreatForSwampRope(ctx);
    if (position(ctx).worldZ < 4000) {
        if (position(ctx).level === 1 && position(ctx).worldX >= 2568 && position(ctx).worldX <= 2589 &&
            position(ctx).worldZ >= 3287 && position(ctx).worldZ <= 3301) {
            await changeFloor(ctx, 'down', 2571, 3295, 5);
        }
        await prepareUndergroundPass(ctx);
    }
    if (/I can start this quest/i.test(current)) {
        phase(ctx, 'start', 'Meeting King Lathas');
        await talkKing(ctx);
        await confirm(ctx, /king lathas asked me to meet/i, 'King Lathas did not start Underground Pass.');
        current = await text(ctx);
    }
    if (position(ctx).worldZ < 4000) await enterPass(ctx);
    if (!area.firstWell.test(current) || inUpperPass(ctx)) {
        await firstWell(ctx, area.firstWell.test(current));
        current = await text(ctx);
    }
    if (!area.cavern.test(current) || inOuterPass(ctx)) await middlePass(ctx, area.cavern.test(current));
    await prepareDoll(ctx);
    await defeatIban(ctx);
    await finishQuest(ctx);
}

export const runFleetTask = defineToolkitQuest('Underground Pass', journal, undergroundPass, null);

if (import.meta.main) await runFleetTask();

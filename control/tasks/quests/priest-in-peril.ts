// Quest route adapted from q-priest-in-peril.ts. See STUN-LICENSE.md.
import { groundItem, questPhase, readQuest, talk, talkAt, type QuestContext } from './shared';
import { defineRecoverableToolkitQuest, executeToolkitQuest, settleQuestReward, toolkitFight, toolkitJournal, toolkitLoc } from './toolkit-quest';
import { crossAt } from './burthorpe-quest';
import { journalEvidence, normalizeJournal } from '../../quest-progress';
import { auditEvent } from '../../../sdk/audit-trace';
import type { DialogEntry } from '../../../sdk/types';
import { ensureAvailableStock } from '../item-providers';
import { ensureQuestMeals } from '../quest-meals';
import { mealItems } from '../food';
import { routeActions } from './route-actions';

const journal = 8115;
const bucket = { id: 1925, name: 'Bucket', count: 1 };

export function priestMeals(count: (id: number) => number) {
    let needed = 2;
    const supplies = [];
    for (const item of mealItems) {
        const take = Math.min(needed, count(item.id));
        if (take) supplies.push({ ...item, count: take });
        needed -= take;
        if (!needed) return supplies;
    }
    throw new Error('Missing meals after preparation for the temple.');
}
const essence = (count: number) => ({ id: 1436, name: 'Rune essence', count });

// The journal always says fifty. Empty-handed dialogue reports the saved
// remainder, including deliveries made by another session.
export function drezelRemaining(history: readonly DialogEntry[], startTick: number) {
    for (const entry of [...history].reverse()) {
        if (entry.tick <= startTick) continue;
        const line = entry.text.join(' ').replace(/\s+/g, ' ');
        if (/Bring me fifty Rune Essence/i.test(line)) return 50;
        const match = /\bI need (\d+) more\b/i.exec(line);
        if (match && Number(match[1]) > 0 && Number(match[1]) < 50) return Number(match[1]);
    }
    throw new Error('No current essence balance from Drezel.');
}

// Stand short of the gate's wall tile. Targeting the wall itself can make
// the walker open the gate, cross it and reopen it to walk back.
export function crossMausoleumGate(ctx: QuestContext, direction: 'south' | 'north' | 'east' | 'west') {
    const { player } = routeActions(ctx);
    switch (direction) {
        case 'south':
            return crossAt(ctx, [3405, 9896], [3405, 9895], 3444, () => player().worldZ <= 9894);
        case 'north':
            return crossAt(ctx, [3405, 9894], [3405, 9895], 3444,
                () => player().worldX < 3410 && player().worldZ >= 9895);
        case 'east':
            return crossAt(ctx, [3430, 9897], [3431, 9897], 3445, () => player().worldX >= 3432);
        case 'west':
            return crossAt(ctx, [3432, 9897], [3431, 9897], 3445, () => player().worldX <= 3431);
    }
}

export async function leaveMausoleum(ctx: QuestContext) {
    const { player, loc } = routeActions(ctx);
    const inside = () => {
        const {worldX: x, worldZ: z, level} = player();
        return level === 0 && x >= 3398 && x <= 3445 && z >= 9880 && z <= 9912;
    };
    if (!inside()) return;
    if (readQuest(ctx, journal) === 'complete') await settleQuestReward(ctx, journal);
    questPhase('priest-return', 'Leave the mausoleum through the temple ladder');
    if (player().worldX >= 3432) await crossMausoleumGate(ctx, 'west');
    if (player().worldX >= 3410 || player().worldZ < 9895) await crossMausoleumGate(ctx, 'north');
    await loc(1755,3405,9907,() => player().worldZ < 6400,{stand:[3405,9906]});
}

export function drezelApproach(x: number, z: number): readonly [number, number] | undefined {
    if (x !== 3416) return undefined;
    // The bed starts at (3417,3491). Stay on Drezel’s side of the bars
    // and approach along the entry column unless he occupies the landing.
    if (z === 3489) return [3417,3489] as const;
    return [3416,z + Math.sign(3489 - z)] as const;
}

async function priest(ctx: QuestContext) {
    const { sdk } = ctx;
    const { player, count, loc, kit, arrive, give, nearestNpc, speakThrough, confirm } = routeActions(ctx);
    const x = () => player().worldX, z = () => player().worldZ, level = () => player().level;
    const underground = () => z() > 9800;
    const temple = () => x() >= 3409 && x() <= 3420 && z() >= 3481 && z() <= 3496;
    async function fight(id: number, px: number, pz: number) {
        await arrive(px,pz,3);
        const state = await sdk.waitForCondition(s => s.nearbyNpcs.some(n => n.id === id && n.hp !== 0), 10_000);
        const npc = state.nearbyNpcs.find(n => n.id === id && n.hp !== 0);
        if (!npc) throw new Error('Missing opponent ' + id);
        await toolkitFight(ctx,npc);
    }
    async function cellar() {
        await arrive(3405,3506,0);
        if ((await toolkitLoc(ctx,3405,3507,[1568,1570])).id === 1568)
            await loc(1568,3405,3507,() => !!sdk.getState()?.nearbyLocs.some(l =>
                l.id === 1570 && l.x === 3405 && l.z === 3507));
        await loc(1570,3405,3507,underground);
    }
    async function reachDrezel() {
        if (!underground()) await cellar();
        if (x() >= 3432) return;
        if (x() <= 3410 && z() >= 9895) await crossMausoleumGate(ctx, 'south');
        await crossMausoleumGate(ctx, 'east');
    }
    async function askDrezel() {
        if (count(1436) || count(1437)) throw new Error('Ask Drezel without any rune essence or notes.');
        await reachDrezel();
        const tick = sdk.getState()!.tick;
        await talkAt(ctx,3440,9894,/^drezel$/i);
        const remaining = drezelRemaining(sdk.getState()!.recentDialogs, tick);
        auditEvent('check', 'priest-essence-balance', { remaining, source: 'drezel' });
        return remaining;
    }
    const surface = () => loc(1755,3405,9907,() => !underground(),{stand:[3405,9906]});
    async function upstairs() {
        if (level()===2 && temple()) return;
        await crossAt(ctx, [3407, 3488], [3408, 3488], 3490, temple);
        await loc(1738,3417,3484,() => level()===1,{stand:[3416,3485]});
        await loc(1747,3410,3485,() => level()===2,{stand:[3410,3486]});
    }
    async function outside() {
        if (level() === 2) await loc(1746,3410,3485,() => level()===1,{stand:[3410,3486]});
        if (level() === 1) await loc(1740,3417,3485,() => level()===0,{stand:[3416,3485]});
        await crossAt(ctx, [3409, 3488], [3408, 3488], 3490, () => !temple());
    }
    const cell = (enter: boolean) => crossAt(ctx, [enter ? 3414 : 3416, 3489], [3415, 3489], 3463,
        () => (x() >= 3416) === enter);

    async function enterCell() {
        await cell(true);
        // Drezel can occupy the entry tile. Approaching him from the west
        // would put the player back behind the locked side of the gate.
        const npc = await nearestNpc(1048);
        const stand = drezelApproach(npc.tileX ?? npc.x,npc.tileZ ?? npc.z);
        if (stand) {
            await arrive(...stand,0);
            auditEvent('check', 'priest-cell-approach', {
                npc: [npc.tileX ?? npc.x, npc.tileZ ?? npc.z], tile: [x(),z(),level()], tick: sdk.getState()!.tick,
            });
        }
    }

    const page = await toolkitJournal(ctx, journal, /^priest in peril/i);
    const done = new Set(journalEvidence(journal,page));
    const text = normalizeJournal(page);
    if (page && !text.includes('i spoke to king roald')) throw new Error('Unrecognized Priest in Peril journal');
    const downstairs = done.has('salve') || text.includes('i should head downstairs to the monument');
    // Resume from a known side of each obstacle. A stored journal does not
    // indicate which gate the player last crossed.
    let introduced = done.has('salve');
    let remaining = introduced ? undefined : 50;
    if (introduced && !count(1436) && !count(1437) && underground()) remaining = await askDrezel();
    if (underground()) await leaveMausoleum(ctx);
    const resumeCell = level()===2 && done.has('free') && !downstairs &&
        (done.has('coffin') || count(2953)>0 || count(2954)>0);
    if (temple() && !resumeCell) {
        if (level()===2 && done.has('free') && x()>=3416) await cell(false);
        await outside();
    }
    if (!done.has('roald')) questPhase('priest-guardian','Investigate the temple for King Roald');
    // Reserve two working slots and cap food even after a full thieving load.
    if (!page) {
        // Resolve bulk production before the kit. Mining can bank the whole pack.
        await ensureAvailableStock(ctx, 1436, 50);
        await kit([bucket], [], 4);
        await ensureQuestMeals(ctx, 2, { protectIds: [bucket.id], freeSlots: 2 });
        await kit([essence(23), bucket, ...priestMeals(count)], [], 2);
        await arrive(3221,3474,4);
        await talkAt(ctx,3221,3474,/^king roald$/i,[/^sure/i]);
        await confirm('Roald',() => readQuest(ctx,journal)==='in-progress');
    }
    if (!done.has('roald')) {
        if (!done.has('guardian')) {
            if (!done.has('temple'))
                await speakThrough(3490,3408,3488,[/Roald sent me/i,/^sure/i],[3408,3488]);
            await cellar();
            await fight(1047,3405,9903);
            await surface();
        }
        await talkAt(ctx,3221,3474,/^king roald$/i);
    }

    if (!downstairs) {
        if (!done.has('free')) questPhase('priest-key','Find the golden key and speak through the cell door');
        if (!done.has('free') && !count(2945) && !count(2944)) {
            await crossAt(ctx, [3407, 3488], [3408, 3488], 3490, temple);
            await fight(1046,3413,3488);
            await groundItem(ctx,/^golden key$/i,3413,3488);
        }
        if (!done.has('cell')) {
            await upstairs();
            await speakThrough(3463,3415,3489,[/tell me anyway/i,/^yes/i],[3415,3489]);
            await outside();
        } else if (temple() && !resumeCell) await outside();
        const needKey = !done.has('free') && !count(2945);
        const needWater = !done.has('coffin') && !count(2953) && !count(2954);
        if (needKey || needWater) {
            if (needWater && !count(bucket.id)) {
                await kit([bucket], [1436, 2944, 2945, ...mealItems.map(i => i.id)], 1);
            }
            await cellar();
            await crossMausoleumGate(ctx, 'south');
            // On a fresh save with no monument examined the key is on grave three.
            if (needKey) await loc(3495,3428,9890,() => count(2945)>0,{item:2944,stand:[3427,9890]});
            if (needWater) await loc(3485,3423,9890,() => count(2953)>0,{item:1925,stand:[3423,9891]});
            await crossMausoleumGate(ctx, 'north');
            await surface();
        }
        questPhase('priest-coffin','Free Drezel and bless the coffin');
        await upstairs();
        if (!done.has('free')) await loc(3463,3415,3489,() => !count(2945),{item:2945,stand:[3414,3489]});
        if (!done.has('coffin')) {
            if (!count(2954)) {
                await enterCell();
                await give(2953,1048,[3417,3489],() => count(2954)>0);
                await cell(false);
            }
            await loc(3480,3413,3486,() => !count(2954),{item:2954,stand:[3414,3486]});
        }
        await enterCell();
        await talk(ctx,/^drezel$/i,[]);
        await cell(false);
        await outside();
    }

    // Offer carried essence first on a resume. If that leaves a balance,
    // ask before making another bank or mine trip.
    while (readQuest(ctx,journal) !== 'complete') {
        questPhase('priest-essence','Bring Drezel fifty unnoted rune essence');
        if (!count(1436)) {
            if (remaining === undefined) {
                if (count(1437)) await kit([], [], 1);
                remaining = await askDrezel();
                await leaveMausoleum(ctx);
            }
            const batch = Math.min(27, remaining);
            await ensureAvailableStock(ctx, 1436, batch);
            await kit([essence(batch)], [], 1);
        }
        const before = count(1436);
        if (!before) throw new Error('No unnoted rune essence for Drezel.');
        await reachDrezel();
        if (!introduced) await talkAt(ctx,3440,9894,/^drezel$/i);
        introduced = true;
        await give(1436,1049,[3440,9894],() => count(1436)===0 || readQuest(ctx,journal)==='complete');
        if (readQuest(ctx,journal) === 'complete') break;
        const given = before - count(1436);
        if (given < 1) throw new Error('No rune essence accepted by Drezel.');
        remaining = remaining === undefined ? await askDrezel() : remaining - given;
        if (remaining <= 0) break;
        await leaveMausoleum(ctx);
    }
    await confirm('Drezel',() => readQuest(ctx,journal)==='complete');
}

// Inline callers keep the existing connection and verify the same journal and exit as Fleet Desk.
export function priestInPeril(ctx: QuestContext) {
    return executeToolkitQuest(ctx, 'Priest in Peril', journal, priest, leaveMausoleum);
}

export const runFleetTask = defineRecoverableToolkitQuest('Priest in Peril', journal, priest, leaveMausoleum);
if (import.meta.main) await runFleetTask();

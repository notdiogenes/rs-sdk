// Quest route adapted from q-priest-in-peril.ts. See STUN-LICENSE.md.
import { groundItem, questPhase, readQuest, talk, talkAt, type QuestContext } from './shared';
import { defineToolkitQuest, settleQuestReward, toolkitFight, toolkitJournal, toolkitLoc } from './toolkit-quest';
import { crossAt } from './burthorpe-quest';
import { routeActions } from './route-actions';

const journal = 8115;
const essence = (count: number) => ({ id: 1436, name: 'Rune essence', count });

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

async function priest(ctx: QuestContext) {
    const { sdk } = ctx;
    const { player, count, loc, kit, arrive, give, speakThrough, confirm } = routeActions(ctx);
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
    const surface = () => loc(1755,3405,9907,() => !underground(),{stand:[3405,9906]});
    async function upstairs() {
        await crossAt(ctx, [3407, 3488], [3408, 3488], 3490, temple);
        await loc(1738,3417,3484,() => level()===1,{stand:[3416,3485]});
        await loc(1747,3410,3485,() => level()===2,{stand:[3410,3486]});
    }
    async function outside() {
        await loc(1746,3410,3485,() => level()===1,{stand:[3410,3486]});
        await loc(1740,3417,3485,() => level()===0,{stand:[3416,3485]});
        await crossAt(ctx, [3409, 3488], [3408, 3488], 3490, () => !temple());
    }
    const cell = (enter: boolean) => crossAt(ctx, [enter ? 3414 : 3416, 3489], [3415, 3489], 3463,
        () => (x() >= 3416) === enter);

    const page = await toolkitJournal(ctx, journal, /^priest in peril/i);
    if (page && !/I spoke to King Roald/i.test(page)) throw new Error('Unrecognized Priest in Peril journal');
    if (/found the real Drezel|I used a key|followed Drezel downstairs/i.test(page))
        throw new Error('Check Drezel and quest items before resuming this temple stage.');
    if (underground()) await surface();
    questPhase('priest-guardian','Investigate the temple for King Roald');
    // Reserve two working slots and cap food even after a full thieving load.
    if (!page) {
        await kit([essence(23), {id:1925,name:'Bucket',count:1}, {id:385,name:'Shark',count:2}], [], 2);
        await arrive(3221,3474,4);
        await talkAt(ctx,3221,3474,/^king roald$/i,[/^sure/i]);
        await confirm('Roald',() => readQuest(ctx,journal)==='in-progress');
    }
    if (!/When I told Roald/i.test(page)) {
        if (!/which I did easily/i.test(page)) {
            if (!/spoke through the locked door/i.test(page))
                await speakThrough(3490,3408,3488,[/Roald sent me/i,/^sure/i],[3408,3488]);
            await cellar();
            await fight(1047,3405,9903);
            await surface();
        }
        await talkAt(ctx,3221,3474,/^king roald$/i);
    }

    questPhase('priest-key','Find the golden key and speak through the cell door');
    await crossAt(ctx, [3407, 3488], [3408, 3488], 3490, temple);
    await fight(1046,3413,3488);
    await groundItem(ctx,/^golden key$/i,3413,3488);
    await upstairs();
    await speakThrough(3463,3415,3489,[/tell me anyway/i,/^yes/i],[3415,3489]);
    await outside();
    await cellar();
    await crossMausoleumGate(ctx, 'south');
    // On a fresh save with no monument examined the key is on grave three.
    await loc(3495,3428,9890,() => count(2945)>0,{item:2944,stand:[3427,9890]});
    await loc(3485,3423,9890,() => count(2953)>0,{item:1925,stand:[3423,9891]});
    await crossMausoleumGate(ctx, 'north');
    await surface();

    questPhase('priest-coffin','Free Drezel and bless the coffin');
    await upstairs();
    await loc(3463,3415,3489,() => !count(2945),{item:2945,stand:[3414,3489]});
    await cell(true);
    await give(2953,1048,[3417,3489],() => count(2954)>0);
    await cell(false);
    await loc(3480,3413,3486,() => !count(2954),{item:2954,stand:[3414,3486]});
    await cell(true);
    await talk(ctx,/^drezel$/i,[]);
    await cell(false);
    await outside();

    questPhase('priest-essence','Bring Drezel fifty unnoted rune essence');
    for (const batch of [23,27]) {
        if (batch === 27) await kit([essence(27)],[],1);
        if (count(1436) !== batch) throw new Error('Expected ' + batch + ' unnoted rune essence for Drezel.');
        await cellar();
        await crossMausoleumGate(ctx, 'south');
        await crossMausoleumGate(ctx, 'east');
        if (batch === 23) await talkAt(ctx,3440,9894,/^drezel$/i);
        await give(1436,1049,[3440,9894],() => count(1436)===0);
        if (batch === 23) await leaveMausoleum(ctx);
    }
    await confirm('Drezel',() => readQuest(ctx,journal)==='complete');
}

export const runFleetTask = defineToolkitQuest('Priest in Peril', journal, priest, null, leaveMausoleum);
if (import.meta.main) await runFleetTask();

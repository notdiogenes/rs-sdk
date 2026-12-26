// Fresh-journal bench route adapted from q-priest-in-peril.ts. See STUN-LICENSE.md.
import { groundItem, questPhase, readQuest, talk, talkAt, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitFight, toolkitLoc } from './toolkit-quest';
import { routeActions } from './route-actions';

const journal = 8115;
const essence = (count: number) => ({ id: 1436, name: 'Rune essence', count });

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
        await loc(3490,3408,3488,temple,{stand:[3408,3488]});
        await loc(1738,3417,3484,() => level()===1,{stand:[3416,3485]});
        await loc(1747,3410,3485,() => level()===2,{stand:[3410,3486]});
    }
    async function outside() {
        await loc(1746,3410,3485,() => level()===1,{stand:[3410,3486]});
        await loc(1740,3417,3485,() => level()===0,{stand:[3416,3485]});
        await loc(3490,3408,3488,() => !temple(),{stand:[3409,3488]});
    }
    const south = () => loc(3444,3405,9895,() => z()<=9894,{stand:[3405,9895]});
    const north = () => loc(3444,3405,9895,() => z()>=9895 && x()<3410,{stand:[3405,9894]});
    const cell = (enter: boolean) => loc(3463,3415,3489,() => (x()>=3416)===enter,
        {stand:[enter ? 3415 : 3416,3489]});

    if (readQuest(ctx,journal) !== 'not-started') throw new Error('Priest in Peril bench requires a new journal');
    questPhase('priest-guardian','Investigate the temple for King Roald');
    await kit([essence(23),{id:1925,name:'Bucket',count:1}], [385], 2);
    await talkAt(ctx,3221,3474,/^king roald$/i,[/^sure/i]);
    await confirm('Roald',() => readQuest(ctx,journal)==='in-progress');
    await speakThrough(3490,3408,3488,[/Roald sent me/i,/^sure/i],[3408,3488]);
    await cellar();
    await fight(1047,3405,9903);
    await surface();
    await talkAt(ctx,3221,3474,/^king roald$/i);

    questPhase('priest-key','Find the golden key and speak through the cell door');
    await loc(3490,3408,3488,temple,{stand:[3408,3488]});
    await fight(1046,3413,3488);
    await groundItem(ctx,/^golden key$/i,3413,3488);
    await upstairs();
    await speakThrough(3463,3415,3489,[/tell me anyway/i,/^yes/i],[3415,3489]);
    await outside();
    await cellar();
    await south();
    // On a fresh save with no monument examined the key is on grave three.
    await loc(3495,3428,9890,() => count(2945)>0,{item:2944,stand:[3427,9890]});
    await loc(3485,3423,9890,() => count(2953)>0,{item:1925});
    await north();
    await surface();

    questPhase('priest-coffin','Free Drezel and bless the coffin');
    await upstairs();
    await loc(3463,3415,3489,() => !count(2945),{item:2945,stand:[3415,3489]});
    await cell(true);
    await give(2953,1048,[3417,3489],() => count(2954)>0);
    await cell(false);
    await loc(3480,3413,3486,() => !count(2954),{item:2954});
    await cell(true);
    await talk(ctx,/^drezel$/i,[]);
    await cell(false);
    await outside();

    questPhase('priest-essence','Bring Drezel fifty unnoted rune essence');
    for (const batch of [23,27]) {
        if (batch === 27) await kit([essence(27)],[],1);
        await cellar();
        await south();
        await loc(3445,3431,9897,() => x()>=3432,{stand:[3431,9897]});
        if (batch === 23) await talkAt(ctx,3440,9894,/^drezel$/i);
        await give(1436,1049,[3440,9894],() => count(1436)===0);
        if (batch === 23) {
            await loc(3445,3431,9897,() => x()<=3431,{stand:[3432,9897]});
            await north();
            await surface();
        }
    }
    await confirm('Drezel',() => readQuest(ctx,journal)==='complete');
}

export const runFleetTask = defineToolkitQuest('Priest in Peril', journal, priest);
if (import.meta.main) await runFleetTask();

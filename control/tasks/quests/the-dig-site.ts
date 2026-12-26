// Fresh-journal bench route adapted from q-the-digsite.ts. See STUN-LICENSE.md.
import { continueDialog, groundItem, questPhase, readQuest, type QuestContext } from './shared';
import { defineToolkitQuest } from './toolkit-quest';
import { routeActions } from './route-actions';
import { pocketCooldown } from '../pickpocket-timing';

const journal = 7354;
const examiner = [3361,3342] as const;
const students = [3358,3408] as const;
const expert = [3355,3334] as const;
const workman = [3358,3386] as const;
const answers = [
    /^The study of the earth, its contents, and history/i, /^All that have passed the appropriate Earth Sciences exam/i,
    /^Gloves and boots to be worn at all times/i, /^Samples taken in rough form/i,
    /^Finds must be carefully handled, and gloves worn/i, /^Always handle with care; strike cleanly/i,
    /^Samples cleaned, and carried only in specimen jars/i, /^Brush carefully and slowly using short strokes/i,
    /^Handle bones very carefully/i,
];
const brush = {id:670,name:'Specimen brush',count:1};
const supplies = [
    {id:1978,name:'Cup of tea',count:1}, {id:1609,name:'Opal',count:1}, {id:954,name:'Rope',count:2},
    {id:229,name:'Vial',count:1}, {id:973,name:'Charcoal',count:1}, {id:233,name:'Pestle and mortar',count:1},
    {id:590,name:'Tinderbox',count:1},
];

// The examiner consumes the letter and immediately presents an exam without
// any correct choices. This is a chat dialogue, not an open main interface.
export async function leaveInitialExam({sdk}: QuestContext) {
    await sdk.waitForCondition(s => !s.inventory.some(i => i.id === 683), 5_000);
    if (sdk.getDialog()?.isOpen) {
        const closed = await sdk.sendCloseModal();
        if (!closed.success) throw new Error(closed.message);
        await sdk.waitForCondition(s => !s.dialog.isOpen, 5_000);
    }
}

export async function waitForWorkmanSafety({sdk}: QuestContext) {
    const start = sdk.getState()?.player;
    if (!start || start.isDead) throw new Error('Missing player after workman attempt');
    if (!start.combat.inCombat) return;
    const state = await sdk.waitForCondition(s => !s.player || s.player.isDead ||
        s.player.lifeId !== start.lifeId || !s.player.combat.inCombat, 180_000);
    if (!state.player || state.player.isDead || state.player.lifeId !== start.lifeId)
        throw new Error('Player changed after workman attempt');
}

async function digSite(ctx: QuestContext) {
    const { sdk } = ctx;
    const { player, count, slot, kit, loc, arrive, give, confirm, nearestNpc } = routeActions(ctx);
    if (readQuest(ctx,journal)!=='not-started') throw new Error('The Dig Site bench requires a new journal');
    const held = (id: number) => () => count(id)>0;
    const cave = () => player().worldZ>9000;
    async function npc(id: number, tile: readonly [number,number], choices: RegExp[] = [], stopAt?: RegExp) {
        await arrive(...tile,3);
        const result = await ctx.bot.talkTo(await nearestNpc(id));
        if (!result.success) throw new Error(result.message);
        await continueDialog(ctx,choices,80,stopAt);
    }
    async function mix(a: number,b: number,result: number) {
        const action = await sdk.sendUseItemOnItem(slot(a),slot(b));
        if (!action.success) throw new Error(action.message);
        await confirm('mixture ' + result,held(result));
    }

    questPhase('dig-site-letter','Get the curator’s recommendation');
    await kit(supplies,[385],12);
    await npc(618,examiner,[/^Can I take an exam/i]);
    await confirm('exam letter',held(682));
    await give(682,646,[3256,3446],held(683));
    // The examiner immediately starts an exam with no correct answer.
    await npc(618,examiner,[],/^The study of gardening/i);
    await leaveInitialExam(ctx);

    questPhase('dig-site-samples','Pan, search and pickpocket for the students');
    await loc(2358,3357,3372,held(673));
    await npc(620,[3375,3376]);
    await confirm('tea accepted',() => !count(1978));
    await groundItem(ctx,/^panning tray$/i,3369,3378);
    await arrive(3376,3374,2);
    const point = (await sdk.scanNearbyLocs(12)).filter(l => l.id===2363 && l.reachable!==false)
        .sort((a,b)=>a.distance-b.distance)[0];
    if (!point) throw new Error('No reachable panning point');
    const examSupplies = supplies.filter(s => s.id !== 1978);
    for (let n=0; n<100 && !count(672); n++) {
        if (sdk.getInventory().length>=27) await kit(examSupplies,[385,673,677],4);
        await loc(2363,point.x,point.z,held(679));
        const result = await sdk.sendUseItem(slot(679),2);
        if (!result.success) throw new Error(result.message);
        await confirm('tray searched',held(677));
    }
    await confirm('panning sample',held(672));
    // Panning can fill the pack with gems. Make room before the first
    // pickpocket, while the player is still safe to bank.
    if (sdk.getInventory().length > 20) await kit(examSupplies,[385,672,673],8);
    for (let n=0; n<80 && (!count(671) || !count(670)); n++) {
        if (sdk.getInventory().length>=27) {
            await waitForWorkmanSafety(ctx);
            const keep = count(670) ? [...examSupplies, brush] : examSupplies;
            await kit(keep,[385,671,672,673],4);
        }
        await arrive(...workman,3);
        const target = await nearestNpc(613);
        const result = await ctx.bot.pickpocketNpc(target);
        if (result.reason === 'dispatch_failed' || result.reason === 'no_pickpocket_option') throw new Error(result.message);
        await sdk.waitForTicks(Math.max(1, pocketCooldown(result,target.name,sdk.getState()!.tick)));
        await continueDialog(ctx);
    }
    await confirm('sample and brush',() => !!count(671) && !!count(670));
    for (const [sample,student] of [[673,617],[671,615],[672,616]] as const)
        await give(sample,student,students,() => !count(sample));

    questPhase('dig-site-exams','Pass all three Earth Sciences exams');
    await npc(618,examiner,[/^Yes, I certainly am/i,...answers]);
    await confirm('trowel',held(676));
    for (const cert of [692,693]) {
        for (const id of [615,616,617]) await npc(id,students);
        if (cert===693 && count(1609)) {
            await npc(617,students);
            await confirm('opal delivered',() => !count(1609));
        }
        await npc(618,examiner,[/^I am ready for the (next|last) exam/i,...answers]);
        await confirm('certificate',held(cert));
    }

    questPhase('dig-site-permit','Identify the talisman and obtain excavation access');
    await arrive(3364,3378,2);
    const open = await sdk.sendUseItemOnLoc(slot(676),3364,3378,2359);
    if (!open.success) throw new Error(open.message);
    await sdk.waitForCondition(s=>s.dialog.isOpen,8000);
    await continueDialog(ctx);
    await loc(2359,3364,3378,held(702),{item:229});
    // Each level-three dig needs a free slot. Bank incidental loot while
    // preserving the liquid, tools and both ropes for the shafts.
    const digSupplies = [...supplies.filter(s => ![1978,1609,229].includes(s.id)), brush];
    if (sdk.getInventory().length>=26) await kit(digSupplies,[385,676,702],4);
    await loc(2356,3359,3398,held(669));
    for (let n=0; n<300 && !count(681); n++) {
        if (sdk.getInventory().length>=27) await kit(digSupplies,[385,669,676,702],4);
        await arrive(3353,3408,0);
        const soil = (await sdk.scanNearbyLocs(3)).find(l => [2376,2377,2378].includes(l.id)
            && l.x===3353 && l.z===3408);
        if (!soil) throw new Error('Missing level three soil');
        const dig = await sdk.sendUseItemOnLoc(slot(676),soil.x,soil.z,soil.id);
        if (!dig.success) throw new Error(dig.message);
        await sdk.waitForTicks(7);
        await continueDialog(ctx);
    }
    await confirm('talisman',held(681));
    await give(681,619,expert,held(696));
    await give(702,619,expert,held(703));
    await give(696,613,workman,() => !count(696));

    async function descend(id: number,x: number,z: number) {
        const before = count(954);
        await loc(id,x,z,() => count(954)<before || cave(),{item:954});
        await loc(id,x,z,cave);
    }
    questPhase('dig-site-key','Recover the chest key in the west cave');
    await descend(2351,3370,3428);
    await npc(614,[3352,9820],[/invited to research/i,/where to find a chest key/i,
        /suppose I could use it/i,/^Please\?/i,/Aww.*go on/i,/^Pretty please!$/i,/sugar on top/i]);
    await confirm('chest key',held(709));
    await loc(2352,3353,9817,() => !cave());
    await loc(2361,3374,3378,() => !count(709),{item:709});
    await sdk.waitForTicks(2);
    await loc(2360,3374,3378,held(700));
    await give(700,619,expert,held(701));
    await mix(703,701,705);
    await mix(233,973,704);
    await mix(704,705,706);

    questPhase('dig-site-tablet','Recover the tablet and return to the expert');
    await descend(2350,3352,3417);
    await groundItem(ctx,/^arcenia root$/i,3365,9829);
    await mix(708,706,707);
    await loc(2362,3379,9825,() => !count(707),{item:707,stand:[3379,9826]});
    // Eight forced moves and a camera delay run between dialogue pages.
    await loc(2362,3379,9825,() => player().worldX===3368 && player().worldZ===9767,
        {item:590,stand:[3379,9826],pendingTicks:20});
    await groundItem(ctx,/^stone tablet$/i,3374,9747);
    await loc(2353,3370,9763,() => !cave());
    await give(699,619,expert,() => readQuest(ctx,journal)==='complete');
}

export const runFleetTask = defineToolkitQuest('The Dig Site', journal, digSite);
if (import.meta.main) await runFleetTask();

// Quest route adapted from q-the-digsite.ts. See STUN-LICENSE.md.
import { continueDialog, groundItem, prepareQuestStep, questPhase, readQuest, talk, type QuestContext } from './shared';
import { ensureQuestMeals } from '../quest-meals';
import { mealItems } from '../food';
import { resolveItemSupply } from '../supply-sources';
import { questFood } from './quest-combat';
import { defineToolkitQuest, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';
import { routeActions } from './route-actions';
import { pocketCooldown } from '../pickpocket-timing';
import { journalEvidence, normalizeJournal } from '../../quest-progress';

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

// The kit is re-evaluated at every bank visit. Never ask for another cup
// after panning or require dig loot before it has been found.
export function digSiteExamSupplies(count: (id:number)=>number, needTea = false) {
    return supplies.filter(s => {
        if (s.id===1978) return needTea;
        if (s.id===1609 || s.id===973) return count(s.id)>0;
        return true;
    });
}

const diggingGear = [
    {id:1059,name:'Leather gloves',count:1}, {id:1061,name:'Leather boots',count:1},
];

const mealIds = mealItems.map(i => i.id);
const sampleIds = [670, 671, 672, 673, 676, 677, 679, 682, 683];

// The cut stone and charcoal are available on-site only once the trowel
// is usable. Recheck carried stock after the first exam and each bank visit.
export async function resolveDigFind(ctx: QuestContext, id: 1609 | 973, dig: () => Promise<void>) {
    const item = supplies.find(i => i.id === id)!;
    const result = await resolveItemSupply(ctx, {
        name: item.name, itemId: id, target: 1,
        count: () => ctx.sdk.getInventory().filter(i => i.id === id).reduce((n, i) => n + i.count, 0),
        sources: [
            { id: 'bank', acquire: () => prepareQuestStep(ctx, { bank: 'nearest', keep: /.*/, withdraw: [item] }) },
            { id: id === 1609 ? 'level-one-soil' : 'training-soil', acquire: dig },
        ],
    });
    if (result.shortage) throw new Error('Missing ' + item.name + ' after ' + result.blocker);
}

export function digSiteProgress(journalText: string) {
    const text = normalizeJournal(journalText);
    const evidence = journalEvidence(journal,text);
    const first = evidence.includes('first');
    const second = evidence.includes('second');
    const third = evidence.includes('third');
    const ready = /take my first exam/i.test(text);
    return {
        first, second, third,
        letterAccepted: first || /study for my first exam/i.test(text),
        green: ready || /green top about the exams\. He gave me an answer/i.test(text),
        purple: ready || /purple shirt about the exams\. She gave me an answer/i.test(text),
        orange: ready || /orange top about the exams\. He gave me an answer/i.test(text),
        opalDelivered: third || /take my third exam/i.test(text),
        permit: evidence.includes('shafts'),
        poured: evidence.includes('rocks'),
        cleared: /interesting find in the secret room/i.test(text),
    };
}

// Panning yields an uncut opal. Only the cut stone from level one soil
// satisfies the student. Check bank stock before requiring digging gear.
export function digSiteWithdrawals(need: number[], bank: readonly {id:number;count:number}[],
    equipped: number[]) {
    const stocked = (id: number) => bank.some(i => i.id===id && i.count>0);
    const items = supplies.filter(s => need.includes(s.id) && stocked(s.id));
    if (need.includes(1609) && !stocked(1609))
        items.push(...diggingGear.filter(g => !equipped.includes(g.id)));
    // Top up on an existing supply visit, without requiring a special trip.
    if (need.length && stocked(385)) items.push({id:385,name:'Shark',count:2});
    return items;
}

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
    const progress = digSiteProgress(await toolkitJournal(ctx,journal,/^the dig site/i));
    const held = (id: number) => () => count(id)>0;
    const cave = () => player().worldZ>9000;
    async function npc(id: number, tile: readonly [number,number], choices: RegExp[] = [], stopAt?: RegExp) {
        await arrive(...tile,3);
        await talk(ctx,{id,resolve:() => nearestNpc(id)},choices,80,stopAt);
    }
    async function mix(a: number,b: number,result: number) {
        const action = await sdk.sendUseItemOnItem(slot(a),slot(b));
        if (!action.success) throw new Error(action.message);
        await confirm('mixture ' + result,held(result));
    }

    async function digFor(id: number, label: string, x: number, z: number, restock: () => Promise<void>) {
        for (let n=0; n<300 && !count(id); n++) {
            if (sdk.getInventory().length>=27) await restock();
            await arrive(x,z,0);
            const soil = await toolkitLoc(ctx,x,z,[2376,2377,2378]);
            const dig = await sdk.sendUseItemOnLoc(slot(676),x,z,soil.id);
            if (!dig.success) throw new Error(dig.message);
            await sdk.waitForTicks(7);
            await continueDialog(ctx);
        }
        await confirm(label,held(id));
    }

    const needPan = !progress.first && !progress.orange && !count(672);
    const needTea = needPan && (!!count(1978) || (!count(677) && !count(679)));
    const examSupplies = () => digSiteExamSupplies(count);
    if (!progress.third) {
        questPhase('dig-site-supplies','Prepare exam supplies and check for cut opal and charcoal');
        await waitForWorkmanSafety(ctx);
        const required = digSiteExamSupplies(count,needTea);
        required.push(...[brush,...diggingGear].filter(i=>count(i.id)));
        if (count(385)) required.push({id:385,name:'Shark',count:Math.min(2,count(385))});
        await kit(required,[671,672,673,676,677,679,682,683],8);
        const need = [973,1609].filter(id => !count(id) && !(id===1609 && progress.opalDelivered));
        const equipped = () => sdk.getEquipment().map(i=>i.id);
        await prepareQuestStep(ctx,{
            bank:'nearest', withdraw:supplies.filter(s=>need.includes(s.id)),
            selectWithdrawals:bank=>digSiteWithdrawals(need,bank,equipped()),
        });
        if (!progress.opalDelivered && !count(1609)) {
            await toolkitSupplies(ctx, diggingGear.filter(gear => !equipped().includes(gear.id)),
                { bank: 'nearest', keep: /.*/ });
            for (const gear of diggingGear) {
                if (equipped().includes(gear.id)) continue;
                const item = sdk.getInventory().find(i=>i.id===gear.id);
                if (!item) throw new Error('Need '+gear.name+' for level one opal digging');
                const result = await ctx.bot.equipItem(item);
                if (!result.success) throw new Error(result.message);
                await confirm(gear.name,()=>equipped().includes(gear.id));
            }
        }
    }

    if (!progress.letterAccepted) {
        questPhase('dig-site-letter','Get the curator’s recommendation');
        if (!count(682) && !count(683)) {
            await npc(618,examiner,[/^Can I take an exam/i,/^I have lost the letter/i]);
            await confirm('exam letter',held(682));
        }
        await give(682,646,[3256,3446],held(683));
        // The examiner immediately starts an exam with no correct answer.
        await npc(618,examiner,[],/^The study of gardening/i);
        await leaveInitialExam(ctx);
    }

    if (!progress.first) {
        questPhase('dig-site-samples','Pan, search and pickpocket for the students');
        if (!progress.purple) await loc(2358,3357,3372,held(673));
        if (needPan) {
            // Take the tray first so a restart after giving the tea can
            // resume panning without withdrawing another cup.
            if (!count(677) && !count(679)) await groundItem(ctx,/^panning tray$/i,3369,3378);
            if (needTea) {
                await npc(620,[3375,3376],[/^Thank you!/i]);
                await confirm('tea accepted',() => !count(1978));
            }
            await arrive(3376,3374,2);
            const point = (await sdk.scanNearbyLocs(12)).filter(l => l.id===2363 && l.reachable!==false)
                .sort((a,b)=>a.distance-b.distance)[0];
            if (!point) throw new Error('No reachable panning point');
            for (let n=0; n<100 && !count(672); n++) {
                if (sdk.getInventory().length>=27) await kit(examSupplies(),[...mealIds,670,671,673,677,679],4);
                await loc(2363,point.x,point.z,held(679));
                const result = await sdk.sendUseItem(slot(679),2);
                if (!result.success) throw new Error(result.message);
                await confirm('tray searched',held(677));
            }
            await confirm('panning sample',held(672));
        }
        // Panning can fill the pack with gems. Make room before the first
        // pickpocket, while the player is still safe to bank.
        if (sdk.getInventory().length > 20) await kit(examSupplies(),[...mealIds,670,671,672,673],8);
        const samplesReady = () => (progress.green || !!count(671)) && !!count(670);
        for (let n=0; n<80 && !samplesReady(); n++) {
            if (sdk.getInventory().length>=27) {
                await waitForWorkmanSafety(ctx);
                const keep = count(670) ? [...examSupplies(), brush] : examSupplies();
                await kit(keep,[...mealIds,671,672,673],4);
            }
            if (player().hp <= 55) {
                if (!sdk.findInventoryItem(questFood)) {
                    await waitForWorkmanSafety(ctx);
                    await ensureQuestMeals(ctx, 2, {
                        protectIds: [...sampleIds, ...supplies.map(s => s.id), ...diggingGear.map(i => i.id)],
                        freeSlots: 2, bank: 'nearest',
                    });
                }
                const food = sdk.findInventoryItem(questFood);
                if (!food) throw new Error('No edible meal after supply resolution.');
                const eaten = await ctx.bot.eatFood(food);
                if (!eaten.success) throw new Error(eaten.message);
                await sdk.waitForTicks(1);
                continue;
            }
            await arrive(...workman,3);
            const target = await nearestNpc(613);
            const result = await ctx.bot.pickpocketNpc(target);
            if (result.reason === 'dispatch_failed' || result.reason === 'no_pickpocket_option') throw new Error(result.message);
            await sdk.waitForTicks(Math.max(1, pocketCooldown(result,target.name,sdk.getState()!.tick)));
            await continueDialog(ctx);
        }
        await confirm('sample and brush',samplesReady);
        for (const [sample,student] of [[673,617],[671,615],[672,616]] as const)
            await give(sample,student,students,() => !count(sample));

        questPhase('dig-site-exams','Pass the first Earth Sciences exam');
        await npc(618,examiner,[/^Yes, I certainly am/i,...answers]);
        await confirm('trowel',held(676));
    }

    if (!progress.permit && !count(676) && !count(681) && !count(696)) {
        await npc(618,examiner,[/^I have lost my trowel/i]);
        await confirm('replacement trowel',held(676));
    }

    if (!progress.third) {
        const restock = () => kit([...examSupplies(),brush],[...mealIds,676],5);
        if (!count(973)) {
            questPhase('dig-site-charcoal','Dig for charcoal at the training site');
            await resolveDigFind(ctx, 973, () => digFor(973,'charcoal',3354,3397,restock));
        }
        if (!progress.opalDelivered && !count(1609)) {
            questPhase('dig-site-opal','Dig for a cut opal at the level one site');
            await resolveDigFind(ctx, 1609, () => digFor(1609,'cut opal',3361,3404,restock));
        }
        if (sdk.getInventory().length>24) await restock();
        questPhase('dig-site-final-exams','Pass the remaining Earth Sciences exams');
        for (const cert of progress.second ? [693] : [692,693]) {
            for (const id of [615,616,617]) await npc(id,students);
            if (cert===693 && !progress.opalDelivered && count(1609)) {
                await npc(617,students);
                await confirm('opal delivered',() => !count(1609));
            }
            await npc(618,examiner,[/^I am ready for the (next|last) exam/i,...answers]);
            await confirm('certificate',held(cert));
        }
    }

    if (!progress.permit) {
        questPhase('dig-site-permit','Identify the talisman and obtain excavation access');
        if (!count(702) && !count(703)) {
            await arrive(3364,3378,2);
            const open = await sdk.sendUseItemOnLoc(slot(676),3364,3378,2359);
            if (!open.success) throw new Error(open.message);
            await sdk.waitForCondition(s=>s.dialog.isOpen,8000);
            await continueDialog(ctx);
            await loc(2359,3364,3378,held(702),{item:229});
        }
        if (!count(696) && !count(681)) {
            // Preserve both ropes and the liquid when banking incidental loot.
            const digSupplies = [...supplies.filter(s => ![1978,1609,229].includes(s.id)), brush];
            const restock = () => kit(digSupplies,[...mealIds,669,676,702,703],4);
            if (sdk.getInventory().length>=26) await restock();
            await loc(2356,3359,3398,held(669));
            await digFor(681,'talisman',3353,3408,restock);
        }
        await give(681,619,expert,held(696));
        await give(702,619,expert,held(703));
        await give(696,613,workman,() => !count(696));
    }

    async function descend(id: number,x: number,z: number) {
        const before = count(954);
        if (before) await loc(id,x,z,() => count(954)<before || cave(),{item:954});
        await loc(id,x,z,cave);
    }

    async function recoverPowder() {
        if (count(700) || count(701)) return;
        // The chest stays open for 300 ticks after consuming the key.
        const open = (await sdk.scanNearbyLocs(12)).some(l=>l.id===2360 && l.x===3374 && l.z===3378);
        if (!open) {
            if (!count(709)) {
                await descend(2351,3370,3428);
                await npc(614,[3352,9820],[/invited to research/i,/where to find a chest key/i,
                    /suppose I could use it/i,/^Please\?/i,/Aww.*go on/i,/^Pretty please!$/i,/sugar on top/i]);
                await confirm('chest key',held(709));
            }
            await loc(2352,3353,9817,() => !cave());
            await arrive(3374,3378,2);
            const chest = await toolkitLoc(ctx,3374,3378,[2360,2361]);
            if (chest.id===2361) {
                await loc(2361,3374,3378,() => !count(709),{item:709});
                await sdk.waitForTicks(2);
            }
        }
        await loc(2360,3374,3378,held(700));
    }

    if (!progress.poured && !count(707) && !count(706)) {
        questPhase('dig-site-key','Recover the chest key and mix the chemicals');
        if (!count(705)) {
            await recoverPowder();
            await give(700,619,expert,held(701));
            await mix(703,701,705);
        }
        if (!count(704)) await mix(233,973,704);
        await mix(704,705,706);
    }

    questPhase('dig-site-tablet','Recover the tablet and return to the expert');
    if (!count(699)) {
        await descend(2350,3352,3417);
        if (!progress.poured) {
            if (!count(707)) {
                await groundItem(ctx,/^arcenia root$/i,3365,9829);
                await mix(708,706,707);
            }
            await loc(2362,3379,9825,() => !count(707),{item:707,stand:[3379,9826]});
        }
        // Eight forced moves and a camera delay run between dialogue pages.
        if (!progress.cleared) await loc(2362,3379,9825,() => player().worldX===3368 && player().worldZ===9767,
            {item:590,stand:[3379,9826],pendingTicks:20});
        await groundItem(ctx,/^stone tablet$/i,3374,9747);
    }
    await loc(2353,3370,9763,() => !cave());
    await give(699,619,expert,() => readQuest(ctx,journal)==='complete');
}

export const runFleetTask = defineToolkitQuest('The Dig Site', journal, digSite, null);
if (import.meta.main) await runFleetTask();

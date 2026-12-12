import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { continueDialog, questPhase, type QuestContext } from '../shared';
import { blackArmIslandBank, prepareHeroesDisguise, wearingBlackArmour } from './black-arm-disguise';
import { collectGripKeyring, cupboardStand, summonGrip, takeCandles } from './black-arm-loot';
import { blackArmRooms, blackFrame, carried, inHideout, inMansion, inTreasure,
    leaveHeroesMansion, type BlackArmRoute } from './black-arm-rooms';
import { resolveEelBank } from './eel-kit';
import { readHeroesGangPage } from './gang-journal';
import { heroesPartner, heroesPartnerStatus } from './gang-partner-sync';

export { leaveHeroesMansion };

const stages = {
    'black-arm': [1, 7, 'disguise'],
    disguise: [7, 7, 'black-arm-outbound'],
    grubor: [7, 8, 'papers'],
    papers: [8, 9, 'garv'],
    garv: [9, 10, 'present-papers'],
    'present-papers': [10, 11, 'misc-key'],
    'misc-key': [11, 11, 'give-key'],
    cupboard: [11, 11, 'keyring'],
    keyring: [11, 11, 'treasure'],
    treasure: [11, 11, 'chest'],
    chest: [11, 12, 'share-candle'],
    katrine: [12, 13, 'reward'],
} as const;
export type BlackArmStep = keyof typeof stages;
const rank = /^Is there any way I can get the rank of master thief\?$/i;
const clover = /^Four leaved clover\.$/i;
const volunteer = [/^So can you help me get Scarface Pete's candlesticks\?$/i,
    /^I volunteer to undertake that mission!$/i];
const duties = [/^So what do my duties involve\?$/i, /^Anything I can do now\?$/i];

async function papers(ctx: QuestContext, route: BlackArmRoute, stage: number) {
    const start = await route.current();
    if (carried(start, 1584)) return 'held';
    if (start.inventory.length >= 28) throw new Error('Need room for the ID papers.');
    if (inMansion(start.player)) await leaveHeroesMansion(ctx);
    if (!inHideout((await route.current()).player)) await route.cross('hideout', true);
    const after = await route.talk(790, 2806, 3174, volunteer);
    if (carried(after, 1584) === 1) return stage === 8 ? 'trobert' : 'spare';
    // Trobert checks obj_gettotal. His short greeting can mean the papers
    // are stored. Do not repeatedly request an item the account already owns.
    if (stage >= 9) {
        await route.cross('hideout', false);
        if (await blackArmIslandBank(ctx, [1584])) return 'bank';
    }
    throw new Error('Could not confirm one set of ID papers.');
}

async function enterMansion(ctx: QuestContext, route: BlackArmRoute, stage: number) {
    if (stage <= 10) await papers(ctx, route, stage);
    if (inHideout((await route.current()).player)) await route.cross('hideout', false);
    if (stage === 9) {
        if (!wearingBlackArmour(await route.current())) await prepareHeroesDisguise(ctx, { fares: 30 });
        const dressed = await route.current();
        if (!wearingBlackArmour(dressed) || carried(dressed, 1584) !== 1)
            throw new Error('Garv needs the plain black disguise and ID papers.');
        const after = await route.talk(788, 2776, 3186, [/^Can I go in there\?$/i]);
        if (!wearingBlackArmour(after) || carried(after, 1584) !== 1)
            throw new Error('Garv did not leave the papers and disguise intact.');
        await readHeroesGangPage(ctx, 10);
    }
    if (!inMansion((await route.current()).player)) await route.cross('mansion', true);
}

async function enterTreasure(ctx: QuestContext, route: BlackArmRoute, stage: number) {
    const s = await route.current();
    if (inTreasure(s.player)) return;
    if (!carried(s, 1588)) {
        if (inMansion(s.player)) await leaveHeroesMansion(ctx);
        if (!await blackArmIslandBank(ctx, [1588])) throw new Error('Recover Grip’s keyring before entering the treasure room.');
    }
    await enterMansion(ctx, route, stage);
    await route.cross('treasure', true);
}

async function miscKey(ctx: QuestContext, route: BlackArmRoute, stage: number):
        Promise<{ source: string; resume?: 'cupboard' | 'keyring' }> {
    const peer = await heroesPartnerStatus(ctx, 'black-arm');
    if (peer?.signal === 'grip-defeated') {
        // Phoenix is already waiting for the pickup, not a fresh
        // offer. Rejoin the public pile before asking for a new lure.
        await enterMansion(ctx, route, stage);
        await route.reach(...cupboardStand);
        return { source: 'transferred', resume: 'keyring' };
    }
    if (peer?.key && peer.signal === 'phoenix-ready') return { source: 'transferred', resume: 'cupboard' };
    const s = await route.current();
    if (carried(s, 1586)) return { source: 'held' };
    if (peer?.key) return { source: 'transferred' };
    if (s.inventory.length >= 28) throw new Error('Need space for the miscellaneous key.');
    await enterMansion(ctx, route, stage);
    const after = await route.talk(792, 2774, 3192, duties);
    if (carried(after, 1586)) return { source: 'grip' };
    await leaveHeroesMansion(ctx);
    if (!await blackArmIslandBank(ctx, [1586])) throw new Error('Could not recover Grip’s miscellaneous key.');
    return { source: 'bank' };
}

async function katrine(ctx: QuestContext, route: BlackArmRoute, stage: number) {
    if (stage === 13) {
        if (carried(await route.current(), 1579)) return 'held';
        if (await resolveEelBank(ctx, [1579])) return 'bank';
        if ((await route.current()).inventory.length >= 28) throw new Error('Need room for Katrine’s spare armband.');
    } else {
        if (!carried(await route.current(), 1577) && !await resolveEelBank(ctx, [1577]))
            throw new Error('Recover Pete’s missing candlestick before returning to Katrine.');
        if (carried(await route.current(), 1577) !== 1)
            throw new Error('Share one candlestick with Phoenix before visiting Katrine.');
    }
    const after = await route.talk(642, 3186, 3385, [/^I have a candlestick now!$/i]);
    if (carried(after, 1579) !== 1 || (stage === 12 && carried(after, 1577)))
        throw new Error('Could not verify Katrine’s armband exchange.');
    return stage === 12 ? 'exchange' : 'spare';
}

export async function continueHeroesBlackArm(ctx: QuestContext, step: BlackArmStep) {
    const partner = heroesPartner(ctx, 'black-arm');
    const route = await blackArmRooms(ctx);
    const first = await route.current();
    questPhase('heroes-' + step, { ...blackFrame(first), partner }, 'Heroes’ Quest · Black Arm Gang');
    const { stage, page: before } = await readHeroesGangPage(ctx);
    const [expected, goal, next] = stages[step];
    const recovering = step === 'papers' && (stage === 9 || stage === 10);
    if ((stage !== expected && stage !== goal && !recovering) ||
        (stage === 1 && !/Katrine \(the leader of the Black Arm Gang/i.test(before)))
        throw new Error('Unexpected Heroes’ Quest journal for ' + step + '.');
    const s = await route.current();
    let source: string = 'journal';
    let details: object = {};
    let resume: 'cupboard' | 'keyring' | undefined;
    let checked: Awaited<ReturnType<typeof readHeroesGangPage>> | undefined;
    switch (step) {
        case 'black-arm':
            if (stage === 1) await route.talk(642, 3186, 3385, [rank]);
            break;
        case 'disguise':
            details = { pieces: await prepareHeroesDisguise(ctx) };
            break;
        case 'grubor':
            if (stage === 7) {
                await route.reach(2811, 3170);
                await route.interact(2811, 3170, { 2626: /^open$/i });
                await continueDialog(ctx, [clover]);
                await readHeroesGangPage(ctx, 8);
            }
            if (!inHideout((await route.current()).player)) await route.cross('hideout', true);
            break;
        case 'papers':
            source = await papers(ctx, route, stage);
            break;
        case 'garv':
            await enterMansion(ctx, route, stage);
            break;
        case 'present-papers':
            if (stage === 10) {
                await enterMansion(ctx, route, stage);
                if (carried(await route.current(), 1584) !== 1) throw new Error('Missing ID papers for Grip.');
                // End this conversation before requesting the key at the next checkpoint.
                const after = await route.talk(792, 2774, 3192, [/^Well, I'd better sort my new room out\.$/i]);
                if (carried(after, 1584)) throw new Error('Grip did not take the ID papers.');
            }
            break;
        case 'misc-key': {
            let lost = false;
            for (;;) {
                ({ source, resume } = await miscKey(ctx, route, stage));
                if (source === 'transferred') break;
                const issued = await route.current();
                if (carried(issued, 1586) !== 1) throw new Error('Need exactly one miscellaneous key before trading.');
                const page = await readHeroesGangPage(ctx, goal);
                const confirmed = await route.current();
                const count = carried(confirmed, 1586);
                if (count) {
                    if (count !== 1) throw new Error('Need exactly one miscellaneous key before trading.');
                    checked = { ...page, state: confirmed };
                    if (lost && source === 'grip') source = 'reissue';
                    break;
                }
                // Losing the key during the journal read must not publish an
                // empty offer. Check Phoenix again before asking Grip twice.
                auditEvent('check', 'heroes-misc-key-lost', { itemId: 1586, source,
                    before: blackFrame(issued), ...blackFrame(confirmed) });
                lost = true;
            }
            break;
        }
        case 'cupboard':
            details = { lure: await summonGrip(ctx, route) };
            break;
        case 'keyring':
            source = await collectGripKeyring(ctx, route);
            break;
        case 'treasure':
            await enterTreasure(ctx, route, stage);
            if (!carried(await route.current(), 1588)) throw new Error('Missing retained keyring in treasure room.');
            break;
        case 'chest':
            // A saved J12 account can still own one or both candles in
            // Shilo bank. obj_gettotal then prevents a fresh chest award.
            if (stage === 12 && carried(s, 1577) < 2 && s.questJournal?.[7376] === 'complete') {
                if (inMansion(s.player)) await leaveHeroesMansion(ctx);
                const { withdrawHeroesCandles } = await import('./gang-partner');
                if (await withdrawHeroesCandles(ctx, route.current)) {
                    if (carried(await route.current(), 1577) !== 2)
                        throw new Error('Need exactly two candlesticks after checking the bank.');
                    source = 'bank';
                    break;
                }
            }
            // A failed trade reconciliation returns to this checkpoint from
            // outside the mansion. Re-enter through both doors for a reissue.
            if (stage === 12 && !carried(s, 1577)) await enterTreasure(ctx, route, stage);
            source = await takeCandles(ctx, route);
            if (stage === 12 && source === 'search') source = 'repeat';
            break;
        case 'katrine':
            source = await katrine(ctx, route, stage);
            break;
    }
    if (!checked) await route.current();
    const { page, stage: verified } = checked ?? await readHeroesGangPage(ctx, recovering ? stage : goal);
    const after = checked?.state ?? await route.current();
    const { worldX: x, worldZ: z, level } = after.player;
    const result = { next: resume ?? next, stage: verified, page,
        source, partner, tick: after.tick, lifeId: after.player.lifeId, position: { x, z, level },
        papers: carried(after, 1584), miscKey: carried(after, 1586), ring: carried(after, 1588),
        candles: carried(after, 1577), armband: carried(after, 1579), coins: carried(after, 995), ...details };
    auditEvent('milestone', 'heroes-' + step + '-ready', { ...result, state: auditState(after) });
    return result;
}

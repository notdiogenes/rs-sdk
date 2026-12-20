import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { continueDialog, questPhase, walk, type QuestContext } from '../shared';
import { resolveEelBank } from './eel-kit';
import { readHeroesGangPage } from './gang-journal';
import { heroesPartner } from './gang-partner-sync';
import { inHeroesHideout, leaveHeroesStraven, phoenixCount, phoenixReader, phoenixRoom,
    phoenixTick, reachHeroesKitchen, reachHeroesSideRoom, reachHeroesStraven } from './phoenix-routes';
import { phoenixStockReady, preparePhoenixRunes, phoenixRunes } from './phoenix-supplies';
export { reachHeroesStraven, leaveHeroesStraven, leaveHeroesSideRoom } from './phoenix-routes';

const next = { phoenix: 'phoenix-outbound', alfonse: 'charlie', charlie: 'side-key',
    'side-room': 'grip', grip: 'receive-candle', straven: 'reward' } as const;
export type PhoenixStep = keyof typeof next;
type Read = Awaited<ReturnType<typeof phoenixReader>>;

async function speak(ctx: QuestContext, current: Read, id: number, choices: RegExp[]) {
    for (;;) {
        const s = await current();
        const npc = s.nearbyNpcs.find(n => n.id === id && n.reachable !== false && n.hp !== 0 &&
            n.optionsWithIndex.some(op => op.opIndex === 1 && /^talk-to$/i.test(op.text)));
        if (!npc) { await phoenixTick(ctx, s.tick); continue; }
        const sent = await ctx.bot.talkTo(npc);
        auditEvent('check', 'heroes-phoenix-talk', { npc: id, index: npc.index, tick: s.tick,
            lifeId: s.player.lifeId, success: sent.success, state: auditState(s) });
        await current();
        if (sent.success || ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, choices);
        await current();
        return readHeroesGangPage(ctx);
    }
}

async function dialogue(ctx: QuestContext, current: Read, step: 'phoenix' | 'alfonse' | 'charlie', stage: number) {
    const [from, id, choices] = step === 'phoenix' ? [1, 644, []] as const :
        step === 'alfonse' ? [2, 793, [/^Do you sell Gherkins\?$/i]] as const :
        [3, 794, [/^I'm a fellow member of the Phoenix gang\.$/i, /^I'm looking for a gherkin\.\.\.$/i,
            /^I want to steal Scarface Pete's candlesticks\.$/i]] as const;
    if (stage !== from && stage !== from + 1) throw new Error('Wrong journal stage for ' + step);
    if (step === 'phoenix') {
        await preparePhoenixRunes(ctx);
        await reachHeroesStraven(ctx);
    } else {
        // A mainland respawn after Alfonse still has J3. Recover the kit
        // and return to the restaurant without replaying either password.
        const here = await current();
        if (stage === from && (!phoenixRoom(here) || !phoenixStockReady(here))) {
            await preparePhoenixRunes(ctx);
            const supplied = await current();
            if (!phoenixRoom(supplied)) {
                if (inHeroesHideout(supplied)) await leaveHeroesStraven(ctx);
                const { crossHeroesFerry } = await import('./gang-travel');
                await crossHeroesFerry(ctx, 'outbound', 'phoenix');
                await current();
                await walk(ctx, 2793, 3188, 1);
            }
            await readHeroesGangPage(ctx, stage);
            if (!phoenixStockReady(await current())) throw new Error('Lost Phoenix supplies before the restaurant.');
        }
        if (step === 'charlie') await reachHeroesKitchen(ctx);
        else if (phoenixRoom(await current()) !== 'restaurant') throw new Error('Expected the Shrimp and Parrot.');
    }
    while (stage === from) {
        const after = await speak(ctx, current, id, [...choices]);
        if (after.stage !== from && after.stage !== from + 1) throw new Error('Unexpected Phoenix dialogue progress.');
        stage = after.stage;
        if (stage === from) await phoenixTick(ctx, after.state.tick);
    }
    return stage;
}

async function straven(ctx: QuestContext, current: Read, stage: number) {
    if (stage !== 5 && stage !== 6) throw new Error('A candlestick alone does not prove Grip credit.');
    const id = stage === 5 ? 1577 : 1579;
    let source = 'held';
    const start = await current();
    if (!phoenixCount(start, id)) {
        if (inHeroesHideout(start)) await leaveHeroesStraven(ctx);
        const banked = await resolveEelBank(ctx, [id]);
        if (!banked && stage === 5) throw new Error('Reconcile the missing candlestick with the named partner.');
        if (banked) source = 'bank';
        else await resolveEelBank(ctx, [], 1);
    }
    if (stage === 6 && phoenixCount(await current(), 1579)) return source;
    await reachHeroesStraven(ctx);
    const s = await current();
    const candles = phoenixCount(s, 1577);
    if (stage === 5 && !candles) throw new Error('Missing Pete’s candlestick.');
    if (phoenixCount(s, 1579)) throw new Error('Unexpected armband before the Straven exchange.');
    const cost = Number(stage === 5);
    source = cost ? 'exchange' : 'spare';
    for (;;) {
        const read = await speak(ctx, current, 644, []);
        const after = await current();
        const spent = candles - phoenixCount(after, 1577), gained = phoenixCount(after, 1579);
        auditEvent('check', 'heroes-straven-exchange', { source, candles, spent, gained, stage: read.stage,
            lifeId: after.player.lifeId, tick: after.tick, state: auditState(after) });
        if (read.stage === 6 && gained === 1 && spent === cost) return source;
        if (read.stage !== stage || spent || gained) throw new Error('Unverified Straven armband or candle balance.');
        await phoenixTick(ctx, after.tick);
    }
}

export async function continueHeroesPhoenix(ctx: QuestContext, step: PhoenixStep) {
    const partner = heroesPartner(ctx, 'phoenix');
    const current = await phoenixReader(ctx, step === 'straven' ? [1583, 2149, 1586, 1579] : undefined);
    const before = await current();
    questPhase('heroes-' + step, { partner, state: auditState(before) }, 'Continuing the Phoenix Gang assignment');
    const journal = await readHeroesGangPage(ctx);
    if (journal.stage > 6 || (journal.stage === 1 && !/I worked with the Phoenix Gang/i.test(journal.page)))
        throw new Error('Expected Phoenix Gang membership.');
    let stage: number = journal.stage, source: string | undefined;
    if (step === 'straven') {
        source = await straven(ctx, current, stage);
        stage = 6;
    } else if (step === 'side-room') {
        if (stage !== 4) throw new Error('Charlie must reveal the secret door.');
        await reachHeroesSideRoom(ctx);
    } else if (step === 'grip') {
        if (stage !== 4 && stage !== 5) throw new Error('Missing Phoenix side-room instructions.');
        const { defeatHeroesGrip } = await import('./phoenix-grip');
        await defeatHeroesGrip(ctx, stage);
        stage = 5;
    } else stage = await dialogue(ctx, current, step, stage);
    const s = await current();
    if (s.dialog.isOpen || s.dialog.isWaiting || s.modalInterface !== -1 || ctx.sdk.isBankOpen())
        throw new Error('Unclosed interface during Phoenix handoff.');
    const result = { next: next[step], stage, source, tick: s.tick, lifeId: s.player.lifeId,
        questPoints: s.questPoints, position: { x: s.player.worldX, z: s.player.worldZ, level: s.player.level },
        ...phoenixRunes(s), key: phoenixCount(s, 1586), candles: phoenixCount(s, 1577), armband: phoenixCount(s, 1579) };
    auditEvent('milestone', 'heroes-' + step + '-ready', { ...result, partner, state: auditState(s) });
    return result;
}

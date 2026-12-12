import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { questPhase, walk, type QuestContext } from '../shared';
import { leaveHeroesMansion } from './black-arm-rooms';
import { resolveEelBank } from './eel-kit';
import { readHeroesGangPage } from './gang-journal';
import { openHeroesGangBank } from './gang-travel';
import { exchange, partnerLink, partnerReader, type PartnerState, type Rendezvous } from './gang-partner-sync';
import { amount, tradeHeroesItem, trades } from './gang-partner-trade';
import { leaveHeroesSideRoom } from './phoenix-routes';
import { observeHeroesTick } from './quest-credit';

export { heroesPartner, heroesPartnerHasKey, heroesPartnerStatus, syncHeroesPartner } from './gang-partner-sync';

// Adjacent pathable tiles outside the mansion and restaurant on m43_49.
const outside = (give: boolean) => ({ x: give ? 2784 : 2785, z: 3185, level: 0 });

export async function continueHeroesPartner(ctx: QuestContext, step: Rendezvous) {
    const { id, journal, before, after, peer, next } = trades[step];
    const give = before > after;
    const link = partnerLink(ctx, give ? 'black-arm' : 'phoenix');
    const current = await partnerReader(ctx, link);
    const start = await current();
    questPhase('heroes-' + step, { partner: link.partner, itemId: id, state: auditState(start) },
        'Meeting ' + link.partner + ' for ' + (id === 1586 ? 'the miscellaneous key' : 'the candlestick'));
    // A resumed controller has no evidence for an open confirmation.
    // Close it before establishing either baseline, even for a known name.
    if (start.trade?.isOpen) {
        await ctx.sdk.sendDeclineTrade();
        let s = await current();
        while (s.trade?.isOpen || s.tick < start.tick + 3) {
            await observeHeroesTick(ctx, s.tick);
            s = await current();
        }
    }
    await readHeroesGangPage(ctx, journal);
    await current();
    if (give) await leaveHeroesMansion(ctx);
    else await leaveHeroesSideRoom(ctx);
    const meet = outside(give), other = outside(!give);
    const reserved = [995, 1579, 1583, 1588, 2149].map(item => [item, amount(start, item)] as const);
    async function bank(spaceOnly = false, theirs = 0) {
        try {
            await openHeroesGangBank(ctx);
            const s = await current();
            if (spaceOnly || id !== 1577 || !give)
                return (await resolveEelBank(ctx, spaceOnly ? [] : [id], Number(spaceOnly))) === id;
            const carried = amount(s, id);
            const needed = 2 - carried - theirs;
            if (needed <= 0) return false;
            // Never give away the last candle. A previously deposited
            // spare can restore the chest pair before the transfer.
            if (28 - s.inventory.length < needed) {
                await resolveEelBank(ctx, [], needed);
                await openHeroesGangBank(ctx);
            }
            const spare = ctx.sdk.getBankItems().find(i => i.id === id && i.count > 0);
            if (!spare) return false;
            const before = spare.count;
            const take = Math.min(needed, before);
            const start = await current();
            if (28 - start.inventory.length < take || amount(start, id) !== carried)
                throw new Error('Changed candlestick balance at the bank.');
            await ctx.bot.withdrawItem(spare, take, { asNote: false });
            const balance = () => ctx.sdk.getBankItems().find(i => i.id === id)?.count ?? 0;
            let after = await current();
            while ((amount(after, id) !== carried + take || balance() !== before - take) && after.tick < start.tick + 6) {
                await observeHeroesTick(ctx, after.tick);
                after = await current();
            }
            if (!ctx.sdk.isBankOpen() || amount(after, id) !== carried + take || balance() !== before - take)
                throw new Error('Unconfirmed spare candlestick withdrawal.');
            auditEvent('check', 'heroes-trade-spare', { itemId: id, before, after: balance(), take, state: auditState(after) });
            return true;
        } finally {
            if (ctx.sdk.isBankOpen()) await ctx.bot.closeBank();
        }
    }
    const validate = (s: PartnerState) => {
        if (s.player.worldX !== meet.x || s.player.worldZ !== meet.z || s.player.level !== 0)
            throw new Error('Wrong Heroes’ Quest trade meeting point.');
        for (const [item, count] of reserved)
            if (amount(s, item) < count) throw new Error('Lost a reserved item before the Heroes’ Quest trade.');
    };
    async function approach() {
        const s = await current();
        if (!give && !amount(s, id) && s.inventory.length >= 28) await bank(true);
        await current();
        await walk(ctx, meet.x, meet.z, 0);
        validate(await current());
    }
    await approach();
    let source: 'partner' | 'held' | 'bank' = 'held';
    let checked = false;
    for (;;) {
        const s = await current();
        const mine = amount(s, id);
        const p = await exchange(ctx, current, link, checked ? 'stock-checked' : step, otherSide =>
            otherSide.signal === (checked ? 'stock-checked' : peer) && otherSide.level === 0 &&
                otherSide.x === other.x && otherSide.z === other.z,
        state => {
            validate(state);
            if (amount(state, id) !== mine) throw new Error('Heroes’ Quest stock changed while meeting the partner.');
        });
        const theirs = id === 1586 ? p.key : p.candles;
        if (mine === after && theirs === trades[peer].after) {
            // A verified post-trade pair can resume after either process
            // disconnected. Do not infer a fresh trade from these balances.
            const balances = { mine, theirs };
            if (step === 'side-key') await walk(ctx, 2793, 3188, 0);
            await readHeroesGangPage(ctx, journal);
            const done = await current();
            if (amount(done, id) !== after || done.trade?.isOpen)
                throw new Error('The Heroes’ Quest transfer did not persist through the journal check.');
            const result = { next, source, partner: link.partner, itemId: id, count: after, balances,
                position: { x: done.player.worldX, z: done.player.worldZ, level: done.player.level },
                lifeId: done.player.lifeId, tick: done.tick, questPoints: done.questPoints } as const;
            auditEvent('milestone', 'heroes-' + step + '-ready', { ...result, state: auditState(done) });
            return result;
        }
        if (mine === before && theirs === trades[peer].before) {
            if ((!give && s.inventory.length >= 28) || (give && p.freeSlots < 1))
                throw new Error('The Phoenix partner needs a free inventory slot.');
            await tradeHeroesItem(ctx, current, step);
            source = 'partner';
            checked = false;
            continue;
        }
        if (!checked) {
            if (await bank(false, theirs)) source = 'bank';
            await approach();
            checked = true;
            continue;
        }
        if (!mine && !theirs) {
            // Both partners have checked their banks. Only Black Arm can
            // reissue through Grip or the treasure chest. Phoenix stays put.
            if (give) return { next: id === 1586 ? 'misc-key' : 'chest', source: 'missing', itemId: id,
                partner: link.partner, count: 0, tick: s.tick, lifeId: s.player.lifeId } as const;
            checked = false;
            await observeHeroesTick(ctx, s.tick);
            continue;
        }
        throw new Error('Unreconciled Heroes’ Quest balances. Keep the last candlestick.');
    }
}

import { randomUUID } from 'node:crypto';
import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import type { TradeItem } from '../../../../sdk/types';
import type { QuestContext } from '../shared';
import { canonicalPlayer, inView, type PartnerRead, type PartnerState, type Rendezvous, partnerLink } from './gang-partner-sync';
import { observeHeroesTick } from './quest-credit';

export const trades = {
    'side-key': { id: 1586, before: 0, after: 1, journal: 4, peer: 'give-key', next: 'side-room' },
    'give-key': { id: 1586, before: 1, after: 0, journal: 11, peer: 'side-key', next: 'cupboard' },
    'receive-candle': { id: 1577, before: 0, after: 1, journal: 5, peer: 'share-candle', next: 'phoenix-return' },
    'share-candle': { id: 1577, before: 2, after: 1, journal: 12, peer: 'receive-candle', next: 'black-arm-return' },
} as const;

const exact = (items: TradeItem[], id: number) => items.length === 1 && items[0]?.id === id && items[0].count === 1;
export const amount = (s: PartnerState, id: number) => countItems(s.inventory, id);
// Adjacent pathable tiles outside the mansion and restaurant on m43_49.
export const tradeMeeting = (give: boolean) => ({ x: give ? 2784 : 2785, z: 3185, level: 0 });

// Request, offer and confirm are separate server transitions. A changed
// offer on either side cancels this session. Never rely on a name substring,
// a minimum count, or one client's acceptance to authorize the exchange.
export async function tradeHeroesItem(ctx: QuestContext, current: PartnerRead, step: Rendezvous) {
    const { sdk } = ctx;
    const { id, before, after, peer } = trades[step];
    const give = before > after;
    const link = partnerLink(ctx, give ? 'black-arm' : 'phoenix');
    const meet = tradeMeeting(give), other = tradeMeeting(!give);
    const nonce = randomUUID();
    let lastRequest = -Infinity, lastOffer = -Infinity, open = -Infinity;
    let showing: 'offer' | 'confirm' | null = null;
    let firstFrame = -Infinity;
    let clearing: number | undefined;
    let confirmed = false, acceptedOffer = false;
    for (;;) {
        const s = await current();
        const t = s.trade;
        if (!t) throw new Error('Client needs trade state for Heroes’ Quest.');
        const details = { step, partner: link.partner, itemId: id, tick: s.tick, lifeId: s.player.lifeId };
        const player = inView(s, link.partner);
        const remote = link.read();
        const together = !!player && !!remote && s.player.worldX === meet.x && s.player.worldZ === meet.z &&
            s.player.level === meet.level && remote.x === other.x && remote.z === other.z && remote.level === other.level;
        const paired = together && remote.signal === `trading-${peer}`;
        const local = amount(s, id);
        link.publish(s, `trading-${step}`, nonce);
        // The first reply can expire while the peer reconnects. Renew its
        // exact challenge only at the original meeting, with both starting
        // balances. Wait for both controllers to enter this same trade.
        if (together && !t.isOpen && (remote.signal === peer || remote.signal === `stock-checked-${peer}`) &&
            local === before && (id === 1586 ? remote.key : remote.candles) === trades[peer].before &&
            (give ? remote.freeSlots > 0 : s.inventory.length < 28))
            link.publish(s, step, nonce, remote.nonce);
        if (t.isOpen) {
            if (s.tick > open + 2) {
                acceptedOffer = false;
                confirmed = false;
                lastOffer = -Infinity;
                showing = null;
            }
            open = s.tick;
            if (showing !== t.screen) {
                showing = t.screen;
                firstFrame = s.tick;
            }
            const ours = give ? t.myOffer : t.theirOffer;
            const theirs = give ? t.theirOffer : t.myOffer;
            const valid = exact(ours, id) && !theirs.length;
            const identity = !!t.partner && canonicalPlayer(t.partner) === link.partner;
            const changed = theirs.length > 0 || (!valid && (acceptedOffer || !!ours.length || t.screen === 'confirm'));
            // trade.rs2 moves both offers before closing tradeconfirm. Lite
            // can publish empty lists on 3443 for that tick. Do not decline
            // an accepted trade or use this as proof of either balance.
            if (confirmed && t.screen === 'confirm' && !ours.length && !theirs.length && (!t.partner || identity)) {
                if (clearing === undefined) {
                    clearing = s.tick;
                    auditEvent('check', 'heroes-trade-settling', { ...details, local });
                }
                if (local === after || s.tick < clearing + 3) {
                    await observeHeroesTick(ctx, s.tick);
                    continue;
                }
            } else clearing = undefined;
            // The main interface can arrive before its otherplayer text or
            // confirmation inventory. No action is safe on a partial frame.
            // Never treat a visible wrong name or replacement item as partial.
            const incomplete = (!t.partner || (t.screen === 'confirm' && !ours.length)) &&
                (!t.partner || identity) && !theirs.length && (!ours.length || valid);
            if (paired && incomplete && s.tick < firstFrame + 3) {
                await observeHeroesTick(ctx, s.tick);
                continue;
            }
            // A delayed confirmation can reappear after closing a previous
            // session. Even an exact gift needs our own first-screen accept.
            const expectedScreen = t.screen === 'offer' || (t.screen === 'confirm' && acceptedOffer);
            if (!paired || !identity || changed || !expectedScreen) {
                const declined = await sdk.sendDeclineTrade();
                auditEvent('setback', 'heroes-trade-decline', { ...details, identity, paired, changed,
                    screen: t.screen, acceptedOffer, success: declined.success });
                acceptedOffer = confirmed = false;
            } else if (valid && !t.myAccepted) {
                const sent = await sdk.sendAcceptTrade();
                if (sent.success && t.screen === 'offer') acceptedOffer = true;
                if (sent.success && t.screen === 'confirm') confirmed = true;
                auditEvent('check', 'heroes-trade-accept', { ...details, screen: t.screen, success: sent.success,
                    myOffer: t.myOffer, theirOffer: t.theirOffer });
            } else if (!valid && give && s.tick >= lastOffer + 4) {
                const item = s.inventory.find(i => i.id === id);
                if (!item || local !== before) {
                    await sdk.sendDeclineTrade();
                    throw new Error('Unexpected stock before offering the Heroes’ Quest item.');
                }
                lastOffer = s.tick;
                const sent = await sdk.sendOfferItem(item.slot, 1);
                auditEvent('check', 'heroes-trade-offer', { ...details, slot: item.slot, count: 1, success: sent.success });
            }
        } else if (s.tick >= open + 3) {
            // As in the SDK, tolerate the closed frame between screens
            // and wait for the inventory update after final acceptance.
            if (local === after && confirmed) {
                auditEvent('check', 'heroes-trade-balance', { ...details, before, after: local, state: auditState(s) });
                return;
            }
            if (local !== before) throw new Error('Unverified inventory change during Heroes’ Quest trade.');
            if (!give && s.inventory.length >= 28) throw new Error('Need a free slot before the partner trade.');
            if (paired && player && player.distance <= 2 && player.reachable !== false && s.tick >= lastRequest + 5) {
                lastRequest = s.tick;
                const sent = await sdk.sendTradeRequest(player.index);
                auditEvent('check', 'heroes-trade-request', { ...details, index: player.index, success: sent.success });
            }
        }
        await observeHeroesTick(ctx, s.tick);
    }
}

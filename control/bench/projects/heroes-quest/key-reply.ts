// Disposable paired LocalGame clients only. Withhold a real, verified
// balance reply until it expires. Never edit either balance or receipt.
import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';
import type { QuestContext } from '../../../tasks/quests/shared';
import { partnerLink } from '../../../tasks/quests/heroes-quest/gang-partner-sync';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP: step, RS_ACTIVITY_HEROES_PARTNER: peer,
    HEROES_KEY_ACTOR: actor } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || peer !== 'hp' + actor.slice(2) ||
    (step !== 'side-key' && step !== 'give-key'))
    throw new Error('Expected the isolated Heroes’ key exchange.');

const receive = step === 'side-key';
const accept = BotSDK.prototype.sendAcceptTrade;
BotSDK.prototype.sendAcceptTrade = async function () {
    const trade = this.getState()?.trade;
    const sent = await accept.call(this);
    if (!sent.success || trade?.screen !== 'confirm') return sent;
    BotSDK.prototype.sendAcceptTrade = accept;
    const link = partnerLink({ sdk: this } as QuestContext, receive ? 'phoenix' : 'black-arm');
    const read = link.read;
    let first: ReturnType<typeof read>;
    let held = 0;
    link.read = ack => {
        const reply = read(ack);
        if (!ack || !reply || reply.signal !== (receive ? 'give-key' : 'side-key')) return reply;
        const s = this.getState(), p = s?.player;
        if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.name.toLowerCase() !== actor ||
            p.level !== 0 || p.worldX !== (receive ? 2785 : 2784) || p.worldZ !== 3185 || s.trade?.isOpen ||
            s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== 55 ||
            countItems(s.inventory, 1586) !== Number(receive) || reply.key !== Number(!receive) ||
            reply.name !== peer || reply.x !== (receive ? 2784 : 2785) || reply.z !== 3185 || reply.level !== 0)
            throw new Error('Invalid Heroes’ key balance during delayed reply.');
        const { x, z, level, tick, lifeId, key, candles, ring, freeSlots } = reply;
        const remote = { x, z, level, tick, lifeId, key, candles, ring, freeSlots };
        const details = { step, partner: peer, lifeId: p.lifeId, tick: s.tick, remote };
        if (!first) {
            first = reply;
            held = s.tick;
            auditEvent('setback', 'heroes-key-reply-held', { ...details, state: auditState(s) });
            return;
        }
        if (ack !== first.ack || reply.nonce !== first.nonce || reply.lifeId !== first.lifeId)
            throw new Error('Changed Heroes’ key challenge during delayed reply.');
        const renewalMs = reply.at - first.at;
        if (s.tick < held + 8 || tick < first.tick + 8 || renewalMs < 2000) return;
        link.read = read;
        auditEvent('check', 'heroes-key-reply-renewed', { ...details, renewalMs, state: auditState(s) });
        return reply;
    };
    return sent;
};

// Local I02 only. Shorten the first packet, leaving the real bank, SDK
// result and remaining-stock decision to the normal controller.
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';

const { BOT_USERNAME, GATEWAY_URL, SERVER, RS_HEROES_STOP, HEROES_RUNE_ACTOR, HEROES_RUNE_ITEM } = process.env;
const itemId = Number(HEROES_RUNE_ITEM);
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(HEROES_RUNE_ACTOR ?? '') || HEROES_RUNE_ACTOR !== BOT_USERNAME ||
    RS_HEROES_STOP !== 'phoenix' || (itemId !== 556 && itemId !== 558))
    throw new Error('Expected a private Phoenix rune bank fixture.');

const send = BotSDK.prototype.sendBankWithdraw;
BotSDK.prototype.sendBankWithdraw = async function (slot, amount) {
    const s = this.getState();
    const bank = this.getBankItems().find(i => i.slot === slot);
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || !this.isBankOpen() || s.bank.noteMode ||
        s.questPoints !== 55 || s.questJournal?.[7363] !== 'in-progress' ||
        amount !== 55 || bank?.id !== itemId || bank.count !== amount ||
        s.inventory.some(i => i.id === itemId) || !s.inventory.some(i => i.id === 1583) ||
        !s.inventory.some(i => i.id === 2149) || !s.inventory.some(i => i.id === (itemId === 556 ? 558 : 556) && i.count === 55))
        throw new Error('Unexpected opening Phoenix rune withdrawal.');
    BotSDK.prototype.sendBankWithdraw = send;
    auditEvent('setback', 'heroes-phoenix-short-withdrawal', { itemId, slot, requested: amount, amount: 10,
        tick: s.tick, lifeId: s.player.lifeId, bankBefore: bank.count, state: auditState(s) });
    return send.call(this, slot, 10);
};

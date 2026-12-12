// Disposable J11 fixture. Drop the first real key between acquisition and
// journal confirmation. Leave both dialogue requests to the quest controller.
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, RS_ACTIVITY_HEROES_PARTNER, HEROES_KEY_ACTOR } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !HEROES_KEY_ACTOR || !/^sp[0-9a-f]{9}$/.test(HEROES_KEY_ACTOR) || HEROES_KEY_ACTOR !== BOT_USERNAME ||
    RS_HEROES_STOP !== 'misc-key' || RS_ACTIVITY_HEROES_PARTNER !== 'peerfixture')
    throw new Error('Expected the isolated Heroes’ miscellaneous key fixture.');

const open = BotSDK.prototype.sendClickComponent;
BotSDK.prototype.sendClickComponent = async function (component) {
    const s = this.getState();
    const key = s?.inventory.find(i => i.id === 1586);
    if (component !== 7363 || !s || !key) return open.call(this, component);
    BotSDK.prototype.sendClickComponent = open;
    const p = s.player;
    if (!s.inGame || !p || p.isDead || p.hp <= 0 || p.level !== 0 || p.name.toLowerCase() !== HEROES_KEY_ACTOR ||
        s.questPoints !== 55 || s.questJournal?.[7363] !== 'in-progress' || key.count !== 1 ||
        s.inventory.filter(i => i.id === 1586).length !== 1 || ![1583, 2149].every(id => s.inventory.some(i => i.id === id)))
        throw new Error('Expected a single key from Grip and both protected quest items.');
    const before = auditState(s);
    const result = await this.sendDropItem(key.slot);
    if (!result.success) throw new Error(result.message);
    const after = await this.waitForCondition(v => !v.inventory.some(i => i.id === 1586));
    const drop = (await this.scanGroundItems(3)).find(i => i.id === 1586 && i.count === 1 &&
        i.x === p.worldX && i.z === p.worldZ);
    if (!drop || after.player?.lifeId !== p.lifeId) throw new Error('Missing proof of the dropped key.');
    auditEvent('setback', 'heroes-misc-key-drop', { tick: after.tick, lifeId: p.lifeId, before,
        state: auditState(after), slot: key.slot, drop: { x: drop.x, z: drop.z, id: drop.id, count: drop.count } });
    return open.call(this, component);
};

// Disposable paired replay. Let the first public pile expire naturally.
// The controller must arrange another lure and take the next real drop.
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, RS_ACTIVITY_HEROES_PARTNER, HEROES_RING_ACTOR } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !HEROES_RING_ACTOR || !/^sp[0-9a-f]{9}$/.test(HEROES_RING_ACTOR) || HEROES_RING_ACTOR !== BOT_USERNAME ||
    RS_HEROES_STOP !== 'keyring' || RS_ACTIVITY_HEROES_PARTNER !== 'hp' + HEROES_RING_ACTOR.slice(2))
    throw new Error('Expected the isolated Heroes’ keyring pair.');

function frame(sdk: BotSDK) {
    const s = sdk.getState(), p = s?.player;
    if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.name.toLowerCase() !== HEROES_RING_ACTOR || p.level !== 0 ||
        s.questPoints !== 55 || s.questJournal?.[7363] !== 'in-progress' || s.inventory.some(i => i.id === 1588) ||
        ![1583, 2149].every(id => s.inventory.some(i => i.id === id)))
        throw new Error('Expected a live Black Arm player without a keyring.');
    return { tick: s.tick, lifeId: p.lifeId, state: auditState(s) };
}

const pickup = BotSDK.prototype.sendPickup;
BotSDK.prototype.sendPickup = async function (x, z, itemId) {
    if (itemId !== 1588) return pickup.call(this, x, z, itemId);
    BotSDK.prototype.sendPickup = pickup;
    const before = frame(this);
    let lastSeen: number | undefined, absent: number | undefined;
    for (;;) {
        const pile = (await this.scanGroundItems(10)).find(i => i.id === itemId && i.x === x && i.z === z);
        const after = frame(this);
        if (before.lifeId !== after.lifeId || (pile && pile.count !== 1)) throw new Error('Unexpected keyring state.');
        if (pile) {
            lastSeen = after.tick;
            absent = undefined;
        } else if (lastSeen === undefined) {
            throw new Error('Missing first public keyring.');
        } else {
            // A single empty scan can be transient. Wait for another on a
            // later frame and the live, idle NPC back in the mansion.
            absent ??= after.tick;
            const npc = this.getState()?.nearbyNpcs.find(n => n.id === 792 && n.hp !== 0 && !n.inCombat);
            if (after.tick > absent && npc) {
                auditEvent('setback', 'heroes-keyring-expiry', { before, ...after, itemId, x, z,
                    lastSeen, absent, respawn: { id: npc.id, index: npc.index }, dispatched: false });
                return { success: false, message: 'First keyring expired before pickup.' };
            }
        }
        await this.waitForTicks(1);
    }
};

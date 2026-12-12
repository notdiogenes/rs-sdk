// Disposable paired LocalGame clients only. Never issue a substitute action,
// create a reward, alter either save or fabricate a partner acknowledgement.
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP: stop, RS_ACTIVITY_HEROES_PARTNER: peer,
    HEROES_GRIP_ACTOR: actor, HEROES_GRIP_FAULT: fault } = process.env;
const phoenix = stop === 'grip', secondary = stop === 'keyring';
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^(sp|hp)[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME ||
    actor.slice(0, 2) !== (secondary ? 'hp' : 'sp') || peer !== (secondary ? 'sp' : 'hp') + actor.slice(2) ||
    !/^(grip|cupboard|keyring)$/.test(stop ?? '') || !/^(target|stale|door|zero|rejected|choice)$/.test(fault ?? '') ||
    secondary && fault !== 'choice' || phoenix && fault === 'choice')
    throw new Error('Expected the isolated Heroes’ Grip pair.');

function evidence(s: BotWorldState | null, details: object, fresh = false) {
    const p = s?.player;
    if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.name.toLowerCase() !== actor || p.level !== 0 ||
        s.questPoints !== 55 || s.questJournal?.[7363] !== 'in-progress' || s.inventory.some(i => i.id === 1588) ||
        s.inventory.some(i => i.id === 1586) !== phoenix || ![1583,2149].every(id => s.inventory.some(i => i.id === id)))
        throw new Error('Invalid Grip attempt.');
    auditEvent(fresh ? 'check' : 'setback', fresh ? 'heroes-grip-refresh' : 'heroes-grip-fault', {
        actor, peer, fault, tick: s.tick, lifeId: p.lifeId, state: auditState(s), dispatched: false, ...details });
    return s.tick;
}

if (fault === 'choice') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), page = s?.dialog;
        const match = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = page?.options.find(o => match.test(o.text));
        if (!page?.isOpen || page.isWaiting || !page.pageId || choice?.componentId === undefined ||
            choice.text !== "He won't notice me having a quick look.") return click.call(this, pattern);
        BotSDK.prototype.clickDialogByText = click;
        evidence(s, { option: choice.index, text: choice.text, pageId: page.pageId,
            componentId: choice.componentId, reason: 'stale_dialog' });
        return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Stale cupboard choice' };
    };
} else if (fault === 'target' || fault === 'stale') {
    let tick: number | undefined;
    const age = BotSDK.prototype.getStateAge;
    if (phoenix) {
        // The first keyring scan begins after the two ready signals. Restrict
        // the interruption to a real target the controller can see at 2780.
        const scan = BotSDK.prototype.scanGroundItems;
        BotSDK.prototype.scanGroundItems = async function (radius) {
            const rows = await scan.call(this, radius);
            const p = this.getState()?.player;
            if (radius !== 10 || p?.worldX !== 2780 || p.worldZ !== 3198) return rows;
            BotSDK.prototype.scanGroundItems = scan;
            const read = BotSDK.prototype.getState;
            BotSDK.prototype.getState = function () {
                const s = read.call(this);
                const npc = s?.nearbyNpcs.find(n => n.id === 792 && n.hp !== 0 && (n.tileZ ?? n.z) === 3198 &&
                    (n.tileX ?? n.x) >= 2776 && (n.tileX ?? n.x) <= 2779 &&
                    n.optionsWithIndex.some(o => o.opIndex === 2 && /^attack$/i.test(o.text)));
                if (!s || !npc) return s;
                const data = { id: npc.id, index: npc.index, x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z };
                if (tick === undefined) {
                    tick = evidence(s, { ...data, ageMs: fault === 'stale' ? 3000 : undefined });
                    if (fault === 'stale') BotSDK.prototype.getStateAge = function () {
                        return read.call(this)?.tick === tick ? 3000 : age.call(this);
                    };
                }
                if (s.tick > tick) {
                    BotSDK.prototype.getState = read;
                    BotSDK.prototype.getStateAge = age;
                    evidence(s, data, true);
                } else if (fault === 'target') {
                    return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n !== npc) };
                }
                return s;
            };
            return rows;
        };
    } else {
        const scan = BotSDK.prototype.scanNearbyLocs;
        BotSDK.prototype.scanNearbyLocs = async function (radius) {
            const rows = await scan.call(this, radius);
            const loc = rows.find(l => (l.id === 2635 || l.id === 2636) && l.x === 2775 && l.z === 3196 &&
                !l.level && l.reachable !== false && l.optionsWithIndex.some(o => o.opIndex === 1));
            const s = this.getState();
            if (radius !== 6 || !loc || s?.player?.worldX !== 2775 || s.player.worldZ !== 3197) return rows;
            const data = { id: loc.id, x: loc.x, z: loc.z, radius };
            if (tick === undefined) {
                tick = evidence(s, { ...data, ageMs: fault === 'stale' ? 3000 : undefined });
                if (fault === 'stale') BotSDK.prototype.getStateAge = function () {
                    return this.getState()?.tick === tick ? 3000 : age.call(this);
                };
            }
            if (s.tick > tick) {
                BotSDK.prototype.scanNearbyLocs = scan;
                BotSDK.prototype.getStateAge = age;
                evidence(s, data, true);
            } else if (fault === 'target') return rows.filter(l => l !== loc);
            return rows;
        };
    }
} else {
    const success = fault !== 'rejected';
    const suppressed = { success, message: 'Suppressed first Grip action' };
    if (!phoenix) {
        const interact = BotSDK.prototype.sendInteractLoc;
        BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
            const match = fault === 'door' ? x === 2774 && z === 3187 && id === 2627 :
                x === 2775 && z === 3196 && (id === 2635 || id === 2636);
            if (!match || option !== 1) return interact.call(this, x, z, id, option);
            BotSDK.prototype.sendInteractLoc = interact;
            evidence(this.getState(), { x, z, id, option, success });
            return suppressed;
        };
    } else if (fault === 'door') {
        const use = BotSDK.prototype.sendUseItemOnLoc;
        BotSDK.prototype.sendUseItemOnLoc = async function (slot, x, z, id) {
            const s = this.getState();
            if (id !== 2622 || x !== 2781 || z !== 3197 || !s?.inventory.some(i => i.slot === slot && i.id === 1586))
                return use.call(this, slot, x, z, id);
            BotSDK.prototype.sendUseItemOnLoc = use;
            evidence(s, { slot, x, z, id, success });
            return suppressed;
        };
    } else {
        const cast = BotSDK.prototype.sendSpellOnNpc;
        BotSDK.prototype.sendSpellOnNpc = async function (index, component) {
            const s = this.getState(), npc = s?.nearbyNpcs.find(n => n.id === 792 && n.index === index);
            if (!npc || component !== 1152) return cast.call(this, index, component);
            BotSDK.prototype.sendSpellOnNpc = cast;
            evidence(s, { component, id: npc.id, index, x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, success });
            return suppressed;
        };
    }
}

// LocalGame-only Eel probes. Never grant stock, force a dialogue or move the player.
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_EEL_STOP: stop,
    HEROES_EEL_ACTOR: actor, HEROES_EEL_FAULT: fault, HEROES_EEL_ITEM: item } = process.env;
const gang = /^(phoenix|black-arm)$/.test(stop ?? '') &&
    (fault === 'kit-walk' || (fault === 'kit-bank' && item === '2149'));
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || stop !== RS_HEROES_STOP ||
    (!gang && !/^eel-(kit|oil|rod)$/.test(stop ?? '')) ||
    !/^(gerrant-reissue|kit-(bank|restart|dialog|zero|rejected|target|walk|stale)|oil-walk|rod-walk)$/.test(fault ?? '') ||
    (fault === 'kit-bank' && !/^(1581|1582|1585|2148|2149)$/.test(item ?? '')))
    throw new Error('Expected an isolated Heroes’ eel kit fixture.');

function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || !s.inventory.some(i => i.id === 1583))
        throw new Error('Expected a live J1 account with a fire feather.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}

function record(s: BotWorldState | null, detail: object) {
    const before = frame(s);
    auditEvent('setback', 'heroes-eel-fault', { ...before, fault, dispatched: false, ...detail });
    return before.tick;
}

if (fault?.endsWith('-walk')) {
    const send = BotSDK.prototype.sendWalk;
    BotSDK.prototype.sendWalk = async function (x, z, running = true) {
        const s = this.getState(), p = s?.player;
        // On the Sarim pair, wait until the P0 landing. Let the inbound monk and plank run.
        if (!p || p.level !== 0 || p.worldX < 3000 || !s.inventory.some(i => i.id === 1583))
            return send.call(this, x, z, running);
        BotSDK.prototype.sendWalk = send;
        record(s, { x, z, running, success: true });
        return { success: true, message: 'Suppressed mainland approach' };
    };
} else if (fault === 'kit-bank') {
    const withdraw = BotActions.prototype.withdrawItem;
    BotActions.prototype.withdrawItem = async function (target, count, options) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== Number(item))
            return withdraw.call(this, target, count, options);
        BotActions.prototype.withdrawItem = withdraw;
        record(this['sdk'].getState(), { id: target.id, itemId: target.id, count, success: true });
        return { success: true, message: 'Suppressed first withdrawal', amountWithdrawn: 0 };
    };
} else if (fault === 'kit-zero' || fault === 'kit-rejected') {
    const send = BotSDK.prototype.sendTalkToNpc;
    BotSDK.prototype.sendTalkToNpc = async function (index) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 558 && n.index === index)) return send.call(this, index);
        BotSDK.prototype.sendTalkToNpc = send;
        const success = fault === 'kit-zero';
        record(s, { id: 558, index, option: 1, success });
        return { success, message: 'Suppressed Gerrant interaction', reason: success ? undefined : 'rejected' };
    };
} else if (fault === 'kit-dialog') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), page = s?.dialog;
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = page?.options.find(o => re.test(o.text));
        if (!page?.isOpen || page.isWaiting || !page.pageId || choice?.componentId === undefined ||
            choice.text !== 'I want to find out how to catch a lava eel.') return click.call(this, pattern);
        BotSDK.prototype.clickDialogByText = click;
        record(s, { option: choice.index, text: choice.text, pageId: page.pageId,
            componentId: choice.componentId, reason: 'stale_dialog' });
        return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Stale eel choice' };
    };
} else if (fault === 'kit-target' || fault === 'kit-stale') {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination, options) {
        const result = await travel.call(this, destination, options);
        if (!result.success || destination.x !== 3013 || destination.z !== 3225) return result;
        BotActions.prototype.travelTo = travel;
        const get = BotSDK.prototype.getState, age = BotSDK.prototype.getStateAge;
        let tick: number | undefined;
        if (fault === 'kit-target') {
            BotSDK.prototype.getState = function () {
                const s = get.call(this);
                if (!s) return s;
                const candidates = s.nearbyNpcs.filter(n => n.id === 558);
                const npc = candidates.find(n => n.reachable !== false);
                if (tick === undefined && npc)
                    tick = record(s, { id: 558, index: npc.index, hidden: candidates.map(n => n.index) });
                if (tick !== undefined && s.tick <= tick)
                    return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n.id !== 558) };
                if (tick !== undefined && npc) {
                    BotSDK.prototype.getState = get;
                    auditEvent('check', 'heroes-eel-fresh', { ...frame(s), id: 558, index: npc.index });
                }
                return s;
            };
        } else {
            BotSDK.prototype.getStateAge = function () {
                const s = this.getState();
                tick ??= record(s, { id: 558, ageMs: 3000 });
                if (!s || s.tick <= tick) return 3000;
                BotSDK.prototype.getStateAge = age;
                auditEvent('check', 'heroes-eel-fresh', { ...frame(s), id: 558,
                    index: s.nearbyNpcs.find(n => n.id === 558)?.index });
                return age.call(this);
            };
        }
        return result;
    };
} else {
    // Interrupt only after the actual handout and before the confirming journal read.
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (id) {
        const s = this.getState();
        const slime = s?.inventory.find(i => i.id === 1581);
        if (id !== 7363 || !s || !slime) return click.call(this, id);
        BotSDK.prototype.sendClickComponent = click;
        const detail = { component: id, itemId: slime.id };
        if (fault === 'kit-restart') {
            record(s, { ...detail, signal: 'SIGTERM' });
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        const before = frame(s);
        const sent = await this.sendDropItem(slime.slot);
        if (!sent.success) throw new Error(sent.message);
        const after = await this.waitForCondition(v => !v.inventory.some(i => i.id === 1581));
        const drop = (await this.scanGroundItems(3)).find(i => i.id === 1581 && i.count === 1 &&
            i.x === after.player?.worldX && i.z === after.player?.worldZ);
        if (!drop || after.player?.lifeId !== before.lifeId || after.tick <= before.tick)
            throw new Error('Unconfirmed slime loss before the journal read.');
        record(s, { ...detail, slot: slime.slot, after: frame(after),
            drop: { x: drop.x, z: drop.z, id: drop.id, count: drop.count } });
        return click.call(this, id);
    };
}

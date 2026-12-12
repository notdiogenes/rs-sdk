// LocalGame only. Interrupt the native dialogue or hold the reward receipt,
// without granting items, changing skill XP or advancing the quest.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_REWARD_DIR: dir,
    HEROES_REWARD_ACTOR: actor, HEROES_REWARD_FAULT: fault, HEROES_DEATH_COUNT: deaths } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || !dir || RS_HEROES_STOP !== 'reward' ||
    !/^(zero|rejected|dialog|target|approach|restart|stale|before|after)$/.test(fault ?? '') ||
    ((fault === 'before' || fault === 'after') && !/^[12]$/.test(deaths ?? '')))
    throw new Error('Expected an isolated reward fixture.');

function frame(s: BotWorldState | null, complete = false) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 ||
        s.questJournal?.[7363] !== (complete ? 'complete' : 'in-progress') || s.questPoints !== (complete ? 56 : 55))
        throw new Error('Unexpected Heroes’ Quest reward observation.');
    return { lifeId: s.player.lifeId, tick: s.tick, state: auditState(s) };
}

function record(s: BotWorldState | null, detail: object) {
    const before = frame(s, fault === 'after' || fault === 'restart');
    auditEvent('setback', 'heroes-reward-fault', { fault, ...before, dispatched: false, ...detail });
    return before.tick;
}

let attempt = 0;
function interrupt(s: BotWorldState, details: object) {
    const tick = record(s, { ...details, attempt: ++attempt });
    writeFileSync(join(dir!, 'reward-'+attempt), String(tick), { flag: 'wx' });
    return executionWait<never>(() => () => {});
}

if (fault === 'zero' || fault === 'rejected') {
    const talk = BotSDK.prototype.sendTalkToNpc;
    BotSDK.prototype.sendTalkToNpc = async function (index) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 796 && n.index === index)) return talk.call(this, index);
        BotSDK.prototype.sendTalkToNpc = talk;
        const success = fault === 'zero';
        record(s, { id: 796, index, success });
        return { success, message: 'Suppressed first reward request' };
    };
} else if (fault === 'approach') {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination, options) {
        if (destination.x !== 2904 || destination.z !== 3510) return travel.call(this, destination, options);
        BotActions.prototype.travelTo = travel;
        record(this['sdk'].getState(), { destination, success: true });
        return { success: true, message: 'Suppressed first guild approach' };
    };
} else if (fault === 'restart' || fault === 'after') {
    const close = BotSDK.prototype.sendCloseModal;
    BotSDK.prototype.sendCloseModal = async function () {
        const s = this.getState();
        if (!s || s.modalInterface !== 297 || s.questJournal?.[7363] !== 'complete') return close.call(this);
        BotSDK.prototype.sendCloseModal = close;
        if (fault === 'after') return interrupt(s, { scroll: 297 });
        record(s, { scroll: 297, signal: 'SIGTERM' });
        process.kill(process.pid, 'SIGTERM');
        return new Promise<never>(() => {});
    };
} else if (fault === 'dialog' || fault === 'before') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState();
        const d = s?.dialog, choice = d?.options.find(o => /^Click here to continue$/i.test(o.text));
        if (!s || !d?.isOpen || d.isWaiting || !d.pageId || choice?.componentId === undefined ||
            !s.nearbyNpcs.some(n => n.id === 796) || ![1583,2149,1579].every(id => s.inventory.some(i => i.id === id)))
            return click.call(this, pattern);
        const detail = { pageId: d.pageId, option: choice.index, componentId: choice.componentId };
        if (fault === 'before') {
            const page = s.recentDialogs[0]?.text.join(' ') ?? '';
            if (attempt < Number(deaths) && /take this reward/i.test(page))
                return interrupt(s, { ...detail, page });
            return click.call(this, pattern);
        }
        BotSDK.prototype.clickDialogByText = click;
        record(s, { ...detail, reason: 'stale_dialog' });
        return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Suppressed stale Continue' };
    };
} else {
    // Arm on the reward-stage journal read, after the entry preflight.
    const click = BotSDK.prototype.sendClickComponent;
    let reads = 0;
    BotSDK.prototype.sendClickComponent = async function (id) {
        const sent = await click.call(this, id);
        if (id !== 7363 || !sent.success || ++reads < 2) return sent;
        BotSDK.prototype.sendClickComponent = click;
        const get = BotSDK.prototype.getState, age = BotSDK.prototype.getStateAge;
        let tick: number | undefined;
        if (fault === 'target') {
            BotSDK.prototype.getState = function () {
                const s = get.call(this);
                if (!s || s.modalInterface !== -1) return s;
                const npc = s.nearbyNpcs.find(n => n.id === 796 && n.reachable !== false);
                if (!npc) return s;
                tick ??= record(s, { id: 796, index: npc.index });
                if (s.tick < tick + 3) return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n.id !== 796) };
                BotSDK.prototype.getState = get;
                auditEvent('check', 'heroes-reward-fresh', { ...frame(s), id: 796, index: npc.index });
                return s;
            };
        } else {
            BotSDK.prototype.getStateAge = function () {
                const s = this.getState();
                if (!s || s.modalInterface !== -1) return age.call(this);
                tick ??= record(s, { ageMs: 3000 });
                if (s.tick <= tick) return 3000;
                BotSDK.prototype.getStateAge = age;
                auditEvent('check', 'heroes-reward-fresh', frame(s));
                return age.call(this);
            };
        }
        return sent;
    };
}

// LocalGame only. Suppress one request or observation at the actual ferry.
// Only the quest controller may choose a retry or advance the character.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_ENTRANA_FAULT: fault,
    HEROES_ENTRANA_DIR: dir, HEROES_ENTRANA_ACTOR: actor, HEROES_DEATH_COUNT: deaths, HEROES_DEATH_SKULL: skull } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || actor !== BOT_USERNAME || !dir || RS_HEROES_STOP !== 'entrana' ||
    !/^(zero|rejected|death|target|dialog|plank|restart|stale)$/.test(fault ?? '') ||
    (fault === 'death' && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Requires an isolated Heroes’ Entrana fixture.');

const plank = { x: 2834, z: 3333, id: 2415, option: 1 };
const atDock = (s: BotWorldState) => s.player?.level === 0 &&
    Math.max(Math.abs(s.player.worldX - 3047), Math.abs(s.player.worldZ - 3235)) <= 8;

function frame(s: BotWorldState | null, deck = false) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || !s.equipment.some(i => i.id === 1580 && i.slot === 9) ||
        s.inventory.length >= 28 || s.inventory.some(i => i.id === 1583) ||
        (deck ? s.player.level !== 1 || s.player.worldX !== 2834 || s.player.worldZ !== 3331 : !atDock(s)))
        throw new Error('Invalid Entrana fixture state.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}

function record(s: BotWorldState | null, detail: object, deck = false) {
    const before = frame(s, deck);
    auditEvent('setback', 'heroes-entrana-fault', { ...before, fault, dispatched: false, ...detail });
    return before;
}

if (fault === 'death' || fault === 'zero' || fault === 'rejected') {
    const talk = BotSDK.prototype.sendTalkToNpc;
    let attempt = 0;
    BotSDK.prototype.sendTalkToNpc = async function (index) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 657 && n.index === index)) return talk.call(this, index);
        const monk = { id: 657, index, option: 1, attempt: ++attempt };
        if (fault === 'death') {
            frame(s);
            writeFileSync(join(dir, 'monk-' + attempt), '', { flag: 'wx' });
            if (attempt <= Number(deaths)) {
                record(s, { ...monk, skull: skull === '1' });
                return executionWait<never>(() => () => {});
            }
            BotSDK.prototype.sendTalkToNpc = talk;
            return talk.call(this, index);
        }
        BotSDK.prototype.sendTalkToNpc = talk;
        const success = fault === 'zero';
        record(s, { ...monk, success });
        return { success, message: 'Suppressed monk interaction', reason: success ? undefined : 'rejected' };
    };
} else if (fault === 'target') {
    // Start after travelTo has returned. Earlier frames on the way through
    // Port Sarim must not consume the one missing-target observation.
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination, options) {
        const result = await travel.call(this, destination, options);
        if (!result.success || destination.x !== 3047 || destination.z !== 3235) return result;
        BotActions.prototype.travelTo = travel;
        const get = BotSDK.prototype.getState;
        let tick: number | undefined;
        BotSDK.prototype.getState = function () {
            const s = get.call(this);
            if (!s || !atDock(s)) return s;
            const monks = s.nearbyNpcs.filter(n => n.id === 657);
            const target = monks.find(n => n.reachable !== false);
            if (tick === undefined && target) {
                tick = record(s, { id: 657, index: target.index, hidden: monks.map(n => n.index) }).tick;
            }
            if (tick !== undefined && s.tick <= tick) return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n.id !== 657) };
            if (tick !== undefined && target) {
                BotSDK.prototype.getState = get;
                auditEvent('check', 'heroes-entrana-target-restored', { ...frame(s), id: 657, index: target.index });
            }
            return s;
        };
        return result;
    };
} else if (fault === 'dialog') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), dialog = s?.dialog;
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = dialog?.options.find(o => re.test(o.text));
        if (!dialog?.isOpen || dialog.isWaiting || !dialog.pageId || choice?.componentId === undefined ||
            !/^Yes, okay, I'm ready to go\.$/i.test(choice.text)) return click.call(this, pattern);
        BotSDK.prototype.clickDialogByText = click;
        record(s, { option: choice.index, text: choice.text, pageId: dialog.pageId,
            componentId: choice.componentId, reason: 'stale_dialog' });
        return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Synthetic stale monk page' };
    };
} else if (fault === 'plank' || fault === 'restart') {
    const cross = BotSDK.prototype.sendInteractLoc;
    BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
        if (x !== plank.x || z !== plank.z || id !== plank.id || option !== plank.option)
            return cross.call(this, x, z, id, option);
        BotSDK.prototype.sendInteractLoc = cross;
        if (fault === 'restart') {
            record(this.getState(), { ...plank, signal: 'SIGTERM' }, true);
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        record(this.getState(), { ...plank, success: true }, true);
        return { success: true, message: 'Suppressed Entrana gangplank dispatch' };
    };
} else if (fault === 'stale') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this, radius);
        if (radius !== 6 || !rows.some(l => l.id === plank.id && l.level === 1 && l.x === plank.x && l.z === plank.z))
            return rows;
        BotSDK.prototype.scanNearbyLocs = scan;
        const age = BotSDK.prototype.getStateAge;
        let tick: number | undefined;
        BotSDK.prototype.getStateAge = function () {
            const s = this.getState();
            tick ??= record(s, { ...plank, ageMs: 3000 }, true).tick;
            if (!s || s.tick <= tick) return 3000;
            BotSDK.prototype.getStateAge = age;
            auditEvent('check', 'heroes-entrana-fresh', frame(s, true));
            return age.call(this);
        };
        return rows;
    };
}

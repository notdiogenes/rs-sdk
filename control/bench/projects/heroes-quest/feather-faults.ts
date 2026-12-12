// Controller-side LocalGame probes. Never grant items, credits or transport.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_FEATHER_STOP: stop,
    HEROES_FEATHER_ACTOR: actor, HEROES_FEATHER_DIR: dir, HEROES_FEATHER_FAULT: fault,
    HEROES_DEATH_COUNT: deaths, HEROES_DEATH_SKULL: skull } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || !dir ||
    !/^(fire-feather|sarim-return)$/.test(stop ?? '') || stop !== RS_HEROES_STOP ||
    !/^(bird-(absent|zero|rejected|walk|stale|restart|death)|replace-feather|entry-dialog|return-(zero|rejected|target|dialog|plank|stale|restart|death|loss))$/.test(fault ?? '') ||
    (fault?.endsWith('-death') && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ feather fixture.');

const plank = { id: 2413, x: 3048, z: 3232, option: 1 };
const near = (s: BotWorldState, x: number, z: number, radius: number) => s.player?.level === 0 &&
    Math.max(Math.abs(s.player.worldX - x), Math.abs(s.player.worldZ - z)) <= radius;
function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || !s.equipment.some(i => i.id === 1580 && i.slot === 9))
        throw new Error('Expected a live J1 account wearing ice gloves.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}
function record(s: BotWorldState | null, detail: object) {
    const before = frame(s);
    auditEvent('setback', 'heroes-feather-fault', { ...before, fault, dispatched: false, ...detail });
    return before;
}
function restart(s: BotWorldState | null, detail: object) {
    record(s, { ...detail, signal: 'SIGTERM' });
    process.kill(process.pid, 'SIGTERM');
    return new Promise<never>(() => {});
}
async function lose(sdk: BotSDK, s: BotWorldState, detail: object) {
    const item = s.inventory.find(i => i.id === 1583);
    if (!item || item.count !== 1 || !near(s, 2840, 3360, 56)) throw new Error('Expected a feather on Entrana.');
    frame(s);
    const sent = await sdk.sendDropItem(item.slot);
    if (!sent.success) throw new Error(sent.message);
    const after = await sdk.waitForCondition(v => !v.inventory.some(i => i.id === 1583));
    const drop = (await sdk.scanGroundItems(3)).find(i => i.id === 1583 && i.count === 1 &&
        i.x === after.player?.worldX && i.z === after.player?.worldZ);
    if (!drop || after.player?.lifeId !== s.player?.lifeId) throw new Error('Unconfirmed dropped feather.');
    record(s, { ...detail, slot: item.slot, itemId: 1583, after: frame(after),
        drop: { x: drop.x, z: drop.z, id: drop.id, count: drop.count } });
}
let attempt = 0;
function approach(s: BotWorldState, id: number, index: number, option: number) {
    frame(s);
    if (!near(s, 2840, 3360, 56) || s.inventory.some(i => i.id === 1583) !== (id === 658))
        throw new Error('Unexpected island approach.');
    const detail = { id, index, option, attempt: ++attempt };
    if (fault?.endsWith('-death')) {
        writeFileSync(join(dir!, 'feather-' + attempt), String(index), { flag: 'wx' });
        if (attempt > Number(deaths)) return;
        record(s, { ...detail, skull: skull === '1' });
        return executionWait<never>(() => () => {});
    }
    const success = fault?.endsWith('-zero') === true;
    record(s, { ...detail, success });
    return Promise.resolve({ success, message: 'Suppressed interaction', reason: success ? undefined : 'rejected' });
}
function stale(detail: object) {
    const age = BotSDK.prototype.getStateAge;
    let tick: number | undefined;
    BotSDK.prototype.getStateAge = function () {
        const s = this.getState();
        tick ??= record(s, { ...detail, ageMs: 3000 }).tick;
        if (!s || s.tick <= tick) return 3000;
        BotSDK.prototype.getStateAge = age;
        auditEvent('check', 'heroes-feather-fresh', { ...frame(s), ...detail });
        return age.call(this);
    };
}

if (fault === 'bird-zero' || fault === 'bird-rejected' || fault === 'bird-death') {
    const send = BotSDK.prototype.sendInteractNpc;
    BotSDK.prototype.sendInteractNpc = async function (index, option) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 139 && n.index === index) || option !== 2)
            return send.call(this, index, option);
        const forced = approach(s, 139, index, 2);
        if (fault !== 'bird-death' || !forced) BotSDK.prototype.sendInteractNpc = send;
        return forced ?? send.call(this, index, option);
    };
} else if (fault === 'return-zero' || fault === 'return-rejected' || fault === 'return-death' || fault === 'return-loss') {
    const send = BotSDK.prototype.sendTalkToNpc;
    BotSDK.prototype.sendTalkToNpc = async function (index) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 658 && n.index === index)) return send.call(this, index);
        if (fault === 'return-loss') {
            BotSDK.prototype.sendTalkToNpc = send;
            await lose(this, s, { id: 658, index, option: 1 });
            return { success: false, message: 'Feather lost before speaking to the monk' };
        }
        const forced = approach(s, 658, index, 1);
        if (fault !== 'return-death' || !forced) BotSDK.prototype.sendTalkToNpc = send;
        return forced ?? send.call(this, index);
    };
} else if (fault === 'bird-restart' || fault === 'replace-feather') {
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (id) {
        const s = this.getState();
        if (id !== 7363 || !s?.inventory.some(i => i.id === 1583)) return click.call(this, id);
        BotSDK.prototype.sendClickComponent = click;
        if (fault === 'bird-restart') return restart(s, { component: id, itemId: 1583 });
        await lose(this, s, { component: id });
        // Delay the first replacement click until the real ground object
        // expires. Do not remove it or classify its disappearance as a gain.
        const take = BotSDK.prototype.sendPickup;
        BotSDK.prototype.sendPickup = async function (x, z, itemId) {
            if (itemId !== 1583) return take.call(this, x, z, itemId);
            BotSDK.prototype.sendPickup = take;
            const before = frame(this.getState());
            while ((await this.scanGroundItems(15)).some(i => i.id === itemId && i.x === x && i.z === z))
                await this.waitForTicks(1);
            const after = frame(this.getState());
            auditEvent('setback', 'heroes-feather-expiry', { before, ...after, itemId, x, z, dispatched: false });
            return { success: false, message: 'Ground item expired before dispatch' };
        };
        return click.call(this, id);
    };
} else if (fault === 'bird-absent') {
    // Only observe real absence and reappearance. The local engine schedules
    // the map spawn; this preload never filters the NPC list.
    const get = BotSDK.prototype.getState;
    let missing = false;
    BotSDK.prototype.getState = function () {
        const s = get.call(this);
        if (!s?.inGame || !near(s, 2847, 3386, 3) || !s.questJournal?.[7363] || s.questPoints !== 55) return s;
        const bird = s.nearbyNpcs.find(n => n.id === 139 && n.hp !== 0);
        if (!missing && !bird) {
            record(s, { id: 139, absent: true });
            missing = true;
        } else if (missing && bird) {
            BotSDK.prototype.getState = get;
            auditEvent('check', 'heroes-feather-restored', { ...frame(s), id: 139, index: bird.index });
        }
        return s;
    };
} else if (fault === 'bird-walk') {
    const walk = BotActions.prototype.walkTo, get = BotSDK.prototype.getState;
    let latest: BotWorldState | null = null;
    BotSDK.prototype.getState = function () {
        return latest = get.call(this);
    };
    BotActions.prototype.walkTo = async function (x, z, tolerance, options) {
        if (x !== 2847 || z !== 3386 || tolerance !== 2) return walk.call(this, x, z, tolerance, options);
        BotActions.prototype.walkTo = walk;
        BotSDK.prototype.getState = get;
        record(latest, { x, z, tolerance, success: true });
        return { success: true, message: 'Suppressed walk to the Fire Bird' };
    };
} else if (fault === 'bird-stale') {
    const scan = BotSDK.prototype.scanGroundItems;
    BotSDK.prototype.scanGroundItems = async function (radius) {
        const rows = await scan.call(this, radius);
        const item = rows.find(i => i.id === 1583);
        if (item && radius === 15) {
            BotSDK.prototype.scanGroundItems = scan;
            stale({ id: item.id, x: item.x, z: item.z });
        }
        return rows;
    };
} else if (fault === 'return-target') {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination, options) {
        const result = await travel.call(this, destination, options);
        if (!result.success || destination.x !== 2834 || destination.z !== 3336) return result;
        BotActions.prototype.travelTo = travel;
        const get = BotSDK.prototype.getState;
        let tick: number | undefined;
        BotSDK.prototype.getState = function () {
            const s = get.call(this);
            if (!s || !near(s, 2834, 3336, 8)) return s;
            const monks = s.nearbyNpcs.filter(n => n.id === 658);
            const target = monks.find(n => n.reachable !== false);
            if (tick === undefined && target)
                tick = record(s, { id: 658, index: target.index, hidden: monks.map(n => n.index) }).tick;
            if (tick !== undefined && s.tick <= tick) return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n.id !== 658) };
            if (tick !== undefined && target) {
                BotSDK.prototype.getState = get;
                auditEvent('check', 'heroes-feather-restored', { ...frame(s), id: 658, index: target.index });
            }
            return s;
        };
        return result;
    };
} else if (fault === 'return-dialog' || fault === 'entry-dialog') {
    const click = BotSDK.prototype.clickDialogByText;
    const expected = fault === 'return-dialog' ? "Yes, I'm ready to go." : "Yes, okay, I'm ready to go.";
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), dialog = s?.dialog;
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = dialog?.options.find(o => re.test(o.text));
        if (!dialog?.isOpen || dialog.isWaiting || !dialog.pageId || choice?.componentId === undefined ||
            choice.text !== expected) return click.call(this, pattern);
        BotSDK.prototype.clickDialogByText = click;
        record(s, { option: choice.index, text: choice.text, pageId: dialog.pageId,
            componentId: choice.componentId, reason: 'stale_dialog' });
        return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Synthetic stale monk choice' };
    };
} else if (fault === 'return-restart' || fault === 'return-plank') {
    const cross = BotSDK.prototype.sendInteractLoc;
    BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
        if (x !== plank.x || z !== plank.z || id !== plank.id || option !== plank.option)
            return cross.call(this, x, z, id, option);
        BotSDK.prototype.sendInteractLoc = cross;
        if (fault === 'return-restart') return restart(this.getState(), plank);
        record(this.getState(), { ...plank, success: true });
        return { success: true, message: 'Suppressed return plank' };
    };
} else if (fault === 'return-stale') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this, radius);
        if (radius === 6 && rows.some(l => l.id === plank.id && l.x === plank.x && l.z === plank.z && l.level === 1)) {
            BotSDK.prototype.scanNearbyLocs = scan;
            stale(plank);
        }
        return rows;
    };
}

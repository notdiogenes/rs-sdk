// Local client probes. The controller decides when to retry, rebuild and return.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_GLOVE_FAULT: fault,
    HEROES_GLOVE_DIR: dir, HEROES_DEATH_COUNT: deaths } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !dir || RS_HEROES_STOP !== 'ice-gloves' ||
    !/^(zero|rejected|restart|death|rival|ladder|loss|stale)$/.test(fault ?? ''))
    throw new Error('Requires an isolated Heroes’ Queen fixture.');

function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.level !== 0 || s.player.isDead || s.player.hp <= 0 ||
        s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== 55)
        throw new Error('Invalid Queen fixture state.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}

if (fault === 'death' || fault === 'restart' || fault === 'zero' || fault === 'rejected') {
    const send = BotSDK.prototype.sendInteractNpc;
    let attempt = 0;
    BotSDK.prototype.sendInteractNpc = async function (index, option) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 795 && n.index === index) || option !== 2)
            return send.call(this, index, option);
        const before = { ...frame(s), fault, index, option, attempt: ++attempt };
        if (fault === 'death') {
            if (!/^[12]$/.test(deaths ?? '')) throw new Error('No death count.');
            writeFileSync(join(dir, 'queen-' + attempt), '', { flag: 'wx' });
            if (attempt <= Number(deaths)) {
                auditEvent('setback', 'heroes-gloves-fault', { ...before, dispatched: false });
                return executionWait<never>(() => () => {});
            }
            BotSDK.prototype.sendInteractNpc = send;
            return send.call(this, index, option);
        }
        BotSDK.prototype.sendInteractNpc = send;
        if (fault === 'restart') {
            const sent = await send.call(this, index, option);
            if (!sent.success) throw new Error(sent.message);
            auditEvent('setback', 'heroes-gloves-fault', { ...before, dispatched: true, signal: 'SIGTERM' });
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        const success = fault === 'zero';
        auditEvent('setback', 'heroes-gloves-fault', { ...before, dispatched: false, success });
        return { success, message: 'Suppressed Queen interaction', reason: success ? undefined : 'rejected' };
    };
} else if (fault === 'ladder') {
    const send = BotSDK.prototype.sendInteractLoc;
    BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
        const s = this.getState();
        if (x !== 2859 || z !== 9919 || id !== 1755 || option !== 1 || !s?.inventory.some(i => i.id === 1580))
            return send.call(this, x, z, id, option);
        BotSDK.prototype.sendInteractLoc = send;
        auditEvent('setback', 'heroes-gloves-fault', { ...frame(s), fault, x, z, id, option, dispatched: false });
        return { success: true, message: 'Suppressed first return ladder dispatch' };
    };
} else if (fault === 'loss' || fault === 'stale') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this, radius);
        const s = this.getState();
        const pair = s?.inventory.find(i => i.id === 1580);
        if (!pair || radius !== 4 || s?.player?.worldX !== 2860 || s.player.worldZ !== 9919 ||
            !rows.some(l => l.id === 1755 && l.x === 2859 && l.z === 9919)) return rows;
        BotSDK.prototype.scanNearbyLocs = scan;
        const before = frame(s);
        if (fault === 'loss') {
            const sent = await this.sendDropItem(pair.slot);
            if (!sent.success) throw new Error(sent.message);
            const after = await this.waitForCondition(v => !v.inventory.some(i => i.id === 1580));
            const dropped = (await this.scanGroundItems(3)).find(i => i.id === 1580 && i.count === 1 &&
                i.x === 2860 && i.z === 9919);
            if (!dropped) throw new Error('Missing dropped pair on return approach.');
            auditEvent('setback', 'heroes-gloves-fault', { ...before, fault, slot: pair.slot, after: frame(after),
                drop: { x: dropped.x, z: dropped.z, id: dropped.id, count: dropped.count } });
        } else {
            const age = BotSDK.prototype.getStateAge;
            let stale = false;
            BotSDK.prototype.getStateAge = function () {
                const v = this.getState();
                if (!stale || !v || v.tick <= before.tick) {
                    if (!stale) auditEvent('setback', 'heroes-gloves-fault', { ...before, fault, ageMs: 3000 });
                    stale = true;
                    return 3000;
                }
                BotSDK.prototype.getStateAge = age;
                auditEvent('check', 'heroes-gloves-fresh', frame(v));
                return age.call(this);
            };
        }
        return rows;
    };
} else if (fault === 'rival') {
    // Hold the final descent in a pair until the second client has killed
    // the Queen. A standalone starts in the cavern after the same contest.
    const barrier = join(dir, 'rival-start'), released = join(dir, 'rival-done');
    const scan = BotSDK.prototype.scanNearbyLocs;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const s = this.getState();
        if (radius === 4 && s?.player?.worldX === 2860 && s.player.worldZ === 3519 && !existsSync(released)) {
            BotSDK.prototype.scanNearbyLocs = scan;
            writeFileSync(barrier, '', { flag: 'wx' });
            while (!existsSync(released)) await this.waitForTicks(1);
        }
        return scan.call(this, radius);
    };
    const get = BotSDK.prototype.getState;
    let missing = false;
    BotSDK.prototype.getState = function () {
        const s = get.call(this);
        if (s?.player?.worldX === 2866 && s.player.worldZ === 9954 && s.questPoints === 55 && existsSync(released)) {
            const npc = s.nearbyNpcs.find(n => n.id === 795 && n.hp !== 0);
            if (!missing && !npc) {
                missing = true;
                auditEvent('setback', 'heroes-gloves-fault', { ...frame(s), fault, absent: true });
            } else if (missing && npc) {
                BotSDK.prototype.getState = get;
                auditEvent('check', 'heroes-gloves-respawn', { ...frame(s), id: npc.id, index: npc.index });
            }
        }
        return s;
    };
}

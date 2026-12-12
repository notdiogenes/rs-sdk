// LocalGame only. Interrupt just the slide scan or Mine dispatch. Controller
// decisions, forced movement, inventory and the east-side receipt remain real.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, RS_HEROES_SLIDE_FAULT: fault,
    RS_LITE_CACHE_DIR: cache, RS_HEROES_SLIDE_DEATHS: deaths } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !cache || RS_HEROES_STOP !== 'rockslide' ||
    !/^(hidden|stale|zero|rejected|late|restart|death)$/.test(fault ?? '')) {
    throw new Error('Requires the local Heroes’ rockslide fixture.');
}

const scan = BotSDK.prototype.scanNearbyLocs;
const send = BotSDK.prototype.sendInteractLoc;
if (fault === 'hidden' || fault === 'stale') {
    let hiddenTick: number | undefined;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const result = await scan.call(this, radius);
        const rock = result.find(loc => loc.id === 2634 && loc.x === 2838 && loc.z === 3517 && loc.level === 0);
        const s = this.getState();
        if (!rock || radius !== 4 || s?.player?.worldX !== 2837 || s.player.worldZ !== 3517) return result;
        // Several SDK snapshots can share a game tick. Keep the fixture hidden
        // through the whole tick, including repeated scans following a UI update.
        if (hiddenTick !== undefined) {
            if (s.tick <= hiddenTick) return result.filter(loc => loc !== rock);
            BotSDK.prototype.scanNearbyLocs = scan;
            auditEvent('check', 'heroes-slide-visible', { tick: s.tick, lifeId: s.player.lifeId, id: rock.id });
            return result;
        }
        auditEvent('setback', 'heroes-slide-fault', { fault, tick: s.tick, lifeId: s.player.lifeId,
            id: rock.id, state: auditState(s), dispatched: false });
        if (fault === 'hidden') {
            hiddenTick = s.tick;
            return result.filter(loc => loc !== rock);
        }
        BotSDK.prototype.scanNearbyLocs = scan;
        const tick = s.tick;
        const age = BotSDK.prototype.getStateAge;
        BotSDK.prototype.getStateAge = function () {
            const frame = this.getState();
            if (!frame || frame.tick <= tick) return 3000;
            BotSDK.prototype.getStateAge = age;
            auditEvent('check', 'heroes-slide-fresh', { tick: frame.tick, lifeId: frame.player?.lifeId });
            return age.call(this);
        };
        return result;
    };
} else {
    let attempts = 0;
    const marker = join(cache, '..', 'mine-');
    BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
        if (x !== 2838 || z !== 3517 || id !== 2634 || option !== 2) return send.call(this, x, z, id, option);
        const s = this.getState();
        if (!s?.player || s.player.worldX !== 2837 || s.player.worldZ !== 3517 || s.player.level !== 0 ||
            s.player.isDead || s.player.hp <= 0 || s.questJournal?.[7363] !== 'in-progress') {
            throw new Error('Unexpected slide dispatch state.');
        }
        const attempt = ++attempts;
        const prior = { fault, attempt, id, x, z, option, lifeId: s.player.lifeId, tick: s.tick, state: auditState(s) };
        if (fault === 'death') {
            if (!/^[12]$/.test(deaths ?? '')) throw new Error('Missing death count');
            if (attempt > Number(deaths)) return send.call(this, x, z, id, option);
            auditEvent('setback', 'heroes-slide-fault', { ...prior, dispatched: false });
            writeFileSync(marker + attempt, 'Mine', { flag: 'wx' });
            // The controller owns the cancellation signal. No action may leak into the next life.
            return executionWait<never>(() => () => {});
        }
        BotSDK.prototype.sendInteractLoc = send;
        if (fault === 'zero' || fault === 'rejected') {
            const success = fault === 'zero';
            auditEvent('setback', 'heroes-slide-fault', { ...prior, success, dispatched: false });
            return { success, message: 'Suppressed Mine dispatch', reason: success ? undefined : 'rejected' };
        }
        const sent = await send.call(this, x, z, id, option);
        if (!sent.success) throw new Error(sent.message);
        // Simulate an unobserved effect. Wait for a real landing and retain the same Lite session.
        const after = await this.waitForCondition(v => v.player?.worldX === 2840 &&
            v.player.worldZ === 3516 && v.player.level === 0 && v.player.lifeId === prior.lifeId);
        auditEvent('setback', 'heroes-slide-fault', { ...prior, dispatched: true, after: auditState(after),
            signal: fault === 'restart' ? 'SIGTERM' : undefined });
        if (fault === 'restart') {
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        return sent;
    };
}
